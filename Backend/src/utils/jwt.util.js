/**
 * ============================================================================
 * MODULE: jwt.util.js
 * DIRECTORY: Backend/src/utils/jwt.util.js
 *
 * DESCRIPTION:
 *   JSON Web Token (JWT) cryptographic utility module. Provides stateless token
 *   generation (signing) and signature verification helpers for authenticated
 *   sessions across the B.H.U.M.I. platform.
 *
 * WORKFLOW ROLE:
 *   Phase 1 Auth Layer — Encodes user ID and role into cryptographically signed
 *   bearer tokens during login/signup, and verifies tokens on protected routes.
 *
 * INPUTS:
 *   - signToken(payload, expiresIn?): { id, email, role, ... }
 *   - verifyToken(token): Raw JWT string from Authorization Bearer header
 *
 * OUTPUTS:
 *   - signToken: Signed JWT string
 *   - verifyToken: Decoded payload object containing { id, email, role, iat, exp }
 *
 * SECURITY:
 *   - Signs with HMAC-SHA256 using JWT_SECRET from environment.
 *   - Defaults to 7-day expiry unless overridden.
 * ============================================================================
 */

const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "bhumi_jwt_super_secret_signing_key_2026";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

/**
 * Signs a payload and returns a signed JSON Web Token.
 * @param {object} payload - Claims to embed in the token (e.g. { id, role, email })
 * @param {string} [expiresIn] - Optional custom expiry duration (defaults to JWT_EXPIRES_IN)
 * @returns {string} - Signed JWT token string
 */
function signToken(payload, expiresIn = JWT_EXPIRES_IN) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

/**
 * Verifies a JWT token's signature and expiration.
 * @param {string} token - Raw JWT string
 * @returns {object} - Decoded payload if valid
 * @throws {Error} - Throws JsonWebTokenError or TokenExpiredError on failure
 */
function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

module.exports = {
  signToken,
  verifyToken,
};
