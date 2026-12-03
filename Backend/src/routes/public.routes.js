/**
 * ============================================================================
 * MODULE: public.routes.js
 * DIRECTORY: Backend/src/routes/public.routes.js
 *
 * DESCRIPTION:
 *   Express Router declaring unauthenticated public verification endpoints.
 *   Enables open inspection of land titles and blockchain cryptographic hashes.
 *
 * WORKFLOW ROLE:
 *   Phase 6 Public Audit Layer — Open endpoint for citizens, banks, and auditors.
 *
 * ENDPOINTS:
 *   - GET /api/verify/:khasraNumber (Open public verification)
 * ============================================================================
 */

const express = require("express");
const router = express.Router();
const publicController = require("../controllers/public.controller");

// Open verification by Khasra number
router.get("/:khasraNumber", publicController.verifyKhasra);

module.exports = router;
