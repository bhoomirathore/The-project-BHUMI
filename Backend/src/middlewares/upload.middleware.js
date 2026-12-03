/**
 * ============================================================================
 * MODULE: upload.middleware.js
 * DIRECTORY: Backend/src/middlewares/upload.middleware.js
 *
 * DESCRIPTION:
 *   Multer memory storage configuration for citizen and registrar document uploads.
 *   Holds uploaded files in volatile memory (Buffer) rather than persisting them
 *   unencrypted to the local filesystem.
 *
 * WORKFLOW ROLE:
 *   Phase 2 Document Ingestion — Prepares raw file buffers for direct SHA-256
 *   hashing and Pinata IPFS transmission in document.service.js.
 *
 * INPUTS:
 *   - HTTP multipart/form-data requests with files (PDF, PNG, JPG/JPEG)
 *
 * OUTPUTS:
 *   - Populates req.file or req.files with in-memory { buffer, originalname, mimetype, size }
 *   - Rejects files exceeding 10MB or containing unapproved MIME types
 *
 * SECURITY:
 *   - Zero disk persistence: Prevents sensitive unencrypted KYC/Aadhaar/PAN
 *     documents from lingering on local server drives.
 * ============================================================================
 */

const multer = require("multer");

// In-memory buffer storage
const storage = multer.memoryStorage();

// Allowed MIME types for land registry documentation
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
];

// 10 Megabytes maximum file size limit
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * File filter enforcing document type restrictions.
 */
function fileFilter(req, file, cb) {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype.toLowerCase())) {
    cb(null, true);
  } else {
    cb(
      new Error(
        `Invalid file format: ${file.mimetype}. Only PDF, JPEG, and PNG files are accepted.`
      ),
      false
    );
  }
}

// Multer upload instance
const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
  },
  fileFilter,
});

/**
 * Middleware factory for a single uploaded file.
 * @param {string} fieldName - Form field name (default: "file")
 */
function uploadSingle(fieldName = "file") {
  return upload.single(fieldName);
}

/**
 * Middleware factory for multiple files on a single field.
 * @param {string} fieldName - Form field name
 * @param {number} maxCount - Maximum allowed files
 */
function uploadArray(fieldName = "files", maxCount = 5) {
  return upload.array(fieldName, maxCount);
}

/**
 * Middleware factory for specific named fields.
 * @param {Array<{name: string, maxCount: number}>} fields
 */
function uploadFields(fields) {
  return upload.fields(fields);
}

module.exports = {
  upload,
  uploadSingle,
  uploadArray,
  uploadFields,
};
