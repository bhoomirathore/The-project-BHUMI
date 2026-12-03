/**
 * ============================================================================
 * MODULE: payment.routes.js
 * DIRECTORY: Backend/src/routes/payment.routes.js
 *
 * DESCRIPTION:
 *   Express Router declaring government royalty payment endpoints for Project B.H.U.M.I.
 *   Provides routes to initiate royalty orders, verify payment confirmation, and
 *   retrieve official payment receipts and audit hashes.
 *
 * WORKFLOW ROLE:
 *   Phase 5 Payment Layer (per Excalidraw Workflow Diagram):
 *   Allows citizens and registrars to process statutory payments when appointments
 *   reach PAYMENT_PENDING status.
 *
 * ENDPOINTS:
 *   - POST /api/payments/create-order   (Initiates payment order)
 *   - POST /api/payments/verify         (Confirms payment & advances to PAID)
 *   - GET  /api/payments/:appointmentId (Fetches receipt & paymentHash)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect')
 * ============================================================================
 */

const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/payment.controller");
const { protect } = require("../middlewares/auth.middleware");

// Enforce authentication across payment endpoints
router.use(protect);

// ── Payment Routes ────────────────────────────────────────────────────────────
router.post("/create-order", paymentController.createOrder);
router.post("/verify", paymentController.verifyPayment);
router.get("/:appointmentId", paymentController.getReceipt);

module.exports = router;
