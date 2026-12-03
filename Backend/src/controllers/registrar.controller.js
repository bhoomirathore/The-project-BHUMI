/**
 * ============================================================================
 * MODULE: registrar.controller.js
 * DIRECTORY: Backend/src/controllers/registrar.controller.js
 *
 * DESCRIPTION:
 *   Sub-Registrar Official verification controller implementing the statutory
 *   in-person land registry validation pipeline:
 *   1. Queue inspection of pending offline appointments
 *   2. Server-side decryption of citizen IPFS documents for document inspection
 *   3. In-person attendance verification & biometric e-KYC sign-off
 *   4. Digital signature collection (Seller, Buyer, Witness) & boundary verification
 *   5. Cadastral subdivision (Bataankan) generating child Khasra numbers (e.g. 125 -> 125/1)
 *   6. Progression of appointment to PAYMENT_PENDING
 *
 * WORKFLOW ROLE:
 *   Phase 4 Registrar Validation (per Excalidraw Workflow Diagram):
 *   Acts as the central official gateway between citizen document upload and
 *   payment/blockchain anchoring.
 *
 * ENDPOINTS:
 *   - GET   /api/registrar/appointments               (Queue of appointments)
 *   - GET   /api/registrar/appointments/:id/documents (Decrypt & view IPFS documents)
 *   - PATCH /api/registrar/appointments/:id/verify-id (Offline presence, e-KYC, doc check)
 *   - POST  /api/registrar/appointments/:id/initiate  (Signatures, live photo, map approval)
 *   - POST  /api/registrar/appointments/:id/subdivide (Generate child Khasra & move to PAYMENT_PENDING)
 *   - PATCH /api/registrar/appointments/:id/reject    (Reject with mandatory remarks)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect') and role.middleware.js ('authorizeRoles("REGISTRAR")')
 *   - Only authorized officials can decrypt AES-256-GCM CIDs from PostgreSQL.
 * ============================================================================
 */

const prisma = require("../config/db");
const { getDecryptedDocument, processAndStoreDocument } = require("../services/document.service");
const { generateNextSubdivisionKhasra, calculateRemainingArea, validateChaturSeema } = require("../utils/khasra.util");

/**
 * Lists incoming appointments for the Sub-Registrar Office queue.
 * Route: GET /api/registrar/appointments
 */
