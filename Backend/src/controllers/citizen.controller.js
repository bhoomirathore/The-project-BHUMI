/**
 * ============================================================================
 * MODULE: citizen.controller.js
 * DIRECTORY: Backend/src/controllers/citizen.controller.js
 *
 * DESCRIPTION:
 *   Controller handling citizen actions for both Land Buyers and Sellers:
 *   - Fetching owned registered land parcels (Properties)
 *   - Scheduling Sub-Registrar registry appointments with transfer area & boundary details
 *   - Securely uploading KYC, Aadhaar, PAN, Khasra, and Witness documents (via IPFS + AES-256)
 *   - Viewing appointment status timelines and active transactions
 *
 * WORKFLOW ROLE:
 *   Phase 3 Citizen Workflow (per Excalidraw Workflow Diagram):
 *   Corresponds to the "Seller / Buyer User Dashboard -> Appointment & Documents"
 *   block, feeding staged records directly into the Sub-Registrar queue.
 *
 * ENDPOINTS:
 *   - GET  /api/citizen/properties                 (List authenticated citizen's properties)
 *   - POST /api/citizen/appointments               (Book a new registry appointment)
 *   - GET  /api/citizen/appointments               (List citizen's booked appointments)
 *   - GET  /api/citizen/appointments/:id           (Get detailed appointment timeline & docs)
 *   - POST /api/citizen/appointments/:id/documents (Upload and anchor documents to appointment)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect') and role.middleware.js ('authorizeRoles("CITIZEN")')
 *   - Enforces user ownership checks to ensure citizens cannot view/alter other citizens' data.
 *   - Raw files are hashed (SHA-256) and CIDs encrypted (AES-256-GCM) via document.service.js.
 * ============================================================================
 */

const prisma = require("../config/db");
const { processAndStoreDocument, getDecryptedDocument, VALID_DOCUMENT_TYPES } = require("../services/document.service");

/**
 * Lists all active properties owned by the authenticated citizen.
 * Route: GET /api/citizen/properties
 */
