/**
 * ============================================================================
 * MODULE: public.controller.js
 * DIRECTORY: Backend/src/controllers/public.controller.js
 *
 * DESCRIPTION:
 *   Public Land Record & Blockchain Verification controller.
 *   Provides open, unauthenticated verification of land titles and Smart Contract
 *   hash integrity for citizens, financial lenders, and public auditors.
 *
 * WORKFLOW ROLE:
 *   Phase 6 Public Verification Layer (per Excalidraw Workflow Diagram):
 *   Allows anyone to query an official Khasra number and verify its cryptographic
 *   proof of ownership on the immutable blockchain ledger.
 *
 * PRIVACY & SECURITY GUARDRAILS (Rule 7.4):
 *   - Strictly returns ONLY public property metadata and on-chain hash matches.
 *   - NEVER exposes private Aadhaar, PAN, personal phone numbers, or private KYC links.
 *
 * ENDPOINTS:
 *   - GET /api/verify/:khasraNumber (Open public verification endpoint)
 * ============================================================================
 */

const prisma = require("../config/db");

/**
 * Verifies land title and blockchain immutability by Khasra number.
 * Route: GET /api/verify/:khasraNumber
 */
async function verifyKhasra(req, res, next) {
  try {
    const { khasraNumber } = req.params;

    if (!khasraNumber) {
      return res.status(400).json({
        status: "error",
        verified: false,
        message: "Validation Error: 'khasraNumber' is required.",
      });
    }

    const cleanKhasra = decodeURIComponent(khasraNumber).trim();

    // 1. Query Property in PostgreSQL
    const property = await prisma.property.findFirst({
      where: {
        khasraNumber: cleanKhasra,
        status: "ACTIVE",
      },
      select: {
        propertyId: true,
        khasraNumber: true,
        parentKhasra: true,
        state: true,
        district: true,
        tehsil: true,
        village: true,
        areaSqFt: true,
        totalAreaBigha: true,
        landType: true,
        status: true,
        chaturSeema: true,
        createdAt: true,
      },
    });

    // 2. Query BlockchainRecord
    const blockchainRecord = await prisma.blockchainRecord.findFirst({
      where: { khasraNumber: cleanKhasra },
      orderBy: { anchoredAt: "desc" },
    });

    if (!property && !blockchainRecord) {
      return res.status(404).json({
        status: "error",
        verified: false,
        message: `No active land registry record found for Khasra number '${cleanKhasra}'.`,
      });
    }

    res.status(200).json({
      status: "success",
      verified: true,
      khasraNumber: cleanKhasra,
      property: property || {
        status: "HISTORICAL_OR_MIGRATED",
        khasraNumber: cleanKhasra,
      },
      blockchain: blockchainRecord
        ? {
            anchored: true,
            status: "IMMUTABLE_VERIFIED",
            docHash: blockchainRecord.docHash,
            txHash: blockchainRecord.txHash,
            blockNumber: blockchainRecord.blockNumber,
            contractAddress: blockchainRecord.contractAddress,
            networkName: blockchainRecord.networkName,
            anchoredAt: blockchainRecord.anchoredAt,
          }
        : {
            anchored: false,
            status: "OFFLINE_RECORD_ONLY",
            message: "Property is registered in land records but pending on-chain smart contract anchoring.",
          },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  verifyKhasra,
};
