/**
 * ============================================================================
 * INTEGRATION TEST: blockchain.integration.test.js
 * Suite: Phase 6 — Blockchain Anchoring & Public Verification (Real PostgreSQL)
 *
 * Tests:
 *   GET  /api/registry/preview/:appointmentId
 *   POST /api/registry/anchor/:appointmentId
 *   GET  /api/registry/anchor/:appointmentId/status
 *   GET  /api/verify/:khasraNumber
 * ============================================================================
 */

require("dotenv/config");
const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/config/db");
const { signToken } = require("../src/utils/jwt.util");

const RUN_ID = Date.now();
const PROPERTY_ID = `BHUMI-CHAIN-TEST-${RUN_ID}`;
const KHASRA = `KH-CHAIN-${RUN_ID}`;

let registrarUser;
let citizenUser;
let registrarToken;
let appointmentId;

beforeAll(async () => {
  registrarUser = await prisma.user.create({
    data: {
      name: "Chain Test Registrar",
      email: `test-chain-reg-${RUN_ID}@bhumi.test`,
      phone: `5${String(RUN_ID).slice(-9)}`,
      role: "REGISTRAR",
      isActive: true,
    },
  });

  citizenUser = await prisma.user.create({
    data: {
      name: "Chain Test Citizen",
      email: `test-chain-cit-${RUN_ID}@bhumi.test`,
      phone: `4${String(RUN_ID).slice(-9)}`,
      role: "CITIZEN",
      isActive: true,
    },
  });

  await prisma.property.create({
    data: {
      propertyId: PROPERTY_ID,
      khasraNumber: KHASRA,
      district: "Jaipur",
      tehsil: "Sanganer",
      village: "ChainVillage",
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
      date: new Date("2027-04-01"),
      slot: "10:00 AM",
      purpose: "TRANSFER",
      status: "PAID",
      sellerName: citizenUser.name,
      buyerName: "Chain Buyer",
      transferArea: 5,
      transferAreaUnit: "BIGHA",
      isPartialTransfer: false,
      registrarId: registrarUser.id,
    },
  });
  appointmentId = appt.id;

  await prisma.verificationLog.create({
    data: {
      appointmentId,
      registrarId: registrarUser.id,
      offlinePresenceVerified: true,
      ekycVerified: true,
      docsVerified: true,
      mapAndChaturSeemaVerified: true,
      sellerSignatureHash: "sig_seller",
      buyerSignatureHash: "sig_buyer",
    },
  });

  await prisma.payment.create({
    data: {
      appointmentId,
      userId: citizenUser.id,
      amountInr: 15000,
      stampDutyInr: 12000,
      registrationFeeInr: 3000,
      status: "SUCCESSFUL",
      paymentHash: `pay_hash_${RUN_ID}`,
    },
  });

  registrarToken = signToken({ id: registrarUser.id, role: "REGISTRAR", email: registrarUser.email });
}, 30000);

afterAll(async () => {
  await prisma.blockchainTransaction.deleteMany({ where: { appointmentId } });
  await prisma.payment.deleteMany({ where: { appointmentId } });
  await prisma.verificationLog.deleteMany({ where: { appointmentId } });
  await prisma.appointment.deleteMany({ where: { propertyId: PROPERTY_ID } });
  await prisma.property.deleteMany({ where: { propertyId: PROPERTY_ID } });
  if (registrarUser) await prisma.user.deleteMany({ where: { id: registrarUser.id } });
  if (citizenUser) await prisma.user.deleteMany({ where: { id: citizenUser.id } });
  await prisma.$disconnect();
}, 30000);

describe("Blockchain & Public Verify API — Real PostgreSQL Integration", () => {
  it("GET /api/registry/preview/:appointmentId — returns final preview", async () => {
    const res = await request(app)
      .get(`/api/registry/preview/${appointmentId}`)
      .set("Authorization", `Bearer ${registrarToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.preview.appointmentId).toBe(appointmentId);
  });

  it("POST /api/registry/anchor/:appointmentId — anchors mutation & marks COMPLETED", async () => {
    const res = await request(app)
      .post(`/api/registry/anchor/${appointmentId}`)
      .set("Authorization", `Bearer ${registrarToken}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.appointmentStatus).toBe("COMPLETED");
    expect(res.body.data.txHash).toMatch(/^0x[0-9a-fA-F]{64}$/);
  });

  it("GET /api/registry/anchor/:appointmentId/status — returns COMPLETED + txHash", async () => {
    const res = await request(app)
      .get(`/api/registry/anchor/${appointmentId}/status`)
      .set("Authorization", `Bearer ${registrarToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.appointmentStatus).toBe("COMPLETED");
    expect(res.body.data.blockchainRecord).toBeDefined();
  });

  it("GET /api/verify/:khasraNumber — public verification succeeds", async () => {
    const res = await request(app).get(`/api/verify/${encodeURIComponent(KHASRA)}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
  });
});
