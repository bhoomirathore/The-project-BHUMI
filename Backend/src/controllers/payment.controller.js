/**
 * ============================================================================
 * MODULE: payment.controller.js
 * DIRECTORY: Backend/src/controllers/payment.controller.js
 *
 * DESCRIPTION:
 *   HTTP Controller for Government Royalty and Stamp Duty payments.
 *   Exposes endpoints to:
 *   1. Calculate fees and create gateway orders for appointments in PAYMENT_PENDING.
 *   2. Verify payment transactions, calculate SHA-256 paymentHash, and move to PAID.
 *   3. Retrieve receipts and payment audit records.
 *
 * WORKFLOW ROLE:
 *   Phase 5 Payment Gateway Layer (per Excalidraw Workflow Diagram):
 *   Corresponds to "payment gateway: buyer pay royalty to gov", enabling the
 *   transition from PAYMENT_PENDING to PAID before final blockchain anchoring.
 *
 * ENDPOINTS:
 *   - POST /api/payments/create-order     (Initiates royalty payment order)
 *   - POST /api/payments/verify           (Confirms payment & moves status to PAID)
 *   - GET  /api/payments/:appointmentId   (Retrieves payment receipt & paymentHash)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect')
 *   - Accessible to CITIZEN, REGISTRAR, and GOVERNMENT_HQ
 * ============================================================================
 */

const prisma = require("../config/db");
const { createPaymentOrder, verifyPaymentReceipt } = require("../services/payment.service");

/**
 * Creates an official royalty payment order for an appointment.
 * Route: POST /api/payments/create-order
 */
async function createOrder(req, res, next) {
  try {
    const payerId = req.user.id;
    const { appointmentId, customAmount } = req.body;

    if (!appointmentId) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: 'appointmentId' is required.",
      });
    }

    const order = await createPaymentOrder({
      appointmentId,
      payerId,
      customAmount: customAmount ? parseFloat(customAmount) : null,
    });

    res.status(201).json({
      status: "success",
      message: "Government royalty payment order created successfully.",
      data: order,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Confirms payment completion, records SHA-256 paymentHash, and moves appointment to PAID.
 * Route: POST /api/payments/verify
 */
async function verifyPayment(req, res, next) {
  try {
    const { appointmentId, gatewayOrderId, gatewayPaymentId, signature } = req.body;

    if (!appointmentId || !gatewayOrderId) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: 'appointmentId' and 'gatewayOrderId' are required.",
      });
    }

    const result = await verifyPaymentReceipt({
      appointmentId,
      gatewayOrderId,
      gatewayPaymentId,
      signature,
    });

    res.status(200).json({
      status: "success",
      message: "Government royalty and stamp duty payment verified. Appointment is now PAID.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieves payment receipt, status, and paymentHash for an appointment.
 * Route: GET /api/payments/:appointmentId
 */
async function getReceipt(req, res, next) {
  try {
    const { appointmentId } = req.params;

    const payment = await prisma.payment.findUnique({
      where: { appointmentId },
      include: {
        appointment: {
          select: {
            id: true,
            status: true,
            office: true,
            date: true,
            slot: true,
            property: true,
          },
        },
        payer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    if (!payment) {
      return res.status(404).json({
        status: "error",
        message: `Payment record for appointment '${appointmentId}' not found.`,
      });
    }

    res.status(200).json({
      status: "success",
      data: {
        payment,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createOrder,
  verifyPayment,
  getReceipt,
};
