/**
 * ============================================================================
 * MODULE: document.service.js
 * DIRECTORY: Backend/src/services/document.service.js
 *
 * DESCRIPTION:
 *   Central orchestrator for the B.H.U.M.I. document ingestion pipeline.
 *   Coordinates:
 *     1. In-memory file buffer processing
 *     2. SHA-256 cryptographic raw buffer hashing (docHash)
 *     3. IPFS file pinning via Pinata (CID)
 *     4. AES-256-GCM authenticated encryption of the CID
 *     5. PostgreSQL persistence with encrypted reference (storageReference)
 *     6. Authorized on-demand server-side CID decryption for verification
 *
 * WORKFLOW ROLE:
 *   Phase 2 Security & IPFS Storage Backbone (per Excalidraw Workflow Diagram):
 *   - Enforces Rule 7.2: Exact Document Pipeline:
 *     File Upload (Multer) -> IPFS (Pinata) -> AES-256-GCM -> SHA-256 -> Postgres.
 *   - Enforces Rule 7.3: No plaintext CIDs stored in the database.
 *
 * INPUTS:
 *   - processAndStoreDocument({ fileBuffer, fileName, mimeType, sizeBytes, uploadedById, documentType, ... })
 *   - getDecryptedDocument(documentId)
 *
 * OUTPUTS:
 *   - processAndStoreDocument: Saved Document record containing encrypted storageReference and fileHash
 *   - getDecryptedDocument: Document record with decrypted plaintext CID and gateway viewing URL
 * ============================================================================
 */

const prisma = require("../config/db");
const { uploadFileToIPFS, getGatewayUrl } = require("./pinata.service");
const { encryptCid, decryptCid, computeFileHash } = require("../utils/crypto.util");

/**
 * Valid DocumentType enum values matching prisma/schema.prisma
 */
const VALID_DOCUMENT_TYPES = [
  "SALE_DEED",
  "IDENTITY_PROOF",
  "LAND_MAP",
  "ENCUMBRANCE_CERT",
  "TAX_RECEIPT",
  "AADHAAR",
  "PAN_CARD",
  "KHASRA_DOC",
  "PROPERTY_IMAGE",
  "BUYER_IMAGE_PROOF",
  "CHATUR_SEEMA",
  "WITNESS_DOCS",
  "SELLER_PHOTO",
  "BUYER_PHOTO",
  "SELLER_SIGNATURE",
  "BUYER_SIGNATURE",
  "WITNESS1_SIGNATURE",
  "WITNESS2_SIGNATURE",
];

/**
 * Executes the complete 4-step secure document ingestion pipeline:
 *   Step 1: Compute SHA-256 hash of raw file bytes (docHash).
 *   Step 2: Upload raw file buffer to IPFS via Pinata to obtain content CID.
 *   Step 3: Encrypt CID using AES-256-GCM (two-way authenticated encryption).
 *   Step 4: Persist document metadata in PostgreSQL with encrypted CID and raw hash.
 *
 * @param {object} params
 * @param {Buffer} params.fileBuffer - Raw file buffer from Multer memory storage
 * @param {string} params.fileName - Original file name (e.g., "sale_deed.pdf")
 * @param {string} params.mimeType - File MIME type (e.g., "application/pdf")
 * @param {number} params.sizeBytes - File size in bytes
 * @param {string} params.uploadedById - User ID of citizen or official uploading the doc
 * @param {string} params.documentType - Enum value from DocumentType
 * @param {string} [params.applicationId] - Optional linked Application ID
 * @param {string} [params.appointmentId] - Optional linked Appointment ID
 * @param {string} [params.state] - 'STAGED' or 'ATTACHED' (defaults automatically)
 * @returns {Promise<{document: object, cid: string, gatewayUrl: string, fileHash: string}>}
 */
