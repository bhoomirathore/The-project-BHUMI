/**
 * ============================================================================
 * MODULE: error.middleware.js
 * DIRECTORY: Backend/src/middlewares/error.middleware.js
 *
 * DESCRIPTION:
 *   Centralized global error-handling middleware for Express. Catches uncaught
 *   exceptions, database constraint errors, validation failures, and malformed
 *   requests, formatting them into consistent, clean JSON responses.
 *
 * WORKFLOW ROLE:
 *   System-wide Error Boundary — Guarantees that internal stack traces and raw
 *   database errors are never leaked to clients, returning predictable status codes.
 *
 * INPUTS:
 *   - (err, req, res, next): Express 4-argument error handler signature
 *
 * OUTPUTS:
 *   - JSON payload: { status: "error", message: string, details?: any }
 * ============================================================================
 */

function errorHandler(err, req, res, next) {
  // Log internal error for server monitoring
  console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);

  // Handle malformed JSON body in incoming requests
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      status: "error",
      message: "Malformed JSON payload in request body.",
    });
  }

  // Handle Prisma unique constraint violation (P2002)
  if (err.code === "P2002") {
    const targetFields = err.meta && err.meta.target ? err.meta.target.join(", ") : "field";
    return res.status(409).json({
      status: "error",
      message: `A record with this ${targetFields} already exists.`,
    });
  }

  // Handle Prisma record not found (P2025)
  if (err.code === "P2025") {
    return res.status(404).json({
      status: "error",
      message: "The requested record was not found.",
    });
  }

  // Handle JWT specific errors
  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({
      status: "error",
      message: "Invalid authentication token.",
    });
  }

  if (err.name === "TokenExpiredError") {
    return res.status(401).json({
      status: "error",
      message: "Authentication token has expired.",
    });
  }

  // Handle Prisma connection / availability errors (e.g. P1001, P1002, P1008, P1017, PrismaClientInitializationError)
  const isPrismaDbUnavailable =
    err.name === "PrismaClientInitializationError" ||
    err.name === "PrismaClientRustPanicError" ||
    (typeof err.code === "string" && /^P1\d{3}$/.test(err.code));

  if (isPrismaDbUnavailable) {
    return res.status(503).json({
      status: "error",
      message: "Database unavailable. Please try again.",
    });
  }

  // Catch any other Prisma error without leaking SQL, schema, or hostnames
  if (typeof err.name === "string" && err.name.startsWith("Prisma")) {
    return res.status(500).json({
      status: "error",
      message: "Something went wrong. Please try again.",
    });
  }

  // General HTTP status and safe message fallback (never leak internal details in any environment)
  const rawStatus = err.statusCode || err.status || 500;
  const statusCode = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;

  res.status(statusCode).json({
    status: "error",
    message:
      statusCode >= 500
        ? "Something went wrong. Please try again."
        : err.message || "Request could not be processed.",
  });
}

module.exports = {
  errorHandler,
};
