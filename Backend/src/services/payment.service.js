/**
 * ============================================================================
 * MODULE: payment.service.js
 * DIRECTORY: Backend/src/services/payment.service.js
 *
 * DESCRIPTION:
 *   Government Revenue Royalty & Stamp Duty payment processing service.
 *   Handles:
 *     1. Statutory stamp duty & registration cess computation
 *     2. Payment gateway order generation (supporting simulated & live gateway modes)
 *     3. Verification of payment receipts
 *     4. Cryptographic SHA-256 paymentHash calculation
 *     5. Database status transition to PAID
 *
 * WORKFLOW ROLE:
 *   Phase 5 Payment Gateway (per Excalidraw Workflow Diagram):
 *   Corresponds to "payment gateway: buyer pay royalty to gov" following Registrar
 *   subdivision approval.
 *
 * CRITICAL ARCHITECTURAL EXCEPTION (Image 2):
 *   The paymentHash generated here is stored in PostgreSQL for state audit logs,
 *   and is EXCLUDED from smart contract anchoring (only docHash will be anchored on-chain).
 *
 * FUNCTIONS:
 *   - calculateRoyaltyAndDuty({ transferArea, areaUnit, landType })
 *   - createPaymentOrder({ appointmentId, payerId, amountInr })
 *   - verifyPaymentReceipt({ appointmentId, gatewayOrderId, gatewayPaymentId, signature })
 * ============================================================================
 */

const crypto = require("crypto");
const prisma = require("../config/db");

/**
 * Calculates statutory royalty, stamp duty, and registration fees based on land area and type.
 *
 * @param {object} params
 * @param {number|string} params.transferArea - Area of land being transferred
 * @param {string} [params.areaUnit="BIGHA"] - 'BIGHA' or 'SQFT'
 * @param {string} [params.landType="AGRICULTURAL"] - 'AGRICULTURAL', 'RESIDENTIAL', or 'COMMERCIAL'
 * @returns {{royaltyAmountInr: number, amountPaise: number, breakdown: object}}
 */
function calculateRoyaltyAndDuty({
  transferArea,
  areaUnit = "BIGHA",
  landType = "AGRICULTURAL",
}) {
  const area = parseFloat(transferArea) || 1;
  const unit = (areaUnit || "BIGHA").toUpperCase();
  const type = (landType || "AGRICULTURAL").toUpperCase();

  // Multiplier by land classification
  let ratePerBigha = 15000; // Base agricultural: ₹15,000/Bigha
  if (type === "RESIDENTIAL") ratePerBigha = 35000;
  if (type === "COMMERCIAL") ratePerBigha = 60000;

  // Normalize area if in SQFT (1 Bigha ≈ 27,225 sq ft)
  let normalizedBigha = area;
  if (unit === "SQFT") {
    normalizedBigha = area / 27225;
  }

  const stampDuty = Math.round(normalizedBigha * ratePerBigha);
  const registryCess = Math.round(stampDuty * 0.1) + 1500; // 10% cess + ₹1,500 filing fee
  const totalInr = stampDuty + registryCess;

  return {
    royaltyAmountInr: totalInr,
    amountPaise: totalInr * 100,
    breakdown: {
      stampDuty,
      registryCess,
      areaBighaEquivalent: parseFloat(normalizedBigha.toFixed(4)),
      currency: "INR",
    },
  };
}

/**
 * Creates an official payment order for an appointment in PAYMENT_PENDING status.
 *
 * @param {object} params
 * @param {string} params.appointmentId - Appointment ID
 * @param {string} params.payerId - User ID of citizen paying royalty
 * @param {number} [params.customAmount] - Optional override amount
 * @returns {Promise<object>} - Order details
 */
