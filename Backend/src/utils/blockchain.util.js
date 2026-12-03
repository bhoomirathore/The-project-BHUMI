/**
 * ============================================================================
 * MODULE: blockchain.util.js
 * DIRECTORY: Backend/src/utils/blockchain.util.js
 *
 * DESCRIPTION:
 *   Canonical hashing and land-key helpers for Project B.H.U.M.I. on-chain
 *   anchoring (Phase 0 Specs):
 *   - toLandKey(district, tehsil, village, khasra): deterministic bytes32 key
 *   - computeCanonicalDocHash(deed): SHA-256 of canonical deed JSON (no payment)
 * ============================================================================
 */

const crypto = require("crypto");
const { ethers } = require("ethers");

/**
 * Computes a deterministic bytes32 landKey from full location + khasra.
 * Normalizes whitespace and casing so equivalent inputs produce the same key.
 */
function toLandKey(district, tehsil, village, khasra) {
  if (!district || !tehsil || !village || !khasra) {
    throw new Error("toLandKey requires district, tehsil, village, and khasra.");
  }
  return ethers.solidityPackedKeccak256(
    ["string", "string", "string", "string"],
    [
      String(district).trim().toLowerCase(),
      String(tehsil).trim().toLowerCase(),
      String(village).trim().toLowerCase(),
      String(khasra).trim().toLowerCase(),
    ]
  );
}

/**
 * Computes canonical SHA-256 docHash (0x-prefixed bytes32) from deed fields.
 * Excludes all payment data; chains versions via previousDocHash.
 */
function computeCanonicalDocHash({
  buyerIdHash,
  sellerIdHash,
  khasraNumber,
  area,
  previousDocHash = "0x0000000000000000000000000000000000000000000000000000000000000000",
}) {
  const canonicalPayload = {
    area: String(area ?? ""),
    buyerIdHash: String(buyerIdHash ?? ""),
    khasraNumber: String(khasraNumber ?? ""),
    previousDocHash: String(previousDocHash),
    sellerIdHash: String(sellerIdHash ?? ""),
  };
  const json = JSON.stringify(canonicalPayload);
  const hex = crypto.createHash("sha256").update(json).digest("hex");
  return `0x${hex}`;
}

module.exports = {
  toLandKey,
  computeCanonicalDocHash,
};
