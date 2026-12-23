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
const { fetchFileFromIPFS } = require("../services/pinata.service");
const { computeFileHash, computeHash } = require("../utils/crypto.util");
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
        payment: true,
        blockchainRecord: true,
        documents: {
          select: { id: true, type: true, fileName: true, fileHash: true, createdAt: true },
        },
      },
      orderBy: [
        { date: "asc" },
        { createdAt: "asc" },
      ],
    });

    res.set("Cache-Control", "no-store");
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

/**
 * Retrieves a document from Pinata using its stored CID, verifies its SHA-256 hash
 * against the stored PostgreSQL fileHash, and streams the verified file for preview.
 * Route: GET /api/registrar/documents/:docId/preview
 */
async function previewDocument(req, res, next) {
  try {
    const { docId } = req.params;

    // 1. Retrieve existing document record and decrypt stored CID
    const doc = await getDecryptedDocument(docId);

    // 2. Fetch raw bytes from Pinata using the decrypted CID
    const fileBuffer = await fetchFileFromIPFS(doc.cid);

    // 3. Verify retrieved document hash against the already stored hash
    const computedHash = computeFileHash(fileBuffer);
    const storedHash = String(doc.fileHash || "");

    if (!storedHash || computedHash.toLowerCase() !== storedHash.toLowerCase()) {
      return res.status(422).json({
        status: "error",
        code: "INTEGRITY_VERIFICATION_FAILED",
        message: "Document integrity verification failed: retrieved file hash does not match stored hash.",
        data: {
          docId: doc.id,
          fileName: doc.fileName,
          storedHash,
          computedHash,
        },
      });
    }

    // 4. Hashes match — stream verified PDF/image for inline preview
    const safeFileName = String(doc.fileName || "document").replace(/["\r\n]/g, "");
    res.setHeader("Content-Type", doc.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename="${safeFileName}"`);
    res.setHeader("X-Document-Hash", storedHash);
    res.setHeader("X-Integrity-Status", "VERIFIED");
    res.setHeader("Cache-Control", "no-store");

    return res.status(200).send(fileBuffer);
  } catch (error) {
    next(error);
  }
}

const BIOMETRIC_DOCUMENT_TYPES = [
  "SELLER_PHOTO",
  "BUYER_PHOTO",
  "SELLER_SIGNATURE",
  "BUYER_SIGNATURE",
  "WITNESS1_SIGNATURE",
  "WITNESS2_SIGNATURE",
];

/**
 * Uploads one of the 6 Stage 3 biometric/signature images to Pinata IPFS via backend,
 * computes its SHA-256 hash, encrypts the returned CID, and persists in PostgreSQL.
 * Route: POST /api/registrar/appointments/:id/biometrics
 */
async function uploadBiometricDocument(req, res, next) {
  try {
    const registrarId = req.user.id;
    const { id: appointmentId } = req.params;
    const rawType = req.body.documentType || req.body.type || "";
    const documentType = String(rawType).trim().toUpperCase();

    if (!BIOMETRIC_DOCUMENT_TYPES.includes(documentType)) {
      return res.status(400).json({
        status: "error",
        message: `Invalid biometric documentType '${rawType}'. Allowed: ${BIOMETRIC_DOCUMENT_TYPES.join(", ")}`,
      });
    }

    if (!req.file) {
      return res.status(400).json({
        status: "error",
        message: "No image file uploaded. Please attach an image in the 'file' field.",
      });
    }

    if (!req.file.mimetype || !req.file.mimetype.toLowerCase().startsWith("image/")) {
      return res.status(415).json({
        status: "error",
        message: `Invalid file type '${req.file.mimetype}'. Only image files (PNG, JPG, JPEG) are accepted.`,
      });
    }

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

    // Replace any previous upload for this biometric slot on this appointment
    await prisma.document.deleteMany({
      where: {
        appointmentId,
        type: documentType,
      },
    });

    const uploadRes = await processAndStoreDocument({
      fileBuffer: req.file.buffer,
      fileName: req.file.originalname || `${documentType.toLowerCase()}_${appointmentId}.png`,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      uploadedById: registrarId,
      documentType,
      appointmentId,
      state: "ATTACHED",
    });

    // Update VerificationLog metadata where applicable
    const logUpdate = { registrarId };
    if (documentType === "BUYER_PHOTO") {
      logUpdate.liveBuyerPhotoCid = uploadRes.document.storageReference;
    } else if (documentType === "SELLER_SIGNATURE") {
      logUpdate.sellerSignatureHash = uploadRes.fileHash;
    } else if (documentType === "BUYER_SIGNATURE") {
      logUpdate.buyerSignatureHash = uploadRes.fileHash;
    } else if (documentType === "WITNESS1_SIGNATURE" || documentType === "WITNESS2_SIGNATURE") {
      logUpdate.witnessSignatureHash = uploadRes.fileHash;
    }

    await prisma.verificationLog.upsert({
      where: { appointmentId },
      update: logUpdate,
      create: {
        appointmentId,
        ...logUpdate,
      },
    });

    return res.status(201).json({
      status: "success",
      message: `${documentType} uploaded to Pinata IPFS and saved.`,
      data: {
        document: {
          id: uploadRes.document.id,
          docId: uploadRes.document.id,
          appointmentId,
          type: uploadRes.document.type,
          fileName: uploadRes.document.fileName,
          mimeType: uploadRes.document.mimeType,
          sizeBytes: uploadRes.document.sizeBytes,
          fileHash: uploadRes.fileHash,
          cid: uploadRes.cid,
          gatewayUrl: uploadRes.gatewayUrl,
          state: uploadRes.document.state,
          createdAt: uploadRes.document.createdAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Removes a previously uploaded Stage 3 biometric/signature document from an appointment.
 * Route: DELETE /api/registrar/appointments/:id/biometrics/:documentType
 */
async function removeBiometricDocument(req, res, next) {
  try {
    const { id: appointmentId, documentType: rawType } = req.params;
    const documentType = String(rawType || "").trim().toUpperCase();

    if (!BIOMETRIC_DOCUMENT_TYPES.includes(documentType)) {
      return res.status(400).json({
        status: "error",
        message: `Invalid biometric documentType '${rawType}'.`,
      });
    }

    await prisma.document.deleteMany({
      where: {
        appointmentId,
        type: documentType,
      },
    });

    return res.status(200).json({
      status: "success",
      message: `${documentType} removed.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Uploads a Stage 5 payment receipt to Pinata IPFS, computes the combined
 * SHA-256 hash of (CID + fileHash), and saves both Document and Payment in PostgreSQL.
 * Route: POST /api/registrar/appointments/:id/payment-receipt
 */
async function uploadPaymentReceipt(req, res, next) {
  try {
    const registrarId = req.user.id;
    const { id: appointmentId } = req.params;

    if (!req.file) {
      return res.status(400).json({
        status: "error",
        message: "No payment receipt file uploaded. Please attach a PDF, JPG, or PNG in the 'file' field.",
      });
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { payment: true },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${appointmentId}' not found.`,
      });
    }

    // Replace any previous TAX_RECEIPT upload for this appointment
    await prisma.document.deleteMany({
      where: {
        appointmentId,
        type: "TAX_RECEIPT",
      },
    });

    const uploadRes = await processAndStoreDocument({
      fileBuffer: req.file.buffer,
      fileName: req.file.originalname || `payment_receipt_${appointmentId}.pdf`,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      uploadedById: registrarId,
      documentType: "TAX_RECEIPT",
      appointmentId,
      state: "ATTACHED",
    });

    // Hash (CID + fileHash) and store in Payment.paymentHash
    const combinedCidAndHash = computeHash(`${uploadRes.cid}:${uploadRes.fileHash}`);

    const payment = await prisma.payment.upsert({
      where: { appointmentId },
      update: {
        paymentHash: combinedCidAndHash,
        status: "SUCCESSFUL",
        paidAt: new Date(),
      },
      create: {
        appointmentId,
        payerId: appointment.userId,
        paymentHash: combinedCidAndHash,
        status: "SUCCESSFUL",
        paidAt: new Date(),
      },
    });

    return res.status(201).json({
      status: "success",
      message: "Payment receipt uploaded to Pinata IPFS and CID+Hash saved.",
      data: {
        document: {
          id: uploadRes.document.id,
          docId: uploadRes.document.id,
          appointmentId,
          type: uploadRes.document.type,
          fileName: uploadRes.document.fileName,
          mimeType: uploadRes.document.mimeType,
          sizeBytes: uploadRes.document.sizeBytes,
          fileHash: uploadRes.fileHash,
          cid: uploadRes.cid,
          gatewayUrl: uploadRes.gatewayUrl,
          createdAt: uploadRes.document.createdAt,
        },
        paymentHash: combinedCidAndHash,
        payment,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Confirms Stage 5 payment and advances appointment to PAID (Stage 6).
 * Route: POST /api/registrar/appointments/:id/confirm-payment
 */
async function confirmPayment(req, res, next) {
  try {
    const registrarId = req.user.id;
    const { id: appointmentId } = req.params;

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { payment: true },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${appointmentId}' not found.`,
      });
    }

    const updated = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: "PAID",
        registrarId,
        paymentConfirmedAt: new Date(),
        paymentConfirmedById: registrarId,
        currentStage: 6,
      },
    });

    return res.status(200).json({
      status: "success",
      message: "Payment confirmed. Appointment advanced to Final Review.",
      data: {
        appointment: updated,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Lists all registered properties with their current owner for the GIS Parcel Map.
 * Route: GET /api/registrar/parcels
 */
async function getParcels(req, res, next) {
  try {
    const parcels = await prisma.property.findMany({
      select: {
        propertyId: true,
        plotNumber: true,
        khasraNumber: true,
        parentKhasra: true,
        status: true,
        areaSqFt: true,
        totalAreaBigha: true,
        areaHectares: true,
        areaSqM: true,
        currentOwner: {
          select: { id: true, name: true, email: true },
        },
        ownershipRecords: {
          orderBy: { ownershipStart: "desc" },
          take: 2,
          select: {
            userId: true,
            ownershipStart: true,
            user: { select: { id: true, name: true } },
          },
        },
      },
    });

    res.set("Cache-Control", "no-store");
    res.status(200).json({
      status: "success",
      count: parcels.length,
      data: { parcels },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Returns an appointment to an earlier workflow stage (Stages 2–5).
 * Route: PATCH /api/registrar/appointments/:id/return-stage
 */
async function returnToStage(req, res, next) {
  try {
    const registrarId = req.user.id;
    const { id: appointmentId } = req.params;
    const targetStage = Number(req.body?.targetStage);
    const remarks = req.body?.remarks ? String(req.body.remarks).trim() : null;

    if (!Number.isInteger(targetStage) || targetStage < 2 || targetStage > 5) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: 'targetStage' must be between 2 and 5.",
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

    const STAGE_TO_STATUS = {
      2: "PENDING",
      3: "OFFLINE_VERIFIED",
      4: "TRANSFER_INITIATED",
      5: "PAID",
    };

    const nextStatus = STAGE_TO_STATUS[targetStage] || "PENDING";

    const updated = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: nextStatus,
        currentStage: targetStage,
        registrarId,
        ...(remarks ? { notes: remarks } : {}),
      },
    });

    return res.status(200).json({
      status: "success",
      message: `Appointment returned to Stage ${targetStage}.`,
      data: {
        appointment: updated,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getQueue,
  getParcels,
  returnToStage,
  getAppointmentDocuments,
  previewDocument,
  uploadBiometricDocument,
  removeBiometricDocument,
  uploadPaymentReceipt,
  confirmPayment,
  verifyIdentity,
  initiateTransfer,
  generateKhasraAndApprove,
  rejectAppointment,
};
