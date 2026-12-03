/**
 * ============================================================================
 * MODULE: hq.controller.js
 * DIRECTORY: Backend/src/controllers/hq.controller.js
 *
 * DESCRIPTION:
 *   State Government Revenue Headquarters (HQ) Portal controller.
 *   Provides state-level administrative intelligence, official onboarding,
 *   and systemic audit oversight:
 *   1. State-wide high-level metrics (land parcels, completed mutations, revenue collected, on-chain anchors).
 *   2. District & Tehsil performance analytics.
 *   3. Sub-Registrar account provisioning (enforcing Rule 5.2: no self-signup for officials).
 *   4. System-wide audit log access for transparency and compliance.
 *
 * WORKFLOW ROLE:
 *   Phase 7 HQ State Dashboard (per Excalidraw Workflow Diagram):
 *   Corresponds to the "HQ State Dashboard" oversight block that monitors
 *   all Citizen and Registrar activity across the entire state.
 *
 * ENDPOINTS:
 *   - GET  /api/hq/analytics           (State-wide overview metrics)
 *   - GET  /api/hq/districts           (Regional performance breakdown)
 *   - POST /api/hq/registrars          (HQ provisions a new Sub-Registrar official)
 *   - GET  /api/hq/registrars          (List active Sub-Registrar officials)
 *   - GET  /api/hq/audit-logs          (Historical system audit logs)
 *
 * SECURITY:
 *   - Protected by auth.middleware.js ('protect')
 *   - Restricted strictly to role 'GOVERNMENT_HQ' (and 'HQ' alias) via role.middleware.js
 * ============================================================================
 */

const bcrypt = require("bcryptjs");
const prisma = require("../config/db");

/**
 * Sanitizes a user database object by removing sensitive credentials and hashes.
 */
function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, resetPasswordToken, resetPasswordExpiry, ...sanitized } = user;
  return sanitized;
}

/**
 * Returns state-wide macro metrics and revenue analytics for the HQ dashboard.
 * Route: GET /api/hq/analytics
 */
async function getAnalytics(req, res, next) {
  try {
    // 1. Total registered land parcels
    const totalProperties = await prisma.property.count({
      where: { status: "ACTIVE" },
    });

    // 2. Completed on-chain mutations
    const completedMutations = await prisma.appointment.count({
      where: { status: "COMPLETED" },
    });

    // 3. Active in-progress appointments
    const inProgressAppointments = await prisma.appointment.count({
      where: {
        status: {
          in: ["PENDING", "OFFLINE_VERIFIED", "DOCS_VERIFIED", "TRANSFER_INITIATED", "KHASRA_GENERATED", "PAYMENT_PENDING", "PAID"],
        },
      },
    });

    // 4. Total Government Royalty and Stamp Duty collected (INR)
    const royaltySumResult = await prisma.payment.aggregate({
      _sum: {
        royaltyAmountInr: true,
      },
      where: {
        status: "SUCCESSFUL",
      },
    });

    const totalRoyaltyInr = royaltySumResult._sum.royaltyAmountInr || 0;

    // 5. Total immutable Smart Contract anchors
    const totalOnChainRecords = await prisma.blockchainRecord.count();

    // 6. Appointment breakdown by status
    const allAppointments = await prisma.appointment.groupBy({
      by: ["status"],
      _count: {
        status: true,
      },
    });

    const statusBreakdown = {};
    allAppointments.forEach((item) => {
      statusBreakdown[item.status] = item._count.status;
    });

    res.status(200).json({
      status: "success",
      data: {
        state: "Madhya Pradesh",
        metrics: {
          totalRegisteredProperties: totalProperties,
          completedMutations,
          inProgressAppointments,
          totalRoyaltyCollectedInr: totalRoyaltyInr,
          totalOnChainAnchors: totalOnChainRecords,
        },
        statusBreakdown,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Returns regional land parcel distribution by district and tehsil.
 * Route: GET /api/hq/districts
 */
async function getDistrictsBreakdown(req, res, next) {
  try {
    const districtGroups = await prisma.property.groupBy({
      by: ["district"],
      _count: {
        propertyId: true,
      },
      where: {
        status: "ACTIVE",
      },
    });

    const formatted = districtGroups.map((d) => ({
      district: d.district,
      activePropertiesCount: d._count.propertyId,
    }));

    res.status(200).json({
      status: "success",
      count: formatted.length,
      data: {
        districts: formatted,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Onboards and provisions a new official Sub-Registrar account.
 * Enforces Rule 5.2: No self-signup for officials. Only HQ can create Registrars.
 * Route: POST /api/hq/registrars
 */
async function createRegistrar(req, res, next) {
  try {
    const { name, email, password, phone, office, address } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: 'name', 'email', and 'password' are required fields.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        status: "error",
        message: "Validation Error: Official Registrar password must be at least 8 characters.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check email uniqueness
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        status: "error",
        message: "An official account with this email address already exists.",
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

    // Create REGISTRAR account
    const newRegistrar = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        phone: phone ? phone.trim() : null,
        address: address ? address.trim() : (office ? `SRO Office: ${office.trim()}` : null),
        role: "REGISTRAR",
        isActive: true,
      },
    });

    // Record action in AuditLog
    await prisma.auditLog.create({
      data: {
        userId: req.user.id,
        action: "PROVISION_REGISTRAR",
        entityType: "User",
        entityId: newRegistrar.id,
      },
    });

    res.status(201).json({
      status: "success",
      message: `Sub-Registrar official account for '${newRegistrar.name}' provisioned successfully.`,
      data: {
        user: sanitizeUser(newRegistrar),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Lists all active Sub-Registrar accounts across the state.
 * Route: GET /api/hq/registrars
 */
async function listRegistrars(req, res, next) {
  try {
    const registrars = await prisma.user.findMany({
      where: {
        role: "REGISTRAR",
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json({
      status: "success",
      count: registrars.length,
      data: {
        registrars,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Returns historical system audit logs for administrative transparency.
 * Route: GET /api/hq/audit-logs
 */
async function getAuditLogs(req, res, next) {
  try {
    const logs = await prisma.auditLog.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    });

    res.status(200).json({
      status: "success",
      count: logs.length,
      data: {
        logs,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAnalytics,
  getDistrictsBreakdown,
  createRegistrar,
  listRegistrars,
  getAuditLogs,
};