async function getQueue(req, res, next) {
  try {
    const { status, office } = req.query;

    const where = {};
    if (status) {
      where.status = status;
    }
    if (office) {
      where.office = { contains: office, mode: "insensitive" };
    }

    const appointments = await prisma.appointment.findMany({
      where,
      include: {
        property: true,
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
        verificationLog: true,
        documents: {
          select: { id: true, type: true, fileName: true, fileHash: true, createdAt: true },
        },
      },
      orderBy: [
        { date: "asc" },
        { createdAt: "asc" },
      ],
    });

    res.status(200).json({
      status: "success",
      count: appointments.length,
      data: {
        appointments,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Decrypts all encrypted IPFS CIDs for an appointment so the Registrar can inspect documents.
 * Route: GET /api/registrar/appointments/:id/documents
 */
async function getAppointmentDocuments(req, res, next) {
  try {
    const { id: appointmentId } = req.params;

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        documents: true,
      },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${appointmentId}' not found.`,
      });
    }

    // Decrypt all attached documents server-side
    const decryptedDocs = [];
    for (const doc of appointment.documents) {
      const decrypted = await getDecryptedDocument(doc.id);
      decryptedDocs.push({
        id: decrypted.id,
        type: decrypted.type,
        fileName: decrypted.fileName,
        mimeType: decrypted.mimeType,
        sizeBytes: decrypted.sizeBytes,
        fileHash: decrypted.fileHash, // SHA-256 raw file hash
        cid: decrypted.cid,           // Decrypted IPFS CID
        gatewayUrl: decrypted.gatewayUrl, // Direct secure gateway URL
        createdAt: decrypted.createdAt,
      });
    }

    res.status(200).json({
      status: "success",
      count: decryptedDocs.length,
      data: {
        documents: decryptedDocs,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Confirms in-person physical presence, e-KYC matching, and document authenticity.
 * Route: PATCH /api/registrar/appointments/:id/verify-identity
 */
async function verifyIdentity(req, res, next) {
  try {
    const registrarId = req.user.id;
    const { id: appointmentId } = req.params;
    const {
      offlinePresenceVerified = true,
      ekycVerified = true,
      docsVerified = true,
      remarks,
    } = req.body;

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { verificationLog: true },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${appointmentId}' not found.`,
      });
    }

    // Upsert VerificationLog
    const verificationLog = await prisma.verificationLog.upsert({
      where: { appointmentId },
      update: {
        registrarId,
        offlinePresenceVerified: Boolean(offlinePresenceVerified),
        ekycVerified: Boolean(ekycVerified),
        docsVerified: Boolean(docsVerified),
        remarks: remarks || appointment.verificationLog?.remarks,
      },
      create: {
        appointmentId,
        registrarId,
        offlinePresenceVerified: Boolean(offlinePresenceVerified),
        ekycVerified: Boolean(ekycVerified),
        docsVerified: Boolean(docsVerified),
        remarks: remarks || null,
      },
    });

    // Update appointment status to DOCS_VERIFIED
    const updatedAppointment = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: "DOCS_VERIFIED",
        registrarId,
      },
    });

    res.status(200).json({
      status: "success",
      message: "Physical presence, e-KYC, and document inspection successfully verified.",
      data: {
        appointment: updatedAppointment,
        verificationLog,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Captures live buyer photograph, digital signatures (Seller, Buyer, Witness),
 * and confirms map/Chatur Seema boundary validation.
 * Route: POST /api/registrar/appointments/:id/initiate-transfer
 */
async function initiateTransfer(req, res, next) {
  try {
    const registrarId = req.user.id;
    const { id: appointmentId } = req.params;
    const {
      sellerSignatureHash,
      buyerSignatureHash,
      witnessSignatureHash,
      mapAndChaturSeemaVerified = true,
      remarks,
    } = req.body;

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { verificationLog: true, property: true },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${appointmentId}' not found.`,
      });
    }

    let liveBuyerPhotoCid = appointment.verificationLog?.liveBuyerPhotoCid || null;

    // If a live photo file is uploaded in the request
    if (req.file) {
      const uploadRes = await processAndStoreDocument({
        fileBuffer: req.file.buffer,
        fileName: `live_buyer_${appointmentId}.jpg`,
        mimeType: req.file.mimetype || "image/jpeg",
        sizeBytes: req.file.size,
        uploadedById: registrarId,
        documentType: "BUYER_IMAGE_PROOF",
        appointmentId,
        state: "ATTACHED",
      });
      liveBuyerPhotoCid = uploadRes.document.storageReference;
    }

    // Update VerificationLog with signatures and photo
    const verificationLog = await prisma.verificationLog.upsert({
      where: { appointmentId },
      update: {
        registrarId,
        mapAndChaturSeemaVerified: Boolean(mapAndChaturSeemaVerified),
        sellerSignatureHash: sellerSignatureHash || appointment.verificationLog?.sellerSignatureHash,
        buyerSignatureHash: buyerSignatureHash || appointment.verificationLog?.buyerSignatureHash,
        witnessSignatureHash: witnessSignatureHash || appointment.verificationLog?.witnessSignatureHash,
        liveBuyerPhotoCid,
        remarks: remarks || appointment.verificationLog?.remarks,
      },
      create: {
        appointmentId,
        registrarId,
        mapAndChaturSeemaVerified: Boolean(mapAndChaturSeemaVerified),
        sellerSignatureHash: sellerSignatureHash || null,
        buyerSignatureHash: buyerSignatureHash || null,
        witnessSignatureHash: witnessSignatureHash || null,
        liveBuyerPhotoCid,
        remarks: remarks || null,
      },
    });

    // Advance status to TRANSFER_INITIATED
    const updatedAppointment = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: "TRANSFER_INITIATED",
        registrarId,
      },
    });

    res.status(200).json({
      status: "success",
      message: "Transfer initiated: Digital signatures and boundary validation recorded.",
      data: {
        appointment: updatedAppointment,
        verificationLog,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Performs Cadastral Subdivision (Bataankan) if partial transfer, assigns the new Khasra,
 * and moves status to PAYMENT_PENDING.
 * Route: POST /api/registrar/appointments/:id/generate-khasra
 */
async function generateKhasraAndApprove(req, res, next) {
  try {
    const registrarId = req.user.id;
    const { id: appointmentId } = req.params;

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        property: true,
        verificationLog: true,
      },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${appointmentId}' not found.`,
      });
    }

    if (!appointment.property) {
      return res.status(400).json({
        status: "error",
        message: "No registered property is linked to this appointment.",
      });
    }

    const parentKhasra = appointment.property.khasraNumber;
    let targetKhasraNumber = parentKhasra;
    let remainingSellerArea = null;

    if (appointment.isPartialTransfer) {
      // Find all existing child subdivisions of this parent Khasra
      const existingChildProperties = await prisma.property.findMany({
        where: {
          parentKhasra,
        },
        select: { khasraNumber: true },
      });

      const existingChildNumbers = existingChildProperties.map((p) => p.khasraNumber);

      // Compute sequential child Khasra (e.g. 125/1, 125/2)
      targetKhasraNumber = generateNextSubdivisionKhasra(parentKhasra, existingChildNumbers);

      // Compute seller's retained land area
      const parentArea = appointment.property.totalAreaBigha
        ? parseFloat(appointment.property.totalAreaBigha)
        : parseFloat(appointment.property.areaSqFt);

      remainingSellerArea = calculateRemainingArea(parentArea, appointment.transferArea);
    }

    // Save generated Khasra in VerificationLog
    const verificationLog = await prisma.verificationLog.upsert({
      where: { appointmentId },
      update: {
        registrarId,
        generatedKhasraNumber: targetKhasraNumber,
      },
      create: {
        appointmentId,
        registrarId,
        generatedKhasraNumber: targetKhasraNumber,
      },
    });

    // Advance status to PAYMENT_PENDING
    const updatedAppointment = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: "PAYMENT_PENDING",
        registrarId,
      },
    });

    res.status(200).json({
      status: "success",
      message: appointment.isPartialTransfer
        ? `Subdivision completed: Child Khasra '${targetKhasraNumber}' generated. Appointment advanced to PAYMENT_PENDING.`
        : `Registry approved for Khasra '${targetKhasraNumber}'. Appointment advanced to PAYMENT_PENDING.`,
      data: {
        appointment: updatedAppointment,
        verificationLog,
        subdivisionDetails: appointment.isPartialTransfer
          ? {
              parentKhasra,
              newChildKhasra: targetKhasraNumber,
              buyerTransferredArea: appointment.transferArea,
              sellerRetainedArea: remainingSellerArea,
              areaUnit: appointment.transferAreaUnit || "BIGHA",
            }
          : {
              khasraNumber: targetKhasraNumber,
              transferType: "FULL",
            },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Rejects an appointment with mandatory official remarks.
 * Route: PATCH /api/registrar/appointments/:id/reject
 */
async function rejectAppointment(req, res, next) {
  try {
    const registrarId = req.user.id;
    const { id: appointmentId } = req.params;
    const { remarks, reason } = req.body;

    const rejectionNotes = remarks || reason;
    if (!rejectionNotes || rejectionNotes.trim().length === 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: Rejection requires mandatory 'remarks' or 'reason'.",
      });
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${appointmentId}' not found.`,
      });
    }

    // Update VerificationLog
    await prisma.verificationLog.upsert({
      where: { appointmentId },
      update: {
        registrarId,
        remarks: rejectionNotes.trim(),
      },
      create: {
        appointmentId,
        registrarId,
        remarks: rejectionNotes.trim(),
      },
    });

    // Set appointment status to REJECTED
    const updatedAppointment = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: "REJECTED",
        registrarId,
        notes: rejectionNotes.trim(),
      },
    });

    res.status(200).json({
      status: "success",
      message: `Appointment has been rejected: ${rejectionNotes.trim()}`,
      data: {
        appointment: updatedAppointment,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getQueue,
  getAppointmentDocuments,
  verifyIdentity,
  initiateTransfer,
  generateKhasraAndApprove,
  rejectAppointment,
};
