/**
 * ============================================================================
 * MODULE: auth.routes.js
 * DIRECTORY: Backend/src/routes/auth.routes.js
 *
 * DESCRIPTION:
 *   Express Router declaring all authentication and identity management routes.
 *   Attaches validation and guard middlewares to the corresponding auth controller methods.
 *
 * WORKFLOW ROLE:
 *   Phase 1 Auth API Specification — Exposes REST endpoints for Citizen signup,
 *   role-based credential login, Citizen Google OAuth, forgot/reset password, and profile.
 *
 * ENDPOINTS:
 *   - POST /api/auth/signup          (Public)
 *   - POST /api/auth/login           (Public)
 *   - POST /api/auth/google          (Public - Citizen only)
 *   - POST /api/auth/forgot-password (Public)
 *   - POST /api/auth/reset-password  (Public)
 *   - GET  /api/auth/me              (Protected - requires valid JWT)
 * ============================================================================
 */

const express = require("express");
const router = express.Router();
const authController = require("../controllers/auth.controller");
const { protect } = require("../middlewares/auth.middleware");

// ── Public Routes ─────────────────────────────────────────────────────────────

// Citizen self-registration
router.post("/signup", authController.signup);

// Multi-role credential login (Citizen, Registrar, Government HQ)
router.post("/login", authController.login);

// Citizen-only Google OAuth verification
router.post("/google", authController.googleCitizenLogin);

// Request password reset token / link
router.post("/forgot-password", authController.forgotPassword);

// Verify token and set new password
router.post("/reset-password", authController.resetPassword);

// ── Protected Routes ──────────────────────────────────────────────────────────

// Retrieve currently authenticated user profile
router.get("/me", protect, authController.getMe);

module.exports = router;
