/**
 * ============================================================================
 * INTEGRATION TEST: registrar.integration.test.js
 * Suite: Phase 4 — Registrar Dashboard API (Real PostgreSQL Database)
 *
 * Tests all 6 registrar endpoints:
 *   GET   /api/registrar/appointments
 *   GET   /api/registrar/appointments/:id/documents
 *   PATCH /api/registrar/appointments/:id/verify-identity
 *   POST  /api/registrar/appointments/:id/initiate-transfer
 *   POST  /api/registrar/appointments/:id/generate-khasra
 *   PATCH /api/registrar/appointments/:id/reject
 *
 * Connects to the real Neon PostgreSQL database via Prisma and .env.
 * Cleans up all temporary test records in afterAll.
 * ============================================================================
 */

require("dotenv/config");
const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/config/db");
const { signToken } = require("../src/utils/jwt.util");

const RUN_ID = Date.now();
const PROPERTY_ID = `BHUMI-REG-TEST-${RUN_ID}`;

let registrarUser;
let citizenUser;
let registrarToken;
let citizenToken;
let appointmentId;
let rejectAppointmentId;

beforeAll(async () => {
  registrarUser = await prisma.user.create({
    data: {
      name: "Integration Test Registrar",
      email: `test-registrar-${RUN_ID}@bhumi.test`,
      phone: `7${String(RUN_ID).slice(-9)}`,
      role: "REGISTRAR",
      isActive: true,
    },
  });

  citizenUser = await prisma.user.create({
    data: {
      name: "Integration Test Citizen",
      email: `test-reg-citizen-${RUN_ID}@bhumi.test`,
      phone: `6${String(RUN_ID).slice(-9)}`,
      role: "CITIZEN",
      isActive: true,
    },
  });

  await prisma.property.create({
    data: {
      propertyId: PROPERTY_ID,
      khasraNumber: `KH-REG-${RUN_ID}`,
      district: "Jaipur",
      tehsil: "Sanganer",
      village: "RegTestVillage",
      areaSqFt: 2400,
      totalAreaBigha: 5,
      landType: "RESIDENTIAL",
      status: "ACTIVE",
      currentOwnerId: citizenUser.id,
    },
  });

  const appt = await prisma.appointment.create({
    data: {
      userId: citizenUser.id,
      propertyId: PROPERTY_ID,
      office: "Sub-Registrar Office, Jaipur",
      date: new Date("2027-03-10"),
      slot: "10:00 AM",
      purpose: "TRANSFER",
      status: "PENDING",
      sellerName: citizenUser.name,
      buyerName: "Test Buyer",
      transferArea: 5,
      transferAreaUnit: "BIGHA",
      isPartialTransfer: false,
    },
  });
  appointmentId = appt.id;

  const rejectAppt = await prisma.appointment.create({
    data: {
      userId: citizenUser.id,
      propertyId: PROPERTY_ID,
      office: "Sub-Registrar Office, Jaipur",
      date: new Date("2027-03-11"),
      slot: "12:00 PM",
      purpose: "TRANSFER",
      status: "PENDING",
      sellerName: citizenUser.name,
      buyerName: "Test Buyer 2",
    },
  });
  rejectAppointmentId = rejectAppt.id;

  registrarToken = signToken({ id: registrarUser.id, role: "REGISTRAR", email: registrarUser.email });
  citizenToken = signToken({ id: citizenUser.id, role: "CITIZEN", email: citizenUser.email });
}, 30000);

afterAll(async () => {
  await prisma.verificationLog.deleteMany({
    where: { appointmentId: { in: [appointmentId, rejectAppointmentId].filter(Boolean) } },
  });
  await prisma.appointment.deleteMany({ where: { propertyId: PROPERTY_ID } });
  await prisma.property.deleteMany({ where: { propertyId: PROPERTY_ID } });
  if (registrarUser) await prisma.user.deleteMany({ where: { id: registrarUser.id } });
  if (citizenUser) await prisma.user.deleteMany({ where: { id: citizenUser.id } });
  await prisma.$disconnect();
}, 30000);

describe("Registrar Dashboard API — Real PostgreSQL Integration Tests", () => {
  it("401 — rejects unauthenticated request", async () => {
    const res = await request(app).get("/api/registrar/appointments");
    expect(res.status).toBe(401);
  });

  it("403 — blocks CITIZEN role from registrar routes", async () => {
    const res = await request(app)
      .get("/api/registrar/appointments")
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(res.status).toBe(403);
  });

  it("GET /api/registrar/appointments — lists incoming queue", async () => {
    const res = await request(app)
      .get("/api/registrar/appointments?status=PENDING")
      .set("Authorization", `Bearer ${registrarToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    const found = res.body.data.appointments.find((a) => a.id === appointmentId);
    expect(found).toBeDefined();
  });

  it("GET /api/registrar/appointments/:id/documents — 404 for nonexistent appointment", async () => {
    const res = await request(app)
      .get("/api/registrar/appointments/nonexistent-id/documents")
      .set("Authorization", `Bearer ${registrarToken}`);
    expect(res.status).toBe(404);
  });

  it("GET /api/registrar/appointments/:id/documents — 200 returns documents list", async () => {
    const res = await request(app)
      .get(`/api/registrar/appointments/${appointmentId}/documents`)
      .set("Authorization", `Bearer ${registrarToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(Array.isArray(res.body.data.documents)).toBe(true);
  });

  it("PATCH /api/registrar/appointments/:id/verify-identity — verifies identity & updates status", async () => {
    const res = await request(app)
      .patch(`/api/registrar/appointments/${appointmentId}/verify-identity`)
      .set("Authorization", `Bearer ${registrarToken}`)
      .send({
        offlinePresenceVerified: true,
        ekycVerified: true,
        docsVerified: true,
        remarks: "All parties present and verified",
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.appointment.status).toBe("DOCS_VERIFIED");
    expect(res.body.data.verificationLog.ekycVerified).toBe(true);
  });

  it("POST /api/registrar/appointments/:id/initiate-transfer — records signatures", async () => {
    const res = await request(app)
      .post(`/api/registrar/appointments/${appointmentId}/initiate-transfer`)
      .set("Authorization", `Bearer ${registrarToken}`)
      .send({
        sellerSignatureHash: "sig_seller_abc123",
        buyerSignatureHash: "sig_buyer_def456",
        witnessSignatureHash: "sig_witness_ghi789",
        mapAndChaturSeemaVerified: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.appointment.status).toBe("TRANSFER_INITIATED");
  });

  it("POST /api/registrar/appointments/:id/generate-khasra — approves to PAYMENT_PENDING", async () => {
    const res = await request(app)
      .post(`/api/registrar/appointments/${appointmentId}/generate-khasra`)
      .set("Authorization", `Bearer ${registrarToken}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.appointment.status).toBe("PAYMENT_PENDING");
  });

  it("PATCH /api/registrar/appointments/:id/reject — 400 when remarks missing", async () => {
    const res = await request(app)
      .patch(`/api/registrar/appointments/${rejectAppointmentId}/reject`)
      .set("Authorization", `Bearer ${registrarToken}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it("PATCH /api/registrar/appointments/:id/reject — 200 rejects with remarks", async () => {
    const res = await request(app)
      .patch(`/api/registrar/appointments/${rejectAppointmentId}/reject`)
      .set("Authorization", `Bearer ${registrarToken}`)
      .send({ remarks: "Incomplete Khasra document" });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.appointment.status).toBe("REJECTED");
  });
});
