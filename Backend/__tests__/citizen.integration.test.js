/**
 * ============================================================================
 * INTEGRATION TEST: citizen.integration.test.js
 * Suite: Phase 3 — Citizen Portal API (Real PostgreSQL Database)
 *
 * Connects to the real Neon PostgreSQL database via Prisma and .env.
 * Creates temporary test records in beforeAll and cleans them up in afterAll.
 * ============================================================================
 */

require("dotenv/config");
const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/config/db");
const { signToken } = require("../src/utils/jwt.util");

const RUN_ID = Date.now();
const CITIZEN_EMAIL = `test-citizen-${RUN_ID}@bhumi.test`;
const OTHER_EMAIL = `test-other-${RUN_ID}@bhumi.test`;
const PROPERTY_ID = `BHUMI-TEST-${RUN_ID}`;

let citizenUser;
let otherUser;
let citizenToken;
let otherToken;
let createdAppointmentId;

beforeAll(async () => {
  // 1. Create test citizen user in real DB
  citizenUser = await prisma.user.create({
    data: {
      name: "Integration Test Citizen",
      email: CITIZEN_EMAIL,
      phone: `9${String(RUN_ID).slice(-9)}`,
      role: "CITIZEN",
      isActive: true,
    },
  });

  // 2. Create another citizen user for access-control tests
  otherUser = await prisma.user.create({
    data: {
      name: "Integration Test Other",
      email: OTHER_EMAIL,
      phone: `8${String(RUN_ID).slice(-9)}`,
      role: "CITIZEN",
      isActive: true,
    },
  });

  // 3. Create a test property owned by citizenUser
  await prisma.property.create({
    data: {
      propertyId: PROPERTY_ID,
      khasraNumber: `KH-${RUN_ID}`,
      district: "Jaipur",
      tehsil: "Sanganer",
      village: "TestVillage",
      areaSqFt: 2400,
      totalAreaBigha: 5,
      landType: "RESIDENTIAL",
      status: "ACTIVE",
      currentOwnerId: citizenUser.id,
    },
  });

  citizenToken = signToken({ id: citizenUser.id, role: "CITIZEN", email: citizenUser.email });
  otherToken = signToken({ id: otherUser.id, role: "CITIZEN", email: otherUser.email });
}, 30000);

afterAll(async () => {
  // Clean up all test records in reverse dependency order
  if (createdAppointmentId) {
    await prisma.appointment.deleteMany({ where: { id: createdAppointmentId } });
  }
  await prisma.appointment.deleteMany({ where: { propertyId: PROPERTY_ID } });
  await prisma.property.deleteMany({ where: { propertyId: PROPERTY_ID } });
  if (citizenUser) {
    await prisma.user.deleteMany({ where: { id: citizenUser.id } });
  }
  if (otherUser) {
    await prisma.user.deleteMany({ where: { id: otherUser.id } });
  }
  await prisma.$disconnect();
}, 30000);

describe("Citizen API — Real PostgreSQL Integration Tests", () => {
  it("GET /api/citizen/properties — returns real property from DB", async () => {
    const res = await request(app)
      .get("/api/citizen/properties")
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.count).toBeGreaterThanOrEqual(1);
    const found = res.body.data.properties.find((p) => p.propertyId === PROPERTY_ID);
    expect(found).toBeDefined();
    expect(found.currentOwnerId).toBe(citizenUser.id);
  });

  it("POST /api/citizen/appointments — saves appointment to real DB", async () => {
    const res = await request(app)
      .post("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`)
      .send({
        propertyId: PROPERTY_ID,
        office: "Sub-Registrar Office, Jaipur",
        date: "2027-02-10",
        slot: "11:00 AM",
        buyerName: "Priya Gupta",
        buyerPhone: "8888888888",
        buyerAadhaarLast4: "5678",
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("success");
    expect(res.body.data.appointment.propertyId).toBe(PROPERTY_ID);
    expect(res.body.data.appointment.status).toBe("PENDING");

    createdAppointmentId = res.body.data.appointment.id;
  });

  it("GET /api/citizen/appointments — fetches saved appointment from real DB", async () => {
    const res = await request(app)
      .get("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    const found = res.body.data.appointments.find((a) => a.id === createdAppointmentId);
    expect(found).toBeDefined();
    expect(found.office).toBe("Sub-Registrar Office, Jaipur");
  });

  it("GET /api/citizen/appointments/:id — returns appointment details for owner", async () => {
    const res = await request(app)
      .get(`/api/citizen/appointments/${createdAppointmentId}`)
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.appointment.id).toBe(createdAppointmentId);
  });

  it("GET /api/citizen/appointments/:id — blocks unrelated citizen (403)", async () => {
    const res = await request(app)
      .get(`/api/citizen/appointments/${createdAppointmentId}`)
      .set("Authorization", `Bearer ${otherToken}`);

    expect(res.status).toBe(403);
  });

  it("POST /api/citizen/appointments/:id/documents — returns 400 when no file attached", async () => {
    const res = await request(app)
      .post(`/api/citizen/appointments/${createdAppointmentId}/documents`)
      .set("Authorization", `Bearer ${citizenToken}`)
      .send({ documentType: "AADHAAR" });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/No file uploaded/i);
  });

  it("POST /api/citizen/appointments/:id/documents — returns 403 for unrelated citizen", async () => {
    const res = await request(app)
      .post(`/api/citizen/appointments/${createdAppointmentId}/documents`)
      .set("Authorization", `Bearer ${otherToken}`)
      .field("documentType", "AADHAAR")
      .attach("file", Buffer.from("fake-pdf"), {
        filename: "test.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(403);
  });
});