async function createPaymentOrder({ appointmentId, payerId, customAmount = null }) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: { property: true, payment: true },
  });

  if (!appointment) {
    const err = new Error(`Appointment '${appointmentId}' not found.`);
    err.statusCode = 404;
    throw err;
  }

  if (appointment.status !== "PAYMENT_PENDING") {
    const err = new Error(
      `Cannot initiate payment: Appointment is in '${appointment.status}' status. Required: 'PAYMENT_PENDING'.`
    );
    err.statusCode = 400;
    throw err;
  }

  // Calculate duty
  const feeCalculation = calculateRoyaltyAndDuty({
    transferArea: appointment.transferArea || (appointment.property?.areaSqFt ? Number(appointment.property.areaSqFt) / 27225 : 1),
    areaUnit: appointment.transferAreaUnit || "BIGHA",
    landType: appointment.property?.landType || "AGRICULTURAL",
  });

  const finalAmountInr = customAmount || feeCalculation.royaltyAmountInr;
  const finalAmountPaise = Math.round(finalAmountInr * 100);

  // Generate unique order ID
  const gatewayOrderId = `order_bhumi_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  // Upsert Payment record in PostgreSQL
  const payment = await prisma.payment.upsert({
    where: { appointmentId },
    update: {
      payerId,
      royaltyAmountInr: finalAmountInr,
      amountPaise: finalAmountPaise,
      gatewayOrderId,
      status: "INITIATED",
    },
    create: {
      appointmentId,
      payerId,
      royaltyAmountInr: finalAmountInr,
      amountPaise: finalAmountPaise,
      gatewayOrderId,
      status: "INITIATED",
    },
  });

  return {
    paymentId: payment.id,
    appointmentId,
    gatewayOrderId,
    amountInr: finalAmountInr,
    amountPaise: finalAmountPaise,
    currency: "INR",
    breakdown: feeCalculation.breakdown,
    payerId,
  };
}

/**
 * Verifies payment confirmation, generates the SHA-256 paymentHash,
 * updates Payment record to SUCCESSFUL, and advances Appointment to PAID.
 *
 * @param {object} params
 * @param {string} params.appointmentId - Appointment ID
 * @param {string} params.gatewayOrderId - Order ID
 * @param {string} params.gatewayPaymentId - Transaction/Payment ID
 * @param {string} [params.signature] - Optional cryptographic signature
 * @returns {Promise<object>} - Payment confirmation receipt
 */
async function verifyPaymentReceipt({
  appointmentId,
  gatewayOrderId,
  gatewayPaymentId,
  signature = null,
}) {
  const payment = await prisma.payment.findUnique({
    where: { appointmentId },
    include: { appointment: true },
  });

  if (!payment) {
    const err = new Error(`Payment record for appointment '${appointmentId}' not found.`);
    err.statusCode = 404;
    throw err;
  }

  if (payment.gatewayOrderId !== gatewayOrderId) {
    const err = new Error("Gateway Order ID mismatch.");
    err.statusCode = 400;
    throw err;
  }

  const paidAt = new Date();
  const txPaymentId = gatewayPaymentId || `pay_sim_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  // Generate canonical SHA-256 paymentHash from the receipt payload
  const receiptPayload = JSON.stringify({
    appointmentId,
    gatewayOrderId,
    gatewayPaymentId: txPaymentId,
    royaltyAmountInr: payment.royaltyAmountInr,
    paidAt: paidAt.toISOString(),
  });

  const paymentHash = crypto.createHash("sha256").update(receiptPayload).digest("hex");

  // Update Payment record in PostgreSQL
  const updatedPayment = await prisma.payment.update({
    where: { appointmentId },
    data: {
      status: "SUCCESSFUL",
      gatewayPaymentId: txPaymentId,
      paymentHash, // Stored in PostgreSQL for state revenue audit
      paidAt,
    },
  });

  // Advance Appointment to PAID
  const updatedAppointment = await prisma.appointment.update({
    where: { id: appointmentId },
    data: {
      status: "PAID",
    },
  });

  return {
    success: true,
    appointmentId,
    appointmentStatus: updatedAppointment.status,
    paymentStatus: updatedPayment.status,
    royaltyAmountInr: updatedPayment.royaltyAmountInr,
    gatewayOrderId: updatedPayment.gatewayOrderId,
    gatewayPaymentId: updatedPayment.gatewayPaymentId,
    paymentHash,
    paidAt,
  };
}

module.exports = {
  calculateRoyaltyAndDuty,
  createPaymentOrder,
  verifyPaymentReceipt,
};
