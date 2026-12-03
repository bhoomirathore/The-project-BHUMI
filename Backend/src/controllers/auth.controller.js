/**
 * ============================================================================
 * MODULE: auth.controller.js
 * DIRECTORY: Backend/src/controllers/auth.controller.js
 *
 * DESCRIPTION:
 *   Controller handling all identity and authentication operations for B.H.U.M.I.
 *   Provides registration, credential login, Google OAuth strictly for Citizens,
 *   time-limited password reset flows, and current profile retrieval.
 *
 * WORKFLOW ROLE:
 *   Phase 1 Auth Gateway — Entry point for all incoming authentication requests
 *   originating from the Citizen, Registrar, and Government HQ portals.
 *
 * ENDPOINTS MANAGED:
 *   - POST /api/auth/signup          (Citizen registration)
 *   - POST /api/auth/login           (Role-based password authentication)
 *   - POST /api/auth/google          (Citizen-only Google OAuth ID token verification)
 *   - POST /api/auth/forgot-password (Issues 15-minute hashed recovery token)
 *   - POST /api/auth/reset-password  (Verifies token and sets new password)
 *   - GET  /api/auth/me              (Returns authenticated profile via protect middleware)
 *
 * SECURITY & CONSTRAINTS:
 *   - Passwords hashed with BCrypt (12 salt rounds).
 *   - Google login is strictly restricted to CITIZEN accounts (Rule 5.1).
 *   - Password reset tokens are hashed with SHA-256 before storage in database.
 * ============================================================================
 */

const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { OAuth2Client } = require("google-auth-library");
const prisma = require("../config/db");
const { signToken } = require("../utils/jwt.util");
const { sendPasswordResetEmail } = require("../utils/email.util");

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

/**
 * Sanitizes a user database object by removing sensitive credentials and hashes.
 */
function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, resetPasswordToken, resetPasswordExpiry, ...sanitized } = user;
  return sanitized;
}

/**
 * Handles Citizen self-registration.
 * Route: POST /api/auth/signup
 */
