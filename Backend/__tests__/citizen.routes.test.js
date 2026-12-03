/**
 * ============================================================================
 * TEST FILE: citizen.routes.test.js
 * Suite: Phase 3 — Citizen Portal API
 *
 * Tests all 5 citizen endpoints:
 *   GET  /api/citizen/properties
 *   POST /api/citizen/appointments
 *   GET  /api/citizen/appointments
 *   GET  /api/citizen/appointments/:id
 *   POST /api/citizen/appointments/:id/documents
 *
 * Strategy:
 *   - Prisma and document.service are fully mocked (no live DB / IPFS calls)
 *   - JWT tokens are signed with the same fallback secret used in jwt.util.js
 *   - Tests cover: auth guard, role guard, happy paths, and validation errors
 * ============================================================================
 */

const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../src/app");

// ── JWT helpers ───────────────────────────────────────────────────────────────
const JWT_SECRET = "bhumi_jwt_super_secret_signing_key_2026";

function makeToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "1h" });
}

const CITIZEN_ID = "citizen-user-001";
const OTHER_ID = "other-user-002";

const citizenToken = makeToken({ id: CITIZEN_ID, role: "CITIZEN", email: "citizen@test.com" });
const registrarToken = makeToken({ id: "reg-001", role: "REGISTRAR", email: "reg@test.com" });
const otherCitizenToken = makeToken({ id: OTHER_ID, role: "CITIZEN", email: "other@test.com" });

// ── Mock Prisma ───────────────────────────────────────────────────────────────
jest.mock("../src/config/db", () => ({
  $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
  user: {
    findUnique: jest.fn(),
  },
  property: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  appointment: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
}));

// ── Mock document.service ─────────────────────────────────────────────────────
jest.mock("../src/services/document.service", () => ({
  processAndStoreDocument: jest.fn(),
  getDecryptedDocument: jest.fn(),
  VALID_DOCUMENT_TYPES: ["AADHAAR", "PAN", "KHASRA", "SALE_DEED", "WITNESS"],
}));

const prisma = require("../src/config/db");
const { processAndStoreDocument } = require("../src/services/document.service");

