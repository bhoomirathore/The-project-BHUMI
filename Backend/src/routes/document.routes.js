const express = require("express");
const router = express.Router();
const { protect } = require("../middlewares/auth.middleware");
const { uploadSingle } = require("../middlewares/upload.middleware");
const { processAndStoreDocument } = require("../services/document.service");

router.use(protect);

/**
 * Stage/upload a single document to IPFS (Pinata) + encrypt CID + persist in PostgreSQL.
 * Route: POST /api/documents/upload
 */
router.post("/upload", uploadSingle("file"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        status: "error",
        message: "No file uploaded. Please attach a file in the 'file' field.",
      });
    }

    const documentType = req.body.documentType || req.body.type || "SALE_DEED";

    const result = await processAndStoreDocument({
      fileBuffer: req.file.buffer,
      fileName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      uploadedById: req.user.id,
      documentType,
      applicationId: req.body.applicationId || null,
      appointmentId: req.body.appointmentId || null,
    });

    res.status(201).json({
      status: "success",
      data: {
        docId: result.document.id,
        document: result.document,
        fileName: result.document.fileName,
        mimeType: result.document.mimeType,
        size: result.document.sizeBytes,
        fileHash: result.fileHash,
        hash: result.fileHash,
        type: result.document.type,
        gatewayUrl: result.gatewayUrl,
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
