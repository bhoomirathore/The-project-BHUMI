/**
 * ============================================================================
 * MODULE: email.util.js
 * DIRECTORY: Backend/src/utils/email.util.js
 *
 * DESCRIPTION:
 *   Email dispatch utility supporting password reset requests, verification OTPs,
 *   and critical government audit notifications. Features automatic graceful
 *   fallback to console logging during development when SMTP is not configured.
 *
 * WORKFLOW ROLE:
 *   Phase 1 Auth Flow — Dispatches password reset tokens/links to users who request
 *   account recovery via POST /api/auth/forgot-password.
 *
 * INPUTS:
 *   - sendPasswordResetEmail(toEmail, resetToken, userName): Target address, plain token, user name
 *
 * OUTPUTS:
 *   - Promise resolving to delivery status object { success: boolean, messageId?: string, fallback: boolean }
 *
 * CONFIGURATION:
 *   - SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS in .env
 *   - When SMTP variables are absent, logs a high-visibility terminal banner with the token.
 * ============================================================================
 */

const nodemailer = require("nodemailer");

/**
 * Creates a Nodemailer transporter if SMTP variables are configured in environment.
 * Returns null if unconfigured (triggering terminal fallback).
 */
function createTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;

  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    return nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: Number(SMTP_PORT) === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });
  }

  return null;
}

/**
 * Sends a password reset token/link to the user.
 * @param {string} toEmail - Recipient email address
 * @param {string} resetToken - Generated reset token or OTP
 * @param {string} [userName] - Recipient's display name
 * @returns {Promise<{success: boolean, fallback: boolean, messageId?: string}>}
 */
async function sendPasswordResetEmail(toEmail, resetToken, userName = "User") {
  const transporter = createTransporter();
  const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
  const resetLink = `${clientUrl}/auth/reset-password?token=${resetToken}&email=${encodeURIComponent(toEmail)}`;

  if (!transporter) {
    // Development fallback: display clear token banner in server terminal
    console.log("\n=======================================================");
    console.log("       B.H.U.M.I. PASSWORD RESET NOTIFICATION         ");
    console.log("=======================================================");
    console.log(`Recipient:   ${userName} <${toEmail}>`);
    console.log(`Reset Token: ${resetToken}`);
    console.log(`Reset Link:  ${resetLink}`);
    console.log("Validity:    15 minutes from generation");
    console.log("Note:        SMTP unconfigured; token logged for dev/testing");
    console.log("=======================================================\n");

    return { success: true, fallback: true };
  }

  const mailOptions = {
    from: process.env.SMTP_FROM || '"B.H.U.M.I. Government Registry" <noreply@bhumi.gov.in>',
    to: toEmail,
    subject: "B.H.U.M.I. — Password Reset Request",
    text: `Hello ${userName},\n\nYou requested a password reset for your B.H.U.M.I. account.\n\nYour Reset Token is: ${resetToken}\n\nAlternatively, visit: ${resetLink}\n\nThis token will expire in 15 minutes.\n\nIf you did not request this, please ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: auto; padding: 24px; border: 1px solid #E6E0D8; border-radius: 8px;">
        <h2 style="color: #221814; margin-top: 0;">B.H.U.M.I. Account Recovery</h2>
        <p>Hello <strong>${userName}</strong>,</p>
        <p>A password reset was requested for your account on the Blockchain-Hosted Unified Mutation Infrastructure portal.</p>
        <div style="background: #F4F1EA; padding: 16px; border-radius: 6px; text-align: center; margin: 20px 0;">
          <p style="margin: 0; font-size: 13px; color: #555;">Your Reset Token</p>
          <p style="margin: 6px 0 0; font-size: 24px; font-weight: bold; letter-spacing: 4px; color: #111;">${resetToken}</p>
        </div>
        <p style="text-align: center;">
          <a href="${resetLink}" style="display: inline-block; background: #221814; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-size: 14px;">Reset Password Directly</a>
        </p>
        <p style="color: #777; font-size: 12px; margin-top: 24px;">This code expires in 15 minutes. If you did not make this request, no action is needed.</p>
      </div>
    `,
  };

  const info = await transporter.sendMail(mailOptions);
  return { success: true, fallback: false, messageId: info.messageId };
}

module.exports = {
  sendPasswordResetEmail,
};