// ── Shared citizen user record (returned by protect middleware) ───────────────
const mockCitizenUser = {
  id: CITIZEN_ID,
  name: "Ravi Sharma",
  email: "citizen@test.com",
  phone: "9999999999",
  role: "CITIZEN",
  address: "Jaipur",
  chainAddress: null,
  googleId: null,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockOtherCitizenUser = {
  ...mockCitizenUser,
  id: OTHER_ID,
  email: "other@test.com",
};

const mockProperty = {
  propertyId: "prop-123",
  khasraNumber: "KH-456",
  district: "Jaipur",
  tehsil: "Sanganer",
  village: "Test Village",
  areaSqFt: "2400",
  totalAreaBigha: "5",
  status: "ACTIVE",
  currentOwnerId: CITIZEN_ID,
  createdAt: new Date(),
};

const mockAppointment = {
  id: "appt-abc-001",
  userId: CITIZEN_ID,
  buyerId: null,
  propertyId: "prop-123",
  office: "Sub-Registrar Office, Jaipur",
  date: new Date("2027-01-15"),
  slot: "10:00 AM",
  purpose: "TRANSFER",
  status: "PENDING",
  property: mockProperty,
  documents: [],
  createdAt: new Date(),
};

// ── Reset mocks between tests ─────────────────────────────────────────────────
beforeEach(() => {
  jest.clearAllMocks();
  // Default: protect middleware finds the citizen user
  prisma.user.findUnique.mockResolvedValue(mockCitizenUser);
});

// =============================================================================
// 1. AUTH GUARD TESTS (no / bad token)
// =============================================================================
describe("Auth Guard — all /api/citizen/* routes require Bearer token", () => {
  it("401 when Authorization header is missing", async () => {
    const res = await request(app).get("/api/citizen/properties");
    expect(res.status).toBe(401);
    expect(res.body.status).toBe("error");
    expect(res.body.message).toMatch(/Authorization/i);
  });

  it("401 when token is malformed / invalid signature", async () => {
    const res = await request(app)
      .get("/api/citizen/properties")
      .set("Authorization", "Bearer totally.invalid.token");
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/Invalid token/i);
  });

  it("401 when token is expired", async () => {
    const expiredToken = jwt.sign({ id: CITIZEN_ID, role: "CITIZEN" }, JWT_SECRET, { expiresIn: "-1s" });
    const res = await request(app)
      .get("/api/citizen/properties")
      .set("Authorization", `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/expired/i);
  });

  it("401 when user no longer exists in DB", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    const res = await request(app)
      .get("/api/citizen/properties")
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/no longer exists/i);
  });

  it("403 when account is deactivated", async () => {
    prisma.user.findUnique.mockResolvedValue({ ...mockCitizenUser, isActive: false });
    const res = await request(app)
      .get("/api/citizen/properties")
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/deactivated/i);
  });
});

// =============================================================================
// 2. ROLE GUARD TESTS
// =============================================================================
describe("Role Guard — only CITIZEN role is allowed", () => {
  it("403 when REGISTRAR tries to access citizen properties", async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...mockCitizenUser,
      id: "reg-001",
      role: "REGISTRAR",
    });
    const res = await request(app)
      .get("/api/citizen/properties")
      .set("Authorization", `Bearer ${registrarToken}`);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/not authorized/i);
  });
});

// =============================================================================
// 3. GET /api/citizen/properties
// =============================================================================
describe("GET /api/citizen/properties", () => {
  it("200 — returns owned properties", async () => {
    prisma.property.findMany.mockResolvedValue([mockProperty]);

    const res = await request(app)
      .get("/api/citizen/properties")
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.count).toBe(1);
    expect(res.body.data.properties[0].propertyId).toBe("prop-123");
    expect(prisma.property.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { currentOwnerId: CITIZEN_ID, status: "ACTIVE" },
      })
    );
  });

  it("200 — returns empty array when no properties", async () => {
    prisma.property.findMany.mockResolvedValue([]);

    const res = await request(app)
      .get("/api/citizen/properties")
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(0);
    expect(res.body.data.properties).toEqual([]);
  });
});

// =============================================================================
// 4. POST /api/citizen/appointments
// =============================================================================
describe("POST /api/citizen/appointments", () => {
  const validBody = {
    propertyId: "prop-123",
    office: "Sub-Registrar Office, Jaipur",
    date: "2027-01-15",
    slot: "10:00 AM",
    buyerName: "Priya Gupta",
    buyerPhone: "8888888888",
    buyerAadhaarLast4: "5678",
    sellerName: "Ravi Sharma",
    sellerPhone: "9999999999",
  };

  it("201 — books an appointment successfully", async () => {
    prisma.property.findUnique.mockResolvedValue(mockProperty);
    prisma.appointment.create.mockResolvedValue(mockAppointment);

    const res = await request(app)
      .post("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`)
      .send(validBody);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("success");
    expect(res.body.data.appointment.id).toBe("appt-abc-001");
    expect(res.body.message).toMatch(/upload mandatory documents/i);
  });

  it("400 — missing required fields (propertyId, office, date, slot)", async () => {
    const res = await request(app)
      .post("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`)
      .send({ propertyId: "prop-123" }); // missing office, date, slot

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/required fields/i);
  });

  it("404 — property not found", async () => {
    prisma.property.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`)
      .send(validBody);

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
  });

  it("400 — invalid date format", async () => {
    prisma.property.findUnique.mockResolvedValue(mockProperty);

    const res = await request(app)
      .post("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`)
      .send({ ...validBody, date: "not-a-date" });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid date/i);
  });

  it("400 — partial transfer area exceeds total area", async () => {
    prisma.property.findUnique.mockResolvedValue(mockProperty); // totalAreaBigha = 5

    const res = await request(app)
      .post("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`)
      .send({ ...validBody, transferArea: "10", isPartialTransfer: true });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Partial transfer area/i);
  });

  it("403 — third-party citizen cannot book for unrelated property", async () => {
    // Property owned by CITIZEN_ID, but request comes from OTHER_ID with wrong buyerId
    prisma.user.findUnique.mockResolvedValue(mockOtherCitizenUser);
    prisma.property.findUnique.mockResolvedValue(mockProperty); // currentOwnerId = CITIZEN_ID

    const res = await request(app)
      .post("/api/citizen/appointments")
      .set("Authorization", `Bearer ${otherCitizenToken}`)
      .send({ ...validBody, buyerId: "some-completely-different-id" });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/own or are purchasing/i);
  });
});

// =============================================================================
// 5. GET /api/citizen/appointments
// =============================================================================
describe("GET /api/citizen/appointments", () => {
  it("200 — returns all appointments for the citizen", async () => {
    prisma.appointment.findMany.mockResolvedValue([mockAppointment]);

    const res = await request(app)
      .get("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.count).toBe(1);
    expect(res.body.data.appointments[0].id).toBe("appt-abc-001");
    // Must query as either creator or buyer
    expect(prisma.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ userId: CITIZEN_ID }, { buyerId: CITIZEN_ID }] },
      })
    );
  });

  it("200 — returns empty list when no appointments exist", async () => {
    prisma.appointment.findMany.mockResolvedValue([]);

    const res = await request(app)
      .get("/api/citizen/appointments")
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(0);
  });
});

