require("dotenv/config");
const prisma = require("../src/config/db");

async function main() {
  const citizens = await prisma.user.findMany({
    where: { role: "CITIZEN", isActive: true },
    include: { ownedProperties: true },
  });

  if (citizens.length === 0) {
    console.log("No CITIZEN users found in database.");
    return;
  }

  for (const citizen of citizens) {
    if (citizen.ownedProperties.length > 0) {
      console.log(`Citizen ${citizen.email} already has ${citizen.ownedProperties.length} property(ies).`);
      continue;
    }

    const suffix = Date.now().toString().slice(-5);
    const props = [
      {
        propertyId: `B.H.U.M.I-2026-MP-${suffix}1`,
        khasraNumber: `125/${suffix.slice(-2)}`,
        state: "Madhya Pradesh",
        district: "Bhopal",
        tehsil: "Huzur",
        village: "Kolar",
        areaSqFt: 2400,
        totalAreaBigha: 4.5,
        landType: "RESIDENTIAL",
        status: "ACTIVE",
        currentOwnerId: citizen.id,
      },
      {
        propertyId: `B.H.U.M.I-2026-MP-${suffix}2`,
        khasraNumber: `218/${suffix.slice(-2)}`,
        state: "Madhya Pradesh",
        district: "Indore",
        tehsil: "Mhow",
        village: "Rau",
        areaSqFt: 4800,
        totalAreaBigha: 9.0,
        landType: "AGRICULTURAL",
        status: "ACTIVE",
        currentOwnerId: citizen.id,
      },
    ];

    for (const p of props) {
      await prisma.property.create({ data: p });
    }
    console.log(`Seeded 2 properties for citizen: ${citizen.email}`);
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
