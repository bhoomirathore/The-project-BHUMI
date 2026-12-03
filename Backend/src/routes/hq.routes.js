/**
 * ============================================================================
 * MODULE: hq.routes.js
 * DIRECTORY: Backend/src/routes/hq.routes.js
 *
 * DESCRIPTION:
 *   Express Router declaring all State Revenue Headquarters (HQ) endpoints.
 *   Provides route definitions for macro analytics, regional district breakdowns,
 *   Sub-Registrar official provisioning, and system audit log queries.
 *
 * WORKFLOW ROLE:
 *   Phase 7 State Oversight Layer (per Excalidraw Workflow Diagram):
 *   Restricts all routes exclusively to high-ranking GOVERNMENT_HQ officials.
 *
 * ENDPOINTS:
 *   - GET  /api/hq/analytics   (State-wide overview metrics)
 *   - GET  /api/hq/districts   (Regional parcel breakdown by district)
 *   - POST /api/hq/registrars  (Provision new Sub-Registrar account)
 *   - GET  /api/hq/registrars  (List all active Sub-Registrars)
 *   - GET  /api/hq/audit-logs  (Inspect system audit trail)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect') and role.middleware.js ('authorizeRoles("GOVERNMENT_HQ", "HQ")')
 * ============================================================================
 */

const express = require("express");
const router = express.Router();
const hqController = require("../controllers/hq.controller");
const { protect } = require("../middlewares/auth.middleware");
const { authorizeRoles } = require("../middlewares/role.middleware");

// Enforce authentication and GOVERNMENT_HQ role restriction across all HQ routes
router.use(protect);
router.use(authorizeRoles("GOVERNMENT_HQ", "HQ"));

// ── Analytics & Monitoring ────────────────────────────────────────────────────
router.get("/analytics", hqController.getAnalytics);
router.get("/districts", hqController.getDistrictsBreakdown);

// ── Official Onboarding & Management ──────────────────────────────────────────
router.post("/registrars", hqController.createRegistrar);
router.get("/registrars", hqController.listRegistrars);

// ── System Audit & Compliance ─────────────────────────────────────────────────
router.get("/audit-logs", hqController.getAuditLogs);

module.exports = router;
