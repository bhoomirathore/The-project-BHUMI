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
  const rawGateway = (process.env.PINATA_GATEWAY_URL || "").trim().replace(/\/+$/, "");
  const baseGateway = /^https?:\/\//i.test(rawGateway) ? rawGateway : "https://gateway.pinata.cloud";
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
  const PINATA_API_KEY = (process.env.PINATA_API_KEY || "").trim();
  const PINATA_SECRET_API_KEY = (process.env.PINATA_SECRET_API_KEY || "").trim();
  const PINATA_JWT = (process.env.PINATA_JWT || "").trim();

  const isPlaceholder = (val) =>
    !val || val.includes("YOUR_") || val.includes("your_") || val.includes("mock_");

  const hasValidCredentials =
    !isPlaceholder(PINATA_JWT) ||
    (!isPlaceholder(PINATA_API_KEY) && !isPlaceholder(PINATA_SECRET_API_KEY));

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

  if (!isPlaceholder(PINATA_JWT)) {
    headers.Authorization = `Bearer ${PINATA_JWT}`;
  } else {
    headers.pinata_api_key = PINATA_API_KEY;
    headers.pinata_secret_api_key = PINATA_SECRET_API_KEY;
  }

  let response;
  try {
    response = await axios.post(PINATA_API_URL, formData, {
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      timeout: 15000,
      headers,
    });
  } catch (err) {
    const detail = err.response?.data?.error?.details || err.response?.data?.error || err.message;
    const wrapped = new Error(`Pinata upload failed: ${detail}`);
    wrapped.statusCode = err.response?.status || 502;
    throw wrapped;
  }

  const cid = response.data.IpfsHash;

  return {
    cid,
    gatewayUrl: getGatewayUrl(cid),
    sizeBytes: response.data.PinSize || fileBuffer.length,
    simulated: false,
  };
}

/**
 * Fetches a pinned file buffer from Pinata's IPFS gateway using its CID.
 *
 * @param {string} cid - Plaintext IPFS Content Identifier
 * @returns {Promise<Buffer>} - Raw binary file buffer
 */
async function fetchFileFromIPFS(cid) {
  if (!cid || typeof cid !== "string") {
    const err = new Error("Invalid IPFS CID provided for retrieval.");
    err.statusCode = 400;
    throw err;
  }

  const url = getGatewayUrl(cid);
  const headers = {};
  const PINATA_JWT = (process.env.PINATA_JWT || "").trim();
  if (PINATA_JWT && !PINATA_JWT.includes("YOUR_") && !PINATA_JWT.includes("your_") && !PINATA_JWT.includes("mock_")) {
    headers.Authorization = `Bearer ${PINATA_JWT}`;
  }

  try {
    const response = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 20000,
      headers,
    });
    return Buffer.from(response.data);
  } catch (err) {
    const detail = err.response?.statusText || err.message;
    const wrapped = new Error(`Failed to fetch document from Pinata IPFS: ${detail}`);
    wrapped.statusCode = err.response?.status || 502;
    throw wrapped;
  }
}

module.exports = {
  uploadFileToIPFS,
  fetchFileFromIPFS,
  getGatewayUrl,
};
