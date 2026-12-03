/**
 * ============================================================================
 * MODULE: citizen.routes.js
 * DIRECTORY: Backend/src/routes/citizen.routes.js
 *
 * DESCRIPTION:
 *   Express Router declaring all citizen endpoints for Project B.H.U.M.I.
 *   Provides route definitions for property discovery, offline appointment booking,
 *   document upload, and appointment timeline tracking.
 *
 * WORKFLOW ROLE:
 *   Phase 3 Citizen API Specification (per Excalidraw Workflow Diagram):
 *   Restricts all endpoints exclusively to authenticated CITIZEN accounts.
 *
 * ENDPOINTS:
 *   - GET  /api/citizen/properties                 (List authenticated citizen's properties)
 *   - POST /api/citizen/appointments               (Book a new registry appointment)
 *   - GET  /api/citizen/appointments               (List citizen's booked appointments)
 *   - GET  /api/citizen/appointments/:id           (Get detailed appointment timeline)
 *   - POST /api/citizen/appointments/:id/documents (Upload and anchor documents)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect') and role.middleware.js ('authorizeRoles("CITIZEN")')
 *   - Handles file parsing via upload.middleware.js ('uploadSingle')
 * ============================================================================
 */

const express = require("express");
const router = express.Router();
const citizenController = require("../controllers/citizen.controller");
const { protect } = require("../middlewares/auth.middleware");
const { authorizeRoles } = require("../middlewares/role.middleware");
const { uploadSingle } = require("../middlewares/upload.middleware");

// Enforce authentication and CITIZEN role restriction across all citizen routes
router.use(protect);
router.use(authorizeRoles("CITIZEN"));

// ── Property Management ───────────────────────────────────────────────────────
router.get("/properties", citizenController.getMyProperties);
router.get("/buyers/lookup", citizenController.lookupBuyers);

// ── Appointment Management ────────────────────────────────────────────────────
router.post("/appointments", citizenController.bookAppointment);
router.get("/appointments", citizenController.getMyAppointments);
router.get("/appointments/:id", citizenController.getAppointmentById);

// ── Document Ingestion ────────────────────────────────────────────────────────
router.post(
  "/appointments/:id/documents",
  uploadSingle("file"),
  citizenController.uploadAppointmentDocument
);

module.exports = router;