async function getMyProperties(req, res, next) {
  try {
    const userId = req.user.id;

    const properties = await prisma.property.findMany({
      where: {
        currentOwnerId: userId,
        status: "ACTIVE",
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json({
      status: "success",
      count: properties.length,
      data: {
        properties,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Books a new Sub-Registrar office appointment for land transfer.
 * Route: POST /api/citizen/appointments
 */
async function bookAppointment(req, res, next) {
  try {
    const userId = req.user.id;
    const {
      propertyId,
      office,
      date,
      slot,
      purpose = "TRANSFER",
      buyerName,
      buyerPhone,
      buyerAadhaarLast4,
      buyerId = null,
      sellerName,
      sellerPhone,
      sellerAadhaarLast4,
      transferArea,
      transferAreaUnit = "BIGHA",
      isPartialTransfer = false,
      chaturSeema,
      notes,
      documents,
    } = req.body;

    // Validate mandatory fields
    if (!propertyId || !office || !date || !slot) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: 'propertyId', 'office', 'date', and 'slot' are required fields.",
      });
    }

    // Verify property exists
    const property = await prisma.property.findUnique({
      where: { propertyId },
    });

    if (!property) {
      return res.status(404).json({
        status: "error",
        message: `Property with ID '${propertyId}' not found.`,
      });
    }

    // Validate ownership: If user is seller, verify they are current owner
    if (property.currentOwnerId !== userId) {
      // If user is buyer, verify buyerId matches
      if (buyerId && buyerId !== userId) {
        return res.status(403).json({
          status: "error",
          message: "You can only book appointments for properties you own or are purchasing.",
        });
      }
    }

    // Validate transfer area if partial transfer
    if (transferArea) {
      const requestedArea = parseFloat(transferArea);
      const totalArea = property.totalAreaBigha ? parseFloat(property.totalAreaBigha) : parseFloat(property.areaSqFt);

      if (isPartialTransfer && requestedArea >= totalArea) {
        return res.status(400).json({
          status: "error",
          message: `Validation Error: Partial transfer area (${requestedArea}) cannot be greater than or equal to total land area (${totalArea}).`,
        });
      }
    }

    // Parse appointment date (YYYY-MM-DD)
    const appointmentDate = new Date(date);
    if (isNaN(appointmentDate.getTime())) {
      return res.status(400).json({
        status: "error",
        message: "Invalid date format. Expected YYYY-MM-DD.",
      });
    }

    // Create Appointment record in PostgreSQL
    const appointment = await prisma.appointment.create({
      data: {
        userId,
        propertyId,
        office: office.trim(),
        date: appointmentDate,
        slot: slot.trim(),
        purpose,
        status: "PENDING",
        // Buyer & Seller details
        buyerId: buyerId || (property.currentOwnerId !== userId ? userId : null),
        buyerName: buyerName ? buyerName.trim() : null,
        buyerPhone: buyerPhone ? buyerPhone.trim() : null,
        buyerAadhaarLast4: buyerAadhaarLast4 ? String(buyerAadhaarLast4).slice(-4) : null,
        sellerName: sellerName ? sellerName.trim() : req.user.name,
        sellerPhone: sellerPhone ? sellerPhone.trim() : req.user.phone,
        sellerAadhaarLast4: sellerAadhaarLast4 ? String(sellerAadhaarLast4).slice(-4) : null,
        // Transfer area and boundary
        transferArea: transferArea ? parseFloat(transferArea) : null,
        transferAreaUnit: transferAreaUnit || "BIGHA",
        isPartialTransfer: Boolean(isPartialTransfer),
        chaturSeema: chaturSeema || null,
        notes: notes ? notes.trim() : null,
      },
      include: {
        property: true,
      },
    });

    // Attach any pre-staged documents (uploaded via POST /api/documents/upload)
    const docIds = Array.isArray(documents)
      ? documents.map((d) => d?.docId || d?.id).filter(Boolean)
      : [];
    if (docIds.length > 0) {
      await prisma.document.updateMany({
        where: {
          id: { in: docIds },
          uploadedById: userId,
        },
        data: {
          appointmentId: appointment.id,
          state: "ATTACHED",
        },
      });
    }

    res.status(201).json({
      status: "success",
      message: "Registry appointment booked successfully. Please upload mandatory documents.",
      data: {
        appointment,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Lists all registry appointments booked by or involving the logged-in citizen.
 * Route: GET /api/citizen/appointments
 */
async function getMyAppointments(req, res, next) {
  try {
    const userId = req.user.id;

    const appointments = await prisma.appointment.findMany({
      where: {
        OR: [
          { userId },
          { buyerId: userId },
        ],
      },
      include: {
        property: {
          select: {
            propertyId: true,
            khasraNumber: true,
            district: true,
            tehsil: true,
            village: true,
            areaSqFt: true,
            totalAreaBigha: true,
          },
        },
        documents: {
          select: {
            id: true,
            type: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            fileHash: true,
            state: true,
            createdAt: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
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
 * Fetches status timeline, property, and documents for a single appointment.
 * Route: GET /api/citizen/appointments/:id
 */
async function getAppointmentById(req, res, next) {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        property: true,
        documents: {
          select: {
            id: true,
            type: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            fileHash: true,
            state: true,
            createdAt: true,
          },
        },
      },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${id}' not found.`,
      });
    }

    // Access control: citizen must be creator or buyer
    if (appointment.userId !== userId && appointment.buyerId !== userId) {
      return res.status(403).json({
        status: "error",
        message: "Forbidden: You are not authorized to view this appointment.",
      });
    }

    res.status(200).json({
      status: "success",
      data: {
        appointment,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Uploads and securely anchors a document (Sale Deed, Aadhaar, PAN, Khasra, etc.)
 * to a specific booked appointment.
 * Route: POST /api/citizen/appointments/:id/documents
 */
async function uploadAppointmentDocument(req, res, next) {
  try {
    const userId = req.user.id;
    const { id: appointmentId } = req.params;
    const { documentType } = req.body;

    // Validate uploaded file
    if (!req.file) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: No file uploaded. Please attach a file under form field 'file' or 'document'.",
      });
    }

    if (!documentType) {
      return res.status(400).json({
        status: "error",
        message: `Validation Error: 'documentType' is required. Allowed types: ${VALID_DOCUMENT_TYPES.join(", ")}`,
      });
    }

    // Verify appointment exists and belongs to citizen
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
    });

    if (!appointment) {
      return res.status(404).json({
        status: "error",
        message: `Appointment with ID '${appointmentId}' not found.`,
      });
    }

    if (appointment.userId !== userId && appointment.buyerId !== userId) {
      return res.status(403).json({
        status: "error",
        message: "Forbidden: You can only upload documents for your own appointments.",
      });
    }

    // Process through Phase 2 secure pipeline:
    // Multer Buffer -> SHA-256 File Hash -> Pinata IPFS -> AES-256-GCM Encrypted CID -> Postgres
    const result = await processAndStoreDocument({
      fileBuffer: req.file.buffer,
      fileName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      uploadedById: userId,
      documentType,
      appointmentId,
      state: "ATTACHED",
    });

    res.status(201).json({
      status: "success",
      message: `Document of type '${documentType}' uploaded and anchored securely.`,
      data: {
        document: {
          id: result.document.id,
          appointmentId: result.document.appointmentId,
          type: result.document.type,
          fileName: result.document.fileName,
          sizeBytes: result.document.sizeBytes,
          fileHash: result.fileHash, // SHA-256 hash for smart contract anchoring
          state: result.document.state,
          createdAt: result.document.createdAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Searches registered CITIZEN users by name, email, or phone for Buyer Identification.
 * Route: GET /api/citizen/buyers/lookup?q=...
 */
async function lookupBuyers(req, res, next) {
  try {
    const userId = req.user.id;
    const q = String(req.query.q || "").trim();

    const where = {
      role: "CITIZEN",
      isActive: true,
      id: { not: userId },
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const buyers = await prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
      },
      take: 10,
      orderBy: { name: "asc" },
    });

    res.status(200).json({
      status: "success",
      count: buyers.length,
      data: { buyers },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getMyProperties,
  bookAppointment,
  getMyAppointments,
  getAppointmentById,
  uploadAppointmentDocument,
  lookupBuyers,
};