async function processAndStoreDocument({
  fileBuffer,
  fileName,
  mimeType,
  sizeBytes,
  uploadedById,
  documentType,
  applicationId = null,
  appointmentId = null,
  state = null,
}) {
  if (!fileBuffer || !Buffer.isBuffer(fileBuffer)) {
    throw new Error("Invalid file buffer: Expected non-empty Buffer");
  }

  if (!fileName || !uploadedById || !documentType) {
    throw new Error("Missing required metadata: 'fileName', 'uploadedById', and 'documentType' are mandatory");
  }

  // Normalize and validate document type
  const normalizedType = documentType.toUpperCase();
  if (!VALID_DOCUMENT_TYPES.includes(normalizedType)) {
    throw new Error(`Invalid documentType: '${documentType}'. Valid types: ${VALID_DOCUMENT_TYPES.join(", ")}`);
  }

  // 1. Compute SHA-256 raw file hash (docHash for smart contract anchoring)
  const fileHash = computeFileHash(fileBuffer);

  // 2. Upload raw buffer to IPFS (Pinata)
  const ipfsResult = await uploadFileToIPFS(fileBuffer, fileName, {
    uploadedById,
    documentType: normalizedType,
  });
  const plainCid = ipfsResult.cid;

  // 3. Encrypt CID using AES-256-GCM (two-way authenticated encryption)
  const encryptedCid = encryptCid(plainCid);

  // Determine staged vs attached state
  const documentState = state || (applicationId || appointmentId ? "ATTACHED" : "STAGED");

  // 4. Persist in PostgreSQL
  const savedDocument = await prisma.document.create({
    data: {
      fileName,
      mimeType,
      sizeBytes: sizeBytes || fileBuffer.length,
      uploadedById,
      type: normalizedType,
      state: documentState,
      storageReference: encryptedCid, // Strictly stored as encrypted string iv:authTag:encryptedHex
      fileHash, // SHA-256 hash of original file bytes
      applicationId: applicationId || null,
      appointmentId: appointmentId || null,
    },
  });

  return {
    document: savedDocument,
    cid: plainCid,
    gatewayUrl: getGatewayUrl(plainCid),
    fileHash,
  };
}

/**
 * Retrieves a document by ID and safely decrypts its IPFS CID to generate a secure viewing URL.
 * Strictly used by authorized Registrars, HQ officials, or owning Citizens.
 *
 * @param {string} documentId - Primary key of Document table
 * @returns {Promise<object>} - Document record augmented with decrypted `cid` and `gatewayUrl`
 */
async function getDecryptedDocument(documentId) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      uploadedBy: {
        select: { id: true, name: true, email: true, role: true },
      },
    },
  });

  if (!doc) {
    const error = new Error(`Document with ID '${documentId}' not found.`);
    error.statusCode = 404;
    throw error;
  }

  // Decrypt the AES-256-GCM ciphertext to recover the plaintext IPFS CID
  const decryptedCid = decryptCid(doc.storageReference);
  const gatewayUrl = getGatewayUrl(decryptedCid);

  return {
    ...doc,
    cid: decryptedCid,
    gatewayUrl,
  };
}

/**
 * Attaches a previously STAGED document to an Application.
 *
 * @param {string} documentId - Document ID
 * @param {string} applicationId - Application ID
 */
async function attachDocumentToApplication(documentId, applicationId) {
  return prisma.document.update({
    where: { id: documentId },
    data: {
      applicationId,
      state: "ATTACHED",
    },
  });
}

/**
 * Attaches a previously STAGED document to an Appointment.
 *
 * @param {string} documentId - Document ID
 * @param {string} appointmentId - Appointment ID
 */
async function attachDocumentToAppointment(documentId, appointmentId) {
  return prisma.document.update({
    where: { id: documentId },
    data: {
      appointmentId,
      state: "ATTACHED",
    },
  });
}

module.exports = {
  processAndStoreDocument,
  getDecryptedDocument,
  attachDocumentToApplication,
  attachDocumentToAppointment,
  VALID_DOCUMENT_TYPES,
};