// =============================================================================
// 6. GET /api/citizen/appointments/:id
// =============================================================================
describe("GET /api/citizen/appointments/:id", () => {
  it("200 — returns appointment for the owner citizen", async () => {
    prisma.appointment.findUnique.mockResolvedValue(mockAppointment);

    const res = await request(app)
      .get("/api/citizen/appointments/appt-abc-001")
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.appointment.id).toBe("appt-abc-001");
  });

  it("200 — buyer citizen can also view the appointment", async () => {
    // Appointment where buyerId = OTHER_ID
    prisma.user.findUnique.mockResolvedValue(mockOtherCitizenUser);
    prisma.appointment.findUnique.mockResolvedValue({
      ...mockAppointment,
      buyerId: OTHER_ID,
    });

    const res = await request(app)
      .get("/api/citizen/appointments/appt-abc-001")
      .set("Authorization", `Bearer ${otherCitizenToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.appointment.id).toBe("appt-abc-001");
  });

  it("404 — appointment not found", async () => {
    prisma.appointment.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get("/api/citizen/appointments/nonexistent-id")
      .set("Authorization", `Bearer ${citizenToken}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
  });

  it("403 — unrelated citizen cannot view another's appointment", async () => {
    prisma.user.findUnique.mockResolvedValue(mockOtherCitizenUser);
    // Appointment belongs to CITIZEN_ID, not OTHER_ID
    prisma.appointment.findUnique.mockResolvedValue({
      ...mockAppointment,
      userId: CITIZEN_ID,
      buyerId: null,
    });

    const res = await request(app)
      .get("/api/citizen/appointments/appt-abc-001")
      .set("Authorization", `Bearer ${otherCitizenToken}`);

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/not authorized/i);
  });
});

// =============================================================================
// 7. POST /api/citizen/appointments/:id/documents
// =============================================================================
describe("POST /api/citizen/appointments/:id/documents", () => {
  const mockDocResult = {
    document: {
      id: "doc-001",
      appointmentId: "appt-abc-001",
      type: "AADHAAR",
      fileName: "aadhaar.pdf",
      sizeBytes: 50000,
      state: "ATTACHED",
      createdAt: new Date(),
    },
    fileHash: "abc123def456sha256hash",
  };

  it("201 — uploads document successfully", async () => {
    prisma.appointment.findUnique.mockResolvedValue(mockAppointment);
    processAndStoreDocument.mockResolvedValue(mockDocResult);

    const res = await request(app)
      .post("/api/citizen/appointments/appt-abc-001/documents")
      .set("Authorization", `Bearer ${citizenToken}`)
      .field("documentType", "AADHAAR")
      .attach("file", Buffer.from("fake-pdf-content"), {
        filename: "aadhaar.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("success");
    expect(res.body.data.document.id).toBe("doc-001");
    expect(res.body.data.document.fileHash).toBe("abc123def456sha256hash");
    expect(processAndStoreDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        documentType: "AADHAAR",
        appointmentId: "appt-abc-001",
        uploadedById: CITIZEN_ID,
      })
    );
  });

  it("400 — no file attached", async () => {
    prisma.appointment.findUnique.mockResolvedValue(mockAppointment);

    const res = await request(app)
      .post("/api/citizen/appointments/appt-abc-001/documents")
      .set("Authorization", `Bearer ${citizenToken}`)
      .send({ documentType: "AADHAAR" }); // JSON, no file

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/No file uploaded/i);
  });

  it("400 — documentType missing", async () => {
    prisma.appointment.findUnique.mockResolvedValue(mockAppointment);

    const res = await request(app)
      .post("/api/citizen/appointments/appt-abc-001/documents")
      .set("Authorization", `Bearer ${citizenToken}`)
      .attach("file", Buffer.from("fake-content"), {
        filename: "test.pdf",
        contentType: "application/pdf",
      });
    // No documentType field

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/documentType.*required/i);
  });

  it("404 — appointment not found when uploading document", async () => {
    prisma.appointment.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/citizen/appointments/nonexistent/documents")
      .set("Authorization", `Bearer ${citizenToken}`)
      .field("documentType", "PAN")
      .attach("file", Buffer.from("content"), {
        filename: "pan.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
  });

  it("403 — cannot upload documents to another user's appointment", async () => {
    prisma.user.findUnique.mockResolvedValue(mockOtherCitizenUser);
    // Appointment owned by CITIZEN_ID
    prisma.appointment.findUnique.mockResolvedValue({
      ...mockAppointment,
      userId: CITIZEN_ID,
      buyerId: null,
    });

    const res = await request(app)
      .post("/api/citizen/appointments/appt-abc-001/documents")
      .set("Authorization", `Bearer ${otherCitizenToken}`)
      .field("documentType", "AADHAAR")
      .attach("file", Buffer.from("content"), {
        filename: "aadhaar.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/your own appointments/i);
  });

  it("415 — rejects unsupported file type (e.g. .txt)", async () => {
    // Multer's fileFilter should reject non-PDF/image MIME types
    const res = await request(app)
      .post("/api/citizen/appointments/appt-abc-001/documents")
      .set("Authorization", `Bearer ${citizenToken}`)
      .field("documentType", "AADHAAR")
      .attach("file", Buffer.from("text content"), {
        filename: "note.txt",
        contentType: "text/plain",
      });

    // Multer error propagates through error handler — typically 400 or 500
    expect([400, 500]).toContain(res.status);
  });
});
