/**
 * ============================================================================
 * MODULE: registrar.routes.js
 * DIRECTORY: Backend/src/routes/registrar.routes.js
 *
 * DESCRIPTION:
 *   Express Router declaring all Sub-Registrar Official endpoints for Project B.H.U.M.I.
 *   Provides route definitions for queue monitoring, IPFS document decryption/inspection,
 *   offline presence/e-KYC verification, biometric/digital signatures, and Khasra subdivision.
 *
 * WORKFLOW ROLE:
 *   Phase 4 Registrar API Specification (per Excalidraw Workflow Diagram):
 *   Restricts all endpoints exclusively to authenticated REGISTRAR accounts.
 *
 * ENDPOINTS:
 *   - GET   /api/registrar/appointments               (Incoming registry queue)
 *   - GET   /api/registrar/appointments/:id/documents (Decrypt and inspect IPFS documents)
 *   - PATCH /api/registrar/appointments/:id/verify-identity (e-KYC & offline check)
 *   - POST  /api/registrar/appointments/:id/initiate-transfer (Live photo & signatures)
 *   - POST  /api/registrar/appointments/:id/generate-khasra   (Khasra split & approve to PAYMENT_PENDING)
 *   - PATCH /api/registrar/appointments/:id/reject            (Reject appointment)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect') and role.middleware.js ('authorizeRoles("REGISTRAR")')
 *   - Handles live buyer photo upload via upload.middleware.js ('uploadSingle')
 * ============================================================================
 */

const express = require("express");
const router = express.Router();
const registrarController = require("../controllers/registrar.controller");
const { protect } = require("../middlewares/auth.middleware");
const { authorizeRoles } = require("../middlewares/role.middleware");
const { uploadSingle } = require("../middlewares/upload.middleware");

// Enforce authentication and REGISTRAR role restriction across all routes
router.use(protect);
router.use(authorizeRoles("REGISTRAR"));

// ── Queue & Document Inspection ───────────────────────────────────────────────
router.get("/appointments", registrarController.getQueue);
router.get("/parcels", registrarController.getParcels);
router.get("/appointments/:id/documents", registrarController.getAppointmentDocuments);
router.get("/documents/:docId/preview", registrarController.previewDocument);

// ── Stage 3 Biometrics & Signatures (Pinata IPFS + DB Persistence) ────────────
router.post(
  "/appointments/:id/biometrics",
  uploadSingle("file"),
  registrarController.uploadBiometricDocument
);
router.delete(
  "/appointments/:id/biometrics/:documentType",
  registrarController.removeBiometricDocument
);

// ── Stage 5 Payment Receipt (Pinata IPFS + CID+Hash Persistence) ──────────────
router.post(
  "/appointments/:id/payment-receipt",
  uploadSingle("file"),
  registrarController.uploadPaymentReceipt
);
router.post(
  "/appointments/:id/confirm-payment",
  registrarController.confirmPayment
);

// ── Verification Pipeline ─────────────────────────────────────────────────────
router.patch("/appointments/:id/verify-identity", registrarController.verifyIdentity);
router.post(
  "/appointments/:id/initiate-transfer",
  uploadSingle("livePhoto"),
  registrarController.initiateTransfer
);
router.post("/appointments/:id/generate-khasra", registrarController.generateKhasraAndApprove);
router.patch("/appointments/:id/return-stage", registrarController.returnToStage);
router.patch("/appointments/:id/reject", registrarController.rejectAppointment);

module.exports = router;
