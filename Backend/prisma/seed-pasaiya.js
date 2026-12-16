require("dotenv/config");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const prisma = require("../src/config/db");

const GEOJSON_PATH = path.join(__dirname, "bhumi_pasaiya_parcels_with_owners_chatur_seema.geojson");
const CSV_PATH = path.join(__dirname, "seed-credentials.local.csv");
const BCRYPT_ROUNDS = 10;

function makeEmail(ownerName, ownerRef, usedEmails) {
  const parts = ownerName.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const first = parts[0] || "user";
  const last = parts.length > 1 ? parts[parts.length - 1] : "demo";
  const localBase = `${first}.${last}`.replace(/[^a-z0-9.]/g, "");
  let candidate = `${localBase}@demo.bhumi.test`;
  if (usedEmails.has(candidate)) {
    candidate = `${localBase}.${ownerRef.toLowerCase()}@demo.bhumi.test`;
  }
  usedEmails.add(candidate);
  return candidate;
}

function makeFakePhone(ownerRef) {
  const num = parseInt(String(ownerRef).replace(/\D/g, ""), 10) || 0;
  return `900000${String(num).padStart(4, "0")}`;
}

function makePropertyId(plotNumber) {
  const num = parseInt(String(plotNumber).replace(/\D/g, ""), 10);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`Cannot derive deterministic propertyId from plotNumber: ${plotNumber}`);
  }
  const sixDigits = String(100000 + num);
  return `B.H.U.M.I-2026-MP-${sixDigits}`;
}

function generatePassword() {
  return crypto.randomBytes(12).toString("base64url"); // 16 chars
}

