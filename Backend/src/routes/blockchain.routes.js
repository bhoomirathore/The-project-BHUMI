/**
 * ============================================================================
 * MODULE: blockchain.routes.js
 * DIRECTORY: Backend/src/routes/blockchain.routes.js
 *
 * DESCRIPTION:
 *   Express Router declaring Final Preview and Blockchain Anchoring routes.
 *   Provides endpoints to inspect pre-settlement previews and execute the
 *   government-sponsored on-chain mutation transaction.
 *
 * WORKFLOW ROLE:
 *   Phase 6 Registry Anchoring (per Excalidraw Workflow Diagram):
 *   Links the Sub-Registrar approval and payment to the smart contract write.
 *
 * ENDPOINTS:
 *   - GET  /api/registry/preview/:appointmentId (Protected - All authenticated roles)
 *   - POST /api/registry/anchor/:appointmentId  (Protected - REGISTRAR and GOVERNMENT_HQ)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect') and role.middleware.js ('authorizeRoles')
 * ============================================================================
 */

const express = require("express");
const router = express.Router();
const blockchainController = require("../controllers/blockchain.controller");
const { protect } = require("../middlewares/auth.middleware");
const { authorizeRoles } = require("../middlewares/role.middleware");

// Enforce authentication across registry routes
router.use(protect);

// Pre-settlement final review preview
router.get("/preview/:appointmentId", blockchainController.getFinalPreview);

// Execute on-chain anchor via Government Gas Relayer (Official action)
router.post(
  "/anchor/:appointmentId",
  authorizeRoles("REGISTRAR", "GOVERNMENT_HQ", "HQ"),
  blockchainController.anchorMutation
);

// Prepare ABI-encoded calldata for MetaMask / browser wallet signing
router.get(
  "/anchor/:appointmentId/tx-data",
  authorizeRoles("REGISTRAR", "GOVERNMENT_HQ", "HQ"),
  blockchainController.getAnchorTxData
);

// Record a MetaMask-signed anchor transaction in PostgreSQL
router.post(
  "/anchor/:appointmentId/confirm",
  authorizeRoles("REGISTRAR", "GOVERNMENT_HQ", "HQ"),
  blockchainController.confirmExternalAnchor
);

// Grant RELAYER_ROLE to an authenticated official's MetaMask wallet
router.post(
  "/grant-relayer",
  authorizeRoles("REGISTRAR", "GOVERNMENT_HQ", "HQ"),
  blockchainController.grantRelayerToWallet
);

// Poll async anchor status (ANCHORING | COMPLETED | ANCHOR_FAILED)
router.get(
  "/anchor/:appointmentId/status",
  blockchainController.getAnchorStatus
);

module.exports = router;
