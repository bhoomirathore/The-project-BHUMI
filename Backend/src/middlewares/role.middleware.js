/**
 * ============================================================================
 * MODULE: role.middleware.js
 * DIRECTORY: Backend/src/middlewares/role.middleware.js
 *
 * DESCRIPTION:
 *   Role-Based Access Control (RBAC) authorization middleware factory.
 *   Restricts endpoint execution to specific authenticated roles.
 *
 * WORKFLOW ROLE:
 *   Phase 1 RBAC Layer — Enforces portal separation (Citizen, Registrar, HQ).
 *   Prevents Citizens from calling Registrar endpoints, Registrars from calling
 *   HQ admin operations, etc.
 *
 * INPUTS:
 *   - authorizeRoles(...allowedRoles): List of permitted roles (e.g. "CITIZEN", "REGISTRAR", "GOVERNMENT_HQ")
 *   - req.user: Populated by auth.middleware.js (protect)
 *
 * OUTPUTS:
 *   - Calls next() if req.user.role is authorized
 *   - 403 Forbidden JSON response if role is not permitted
 *
 * ALIAS SUPPORT:
 *   - Supports "HQ" and "GOVERNMENT_HQ" synonymously for complete compatibility.
 * ============================================================================
 */

/**
 * Normalizes role strings to match database enum values.
 * Maps 'HQ' -> 'GOVERNMENT_HQ' if needed.
 */
function normalizeRole(role) {
  if (!role) return "";
  const upper = String(role).toUpperCase();
  if (upper === "HQ") return "GOVERNMENT_HQ";
  return upper;
}

/**
 * Higher-order middleware function to authorize requests based on user roles.
 * Must be preceded by `protect` middleware in the route definition.
 *
 * @param {...string} allowedRoles - Permitted roles (e.g. 'CITIZEN', 'REGISTRAR', 'GOVERNMENT_HQ', 'HQ')
 * @returns {Function} Express middleware handler
 */
function authorizeRoles(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map(normalizeRole);

  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        status: "error",
        message: "Unauthorized: User context not authenticated.",
      });
    }

    const userRoleNormalized = normalizeRole(req.user.role);

    if (!normalizedAllowed.includes(userRoleNormalized)) {
      return res.status(403).json({
        status: "error",
        message: `Forbidden: Access denied. Role '${req.user.role}' is not authorized for this resource.`,
      });
    }

    next();
  };
}

module.exports = {
  authorizeRoles,
};