function csvEscape(val) {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function main() {
  const resetPasswords = process.argv.includes("--reset-passwords");

  if (!fs.existsSync(GEOJSON_PATH)) {
    throw new Error(`GeoJSON file not found at ${GEOJSON_PATH}`);
  }

  const geojson = JSON.parse(fs.readFileSync(GEOJSON_PATH, "utf8"));
  const features = geojson.features || [];
  if (features.length === 0) {
    throw new Error("GeoJSON contains no features.");
  }

  // Collect distinct owners sorted by ownerId
  const ownerMap = new Map();
  for (const f of features) {
    const p = f.properties || {};
    if (p.ownerId && p.ownerName) {
      if (!ownerMap.has(p.ownerId)) {
        ownerMap.set(p.ownerId, p.ownerName.trim());
      }
    }
  }

  const sortedOwners = Array.from(ownerMap.entries()).sort(([a], [b]) => a.localeCompare(b));
  const usedEmails = new Set();
  const ownerUsers = new Map();
  const csvRows = [];
  const seedTime = new Date();

  for (const [ownerRef, ownerName] of sortedOwners) {
    const email = makeEmail(ownerName, ownerRef, usedEmails);
    const phone = makeFakePhone(ownerRef);

    const existing = await prisma.user.findUnique({ where: { ownerRef } });

    if (!existing) {
      const plainPassword = generatePassword();
      const passwordHash = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);

      const created = await prisma.user.create({
        data: {
          name: ownerName,
          email,
          phone,
          passwordHash,
          role: "CITIZEN",
          isActive: true,
          ownerRef,
          isDemo: true,
        },
      });
      ownerUsers.set(ownerRef, created);
      csvRows.push({ name: ownerName, email, password: plainPassword });
    } else if (resetPasswords) {
      const plainPassword = generatePassword();
      const passwordHash = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);

      const updated = await prisma.user.update({
        where: { ownerRef },
        data: {
          name: ownerName,
          email,
          phone,
          passwordHash,
          isDemo: true,
        },
      });
      ownerUsers.set(ownerRef, updated);
      csvRows.push({ name: ownerName, email, password: plainPassword });
    } else {
      const updated = await prisma.user.update({
        where: { ownerRef },
        data: {
          name: ownerName,
          email,
          phone,
          isDemo: true,
        },
      });
      ownerUsers.set(ownerRef, updated);
    }
  }

  if (csvRows.length > 0 && (resetPasswords || !fs.existsSync(CSV_PATH))) {
    const lines = ["name,email,password"];
    for (const r of csvRows) {
      lines.push(`${csvEscape(r.name)},${csvEscape(r.email)},${csvEscape(r.password)}`);
    }
    fs.writeFileSync(CSV_PATH, lines.join("\n") + "\n", "utf8");
    console.log(`Wrote ${csvRows.length} credentials to ${path.basename(CSV_PATH)}`);
  } else if (csvRows.length > 0) {
    // Append any newly created demo users if CSV already existed
    const lines = csvRows.map(
      (r) => `${csvEscape(r.name)},${csvEscape(r.email)},${csvEscape(r.password)}`
    );
    fs.appendFileSync(CSV_PATH, lines.join("\n") + "\n", "utf8");
    console.log(`Appended ${csvRows.length} credentials to ${path.basename(CSV_PATH)}`);
  }

  let ownedCount = 0;
  let unownedCount = 0;

  for (const f of features) {
    const p = f.properties || {};
    const loc = p.location || {};
    const plotNumber = p.plotNumber;
    const propertyId = makePropertyId(plotNumber);
    const areaSqM = Number(p.areaSqM);
    const areaHectares = Number(p.areaHectares);
    const areaSqFt = Number((areaSqM * 10.7639).toFixed(2));
    const ownerUser = p.ownerId ? ownerUsers.get(p.ownerId) : null;
    const isOwned = Boolean(ownerUser);

    if (isOwned) ownedCount++;
    else unownedCount++;

    const metadata = {
      dataStatus: p.dataStatus || null,
      boundaryStatus: p.boundaryStatus || null,
      sourceNote: p.sourceNote || null,
    };

    await prisma.property.upsert({
      where: { plotNumber },
      create: {
        propertyId,
        plotNumber,
        khasraNumber: p.khasraNumber,
        state: loc.state || "Madhya Pradesh",
        district: loc.district || "Bhopal",
        tehsil: loc.tehsil || "Berasia",
        village: loc.village || "Pasaiya",
        areaSqM,
        areaHectares,
        areaSqFt,
        landType: "AGRICULTURAL",
        status: isOwned ? "ACTIVE" : "UNREGISTERED",
        currentOwnerId: isOwned ? ownerUser.id : null,
        geometry: f.geometry || null,
        chaturSeema: p.chaturSeema || null,
        metadata,
      },
      update: {
        propertyId,
        khasraNumber: p.khasraNumber,
        state: loc.state || "Madhya Pradesh",
        district: loc.district || "Bhopal",
        tehsil: loc.tehsil || "Berasia",
        village: loc.village || "Pasaiya",
        areaSqM,
        areaHectares,
        areaSqFt,
        landType: "AGRICULTURAL",
        status: isOwned ? "ACTIVE" : "UNREGISTERED",
        currentOwnerId: isOwned ? ownerUser.id : null,
        geometry: f.geometry || null,
        chaturSeema: p.chaturSeema || null,
        metadata,
      },
    });

    if (isOwned) {
      const existingHistory = await prisma.propertyOwner.findFirst({
        where: {
          propertyId,
          userId: ownerUser.id,
          ownershipEnd: null,
        },
      });
      if (!existingHistory) {
        await prisma.propertyOwner.create({
          data: {
            propertyId,
            userId: ownerUser.id,
            ownershipStart: seedTime,
          },
        });
      }
    }
  }

  // Query final counts from DB
  const totalDemoUsers = await prisma.user.count({ where: { isDemo: true } });
  const totalProperties = await prisma.property.count({ where: { plotNumber: { startsWith: "PAS-" } } });
  const dbOwned = await prisma.property.count({
    where: { plotNumber: { startsWith: "PAS-" }, currentOwnerId: { not: null } },
  });
  const dbUnowned = await prisma.property.count({
    where: { plotNumber: { startsWith: "PAS-" }, currentOwnerId: null },
  });

  const perOwner = await prisma.user.findMany({
    where: { isDemo: true },
    orderBy: { ownerRef: "asc" },
    select: {
      ownerRef: true,
      name: true,
      email: true,
      _count: { select: { ownedProperties: true } },
    },
  });

  console.log("=== Pasaiya Seed Summary ===");
  console.log(`Users (demo): ${totalDemoUsers}`);
  console.log(`Properties (PAS-*): ${totalProperties}`);
  console.log(`Owned: ${dbOwned}`);
  console.log(`Unowned: ${dbUnowned}`);
  console.log("Parcels per owner:");
  for (const u of perOwner) {
    console.log(`  ${u.ownerRef} | ${u.name} (${u.email}) -> ${u._count.ownedProperties}`);
  }
}

main()
  .catch((err) => {
    console.error("Seed error:", err.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