async function signup(req, res, next) {
  try {
    const { name, email, password, phone, address } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: 'name', 'email', and 'password' are required fields.",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: Password must be at least 6 characters long.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check if email already in use
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        status: "error",
        message: "An account with this email address already exists.",
      });
    }

    // Check phone uniqueness if provided
    if (phone) {
      const existingPhone = await prisma.user.findFirst({
        where: { phone: phone.trim() },
      });
      if (existingPhone) {
        return res.status(409).json({
          status: "error",
          message: "An account with this phone number already exists.",
        });
      }
    }

    // Hash password with 12 salt rounds
    const passwordHash = await bcrypt.hash(password, 12);

    // Create CITIZEN user record
    const newUser = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        phone: phone ? phone.trim() : null,
        address: address ? address.trim() : null,
        role: "CITIZEN",
        isActive: true,
      },
    });

    // Generate JWT
    const token = signToken({
      id: newUser.id,
      email: newUser.email,
      role: newUser.role,
    });

    res.status(201).json({
      status: "success",
      message: "Citizen registered successfully.",
      data: {
        user: sanitizeUser(newUser),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handles standard email/password login for all roles (CITIZEN, REGISTRAR, GOVERNMENT_HQ).
 * Route: POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: Both 'email' and 'password' are required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Fetch user with credentials
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password.",
      });
    }

    // Check if account has a local password (users who signed up via Google only)
    if (!user.passwordHash) {
      return res.status(401).json({
        status: "error",
        message: "This account was registered using Google Sign-In. Please sign in with Google or reset your password.",
      });
    }

    // Check account status
    if (!user.isActive) {
      return res.status(403).json({
        status: "error",
        message: "Forbidden: Account has been deactivated. Please contact administration.",
      });
    }

    // Verify password hash
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password.",
      });
    }

    // Generate JWT
    const token = signToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    res.status(200).json({
      status: "success",
      message: "Authentication successful.",
      data: {
        user: sanitizeUser(user),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handles Google OAuth Sign-In. Strictly restricted to CITIZEN accounts (Rule 5.1).
 * Rejects requests if the account belongs to REGISTRAR or GOVERNMENT_HQ.
 * Route: POST /api/auth/google
 */
async function googleCitizenLogin(req, res, next) {
  try {
    const { credential, idToken } = req.body;
    const rawToken = credential || idToken;

    if (!rawToken) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: Google 'credential' or 'idToken' is required.",
      });
    }

    let googlePayload;

    // Verify token with Google's public keys
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: rawToken,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      googlePayload = ticket.getPayload();
    } catch (verifyErr) {
      // In development/test mode without valid Google Client ID, allow simulated payloads if explicit dev flag
      if (process.env.NODE_ENV !== "production" && req.body.simulatedPayload) {
        googlePayload = req.body.simulatedPayload;
      } else {
        return res.status(401).json({
          status: "error",
          message: `Google Token Verification Failed: ${verifyErr.message}`,
        });
      }
    }

    const { sub: googleId, email, name } = googlePayload;

    if (!email) {
      return res.status(400).json({
        status: "error",
        message: "Google profile does not contain an email address.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check existing user in database
    let user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (user) {
      // ENFORCE RULE 5.1: Google OAuth is strictly restricted to CITIZEN accounts
      if (user.role !== "CITIZEN") {
        return res.status(403).json({
          status: "error",
          message: `Forbidden: Google Sign-In is strictly restricted to Citizen accounts. Official accounts with role '${user.role}' must use institutional password authentication.`,
        });
      }

      if (!user.isActive) {
        return res.status(403).json({
          status: "error",
          message: "Forbidden: Account has been deactivated. Please contact administration.",
        });
      }

      // Link googleId if not linked yet
      if (!user.googleId && googleId) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { googleId },
        });
      }
    } else {
      // Auto-provision new CITIZEN account via Google
      user = await prisma.user.create({
        data: {
          name: name || "Citizen",
          email: normalizedEmail,
          googleId,
          role: "CITIZEN",
          isActive: true,
        },
      });
    }

    const token = signToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    res.status(200).json({
      status: "success",
      message: "Google authentication successful.",
      data: {
        user: sanitizeUser(user),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Initiates the Forgot Password workflow by creating a time-limited hashed token.
 * Route: POST /api/auth/forgot-password
 */
async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: 'email' is required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // To prevent email enumeration, return 200 even if user not found
    if (!user) {
      return res.status(200).json({
        status: "success",
        message: "If an account with that email exists, password reset instructions have been sent.",
      });
    }

    // Generate random 32-byte hex token (64 characters)
    const rawResetToken = crypto.randomBytes(32).toString("hex");

    // Hash token using SHA-256 for secure database storage
    const hashedToken = crypto.createHash("sha256").update(rawResetToken).digest("hex");

    // 15-minute validity window
    const resetPasswordExpiry = new Date(Date.now() + 15 * 60 * 1000);

    // Save hashed token and expiry in PostgreSQL
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: hashedToken,
        resetPasswordExpiry,
      },
    });

    // Dispatch email (or fallback to terminal log)
    await sendPasswordResetEmail(user.email, rawResetToken, user.name);

    res.status(200).json({
      status: "success",
      message: "If an account with that email exists, password reset instructions have been sent.",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Completes the Password Reset workflow using the raw token.
 * Route: POST /api/auth/reset-password
 */
async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: Both 'token' and 'newPassword' are required.",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: Password must be at least 6 characters long.",
      });
    }

    // Compute SHA-256 hash of incoming raw token to compare against database
    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    // Find user with matching active token
    const user = await prisma.user.findFirst({
      where: {
        resetPasswordToken: hashedToken,
        resetPasswordExpiry: {
          gt: new Date(), // token must not be expired
        },
      },
    });

    if (!user) {
      return res.status(400).json({
        status: "error",
        message: "Invalid or expired password reset token.",
      });
    }

    // Hash new password with 12 salt rounds
    const passwordHash = await bcrypt.hash(newPassword, 12);

    // Update password and clear reset fields
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetPasswordToken: null,
        resetPasswordExpiry: null,
      },
    });

    res.status(200).json({
      status: "success",
      message: "Password has been successfully reset. Please log in with your new password.",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Returns the currently authenticated user's profile.
 * Route: GET /api/auth/me
 */
async function getMe(req, res, next) {
  try {
    // req.user is already hydrated and sanitized by the protect middleware
    res.status(200).json({
      status: "success",
      data: {
        user: req.user,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  signup,
  login,
  googleCitizenLogin,
  forgotPassword,
  resetPassword,
  getMe,
};
