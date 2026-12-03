/**
 * ============================================================================
 * MODULE: auth.middleware.js
 * DIRECTORY: Backend/src/middlewares/auth.middleware.js
 *
 * DESCRIPTION:
 *   Authentication guard middleware ('protect'). Extracts and validates incoming
 *   Bearer JSON Web Tokens from the HTTP Authorization header. Hydrates the
 *   Express request object with the authenticated user's database record.
 *
 * WORKFLOW ROLE:
 *   Phase 1 Auth Layer — Front-line security gateway for all protected endpoints
 *   across Citizen, Registrar, and HQ portals.
 *
 * INPUTS:
 *   - req.headers.authorization: Format "Bearer <jwt-token>"
 *
 * OUTPUTS:
 *   - Calls next() and sets req.user to active User record (omitting passwordHash)
 *   - 401 Unauthorized JSON response if token is missing, invalid, or expired
 *
 * SECURITY:
 *   - Validates user existence and verifies isActive === true in PostgreSQL.
 *   - Strips passwordHash and reset tokens before attaching user to req.
 * ============================================================================
 */

const { verifyToken } = require("../utils/jwt.util");
const prisma = require("../config/db");

/**
 * Protect middleware: Ensures the incoming request has a valid JWT Bearer token
 * and that the corresponding user account exists and is active.
 */
async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        status: "error",
        message: "Unauthorized: Missing or malformed Authorization header. Expected 'Bearer <token>'.",
      });
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      return res.status(401).json({
        status: "error",
        message: "Unauthorized: Token not provided.",
      });
    }

    // Verify token cryptographic signature and expiry
    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (jwtErr) {
      if (jwtErr.name === "TokenExpiredError") {
        return res.status(401).json({
          status: "error",
          message: "Unauthorized: Token has expired. Please log in again.",
        });
      }
      return res.status(401).json({
        status: "error",
        message: "Unauthorized: Invalid token signature.",
      });
    }

    // Query active user from PostgreSQL
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        address: true,
        chainAddress: true,
        googleId: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        status: "error",
        message: "Unauthorized: User account associated with this token no longer exists.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        status: "error",
        message: "Forbidden: Account has been deactivated. Contact an administrator.",
      });
    }

    // Attach sanitized user to request context
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  protect,
};
