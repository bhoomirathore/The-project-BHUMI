/**
 * ============================================================================
 * MODULE: crypto.util.js
 * DIRECTORY: Backend/src/utils/crypto.util.js
 *
 * DESCRIPTION:
 *   Core cryptographic engine for Project B.H.U.M.I. Provides:
 *   1. Two-way AES-256-GCM authenticated encryption/decryption for IPFS CIDs.
 *   2. One-way SHA-256 hashing for document buffers (docHash) and payload receipts.
 *
 * WORKFLOW ROLE:
 *   Phase 2 Security Layer (per Excalidraw Workflow Diagram):
 *   - Enforces Rule 7.3: Never stores plaintext IPFS CIDs in PostgreSQL.
 *   - Computes SHA-256 raw file buffer hashes for on-chain anchoring in Phase 6.
 *
 * INPUTS:
 *   - encryptCid(cid): Raw IPFS CID string (e.g., 'Qm...', 'bafy...')
 *   - decryptCid(cipherText): Serialized encrypted string format 'iv:authTag:encryptedHex'
 *   - computeFileHash(buffer): Buffer of uploaded document
 *   - computeHash(data): Arbitrary string or Buffer
 *
 * OUTPUTS:
 *   - encryptCid: 'iv:authTag:encryptedHex' (safe for PostgreSQL storage)
 *   - decryptCid: Original plaintext CID string
 *   - computeFileHash: 66-character '0x' prefixed SHA-256 hex string
 *
 * SECURITY:
 *   - Algorithm: AES-256-GCM with 16-byte random IV and 16-byte authentication tag.
 *   - Tamper-resistant: Decryption automatically fails if ciphertext or tag is modified.
 *   - Key derivation: Safely derives a deterministic 32-byte key from CID_ENCRYPTION_KEY.
 * ============================================================================
 */

const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16; // 128 bits
const RAW_KEY = process.env.CID_ENCRYPTION_KEY || "bhumi_super_secure_cid_encryption_key_32_bytes_minimum_length_2026";

/**
 * Derives a strictly guaranteed 32-byte (256-bit) buffer key from the environment.
 * If a 64-character hex string is supplied, it parses as hex; otherwise computes SHA-256 digest.
 */
function getEncryptionKey() {
  if (/^[0-9a-fA-F]{64}$/.test(RAW_KEY)) {
    return Buffer.from(RAW_KEY, "hex");
  }
  return crypto.createHash("sha256").update(RAW_KEY).digest();
}

/**
 * Encrypts an IPFS Content Identifier (CID) using AES-256-GCM.
 *
 * @param {string} cid - Plaintext IPFS CID
 * @returns {string} - Formatted as 'iv:authTag:encryptedHex'
 */
function encryptCid(cid) {
  if (!cid || typeof cid !== "string") {
    throw new Error("Invalid input: CID must be a non-empty string");
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(cid, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  // Return composite string: iv:authTag:encryptedHex
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
}

/**
 * Decrypts an encrypted CID string back to its plaintext representation.
 *
 * @param {string} cipherText - Composite string 'iv:authTag:encryptedHex'
 * @returns {string} - Original plaintext CID
 * @throws {Error} - If format is invalid or authentication tag check fails (tampered data)
 */
function decryptCid(cipherText) {
  if (!cipherText || typeof cipherText !== "string") {
    throw new Error("Invalid input: Ciphertext must be a non-empty string");
  }

  const parts = cipherText.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid ciphertext format. Expected 'iv:authTag:encryptedHex'");
  }

  const [ivHex, authTagHex, encryptedHex] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedHex, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

/**
 * Computes the SHA-256 cryptographic hash of a raw file buffer.
 * Formatted with standard '0x' prefix for compatibility with EVM bytes32 fields (66 characters).
 *
 * @param {Buffer} buffer - Raw file bytes from Multer memory storage
 * @returns {string} - 66-character '0x' prefixed SHA-256 hex string
 */
function computeFileHash(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    throw new Error("Invalid input: Expected a Buffer to compute file hash");
  }
  const hash = crypto.createHash("sha256").update(buffer).digest("hex");
  return `0x${hash}`;
}

/**
 * Computes a standard SHA-256 hash for arbitrary string or buffer data.
 *
 * @param {string|Buffer} data - Content to hash
 * @returns {string} - 64-character SHA-256 hex string
 */
function computeHash(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

module.exports = {
  encryptCid,
  decryptCid,
  computeFileHash,
  computeHash,
};
