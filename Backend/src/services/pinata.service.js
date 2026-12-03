/**
 * ============================================================================
 * MODULE: pinata.service.js
 * DIRECTORY: Backend/src/services/pinata.service.js
 *
 * DESCRIPTION:
 *   Decentralized IPFS storage service wrapping Pinata's Pinning API.
 *   Uploads binary document buffers (PDFs, land maps, signatures) to IPFS
 *   and retrieves Content Identifiers (CIDs) and secure gateway URLs.
 *
 * WORKFLOW ROLE:
 *   Phase 2 Decentralized Storage Layer (per Excalidraw Workflow Diagram):
 *   Receives raw file buffers, pins them to IPFS, and returns content addresses
 *   for subsequent AES-256-GCM encryption before database persistence.
 *
 * INPUTS:
 *   - uploadFileToIPFS(fileBuffer, fileName, metadata?): In-memory buffer & filename
 *   - getGatewayUrl(cid): Decrypted CID string
 *
 * OUTPUTS:
 *   - uploadFileToIPFS: { cid: string, gatewayUrl: string, sizeBytes: number }
 *
 * CONFIGURATION:
 *   - PINATA_API_KEY, PINATA_SECRET_API_KEY, or PINATA_JWT
 *   - PINATA_GATEWAY_URL (defaults to https://gateway.pinata.cloud)
 *   - Graceful mock CID fallback for offline dev environments when credentials are unset.
 * ============================================================================
 */

const axios = require("axios");
const FormData = require("form-data");
const crypto = require("crypto");

const PINATA_API_URL = "https://api.pinata.cloud/pinning/pinFileToIPFS";

/**
 * Returns the configured gateway URL for a given IPFS CID.
 * @param {string} cid - Plaintext IPFS Content Identifier
 * @returns {string} - Full HTTP gateway URL
 */
function getGatewayUrl(cid) {
  if (!cid) return "";
  const baseGateway = (process.env.PINATA_GATEWAY_URL || "https://gateway.pinata.cloud").replace(/\/+$/, "");
  return `${baseGateway}/ipfs/${cid}`;
}

/**
 * Uploads a raw file buffer to IPFS via Pinata.
 * If credentials are missing or placeholder in dev, generates a simulated CID so
 * local testing can continue without network blockers.
 *
 * @param {Buffer} fileBuffer - In-memory file buffer from Multer
 * @param {string} fileName - Original file name (e.g., 'khasra_map.pdf')
 * @param {object} [customMetadata] - Optional metadata tags for Pinata dashboard
 * @returns {Promise<{cid: string, gatewayUrl: string, sizeBytes: number}>}
 */
async function uploadFileToIPFS(fileBuffer, fileName, customMetadata = {}) {
  const { PINATA_API_KEY, PINATA_SECRET_API_KEY, PINATA_JWT } = process.env;

  const hasValidCredentials =
    PINATA_JWT ||
    (PINATA_API_KEY &&
      PINATA_SECRET_API_KEY &&
      !PINATA_API_KEY.includes("YOUR_") &&
      !PINATA_API_KEY.includes("mock_"));

  // Development mock fallback if Pinata keys are not yet configured
  if (!hasValidCredentials) {
    const mockHash = crypto.createHash("sha256").update(fileBuffer).digest("hex").slice(0, 44);
    const mockCid = `bafybeibhumimock${mockHash}`;
    console.log(`[IPFS] Dev mode: Pinata credentials not active. Generated simulated CID: ${mockCid}`);
    return {
      cid: mockCid,
      gatewayUrl: getGatewayUrl(mockCid),
      sizeBytes: fileBuffer.length,
      simulated: true,
    };
  }

  // Build multipart form payload for Pinata
  const formData = new FormData();
  formData.append("file", fileBuffer, {
    filename: fileName,
    contentType: "application/octet-stream",
  });

  const metadata = {
    name: fileName,
    keyvalues: {
      project: "BHUMI",
      uploadedAt: new Date().toISOString(),
      ...customMetadata,
    },
  };
  formData.append("pinataMetadata", JSON.stringify(metadata));
  formData.append("pinataOptions", JSON.stringify({ cidVersion: 1 }));

  const headers = {
    ...formData.getHeaders(),
  };

  if (PINATA_JWT) {
    headers.Authorization = `Bearer ${PINATA_JWT}`;
  } else {
    headers.pinata_api_key = PINATA_API_KEY;
    headers.pinata_secret_api_key = PINATA_SECRET_API_KEY;
  }

  const response = await axios.post(PINATA_API_URL, formData, {
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
    headers,
  });

  const cid = response.data.IpfsHash;

  return {
    cid,
    gatewayUrl: getGatewayUrl(cid),
    sizeBytes: response.data.PinSize || fileBuffer.length,
    simulated: false,
  };
}

module.exports = {
  uploadFileToIPFS,
  getGatewayUrl,
};
