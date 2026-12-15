// Single consistent demo dataset, all dates relative to runtime today.
// Parcels & owner names match bhumi_pasaiya_parcels_with_owners_chatur_seema.geojson.

function pad2(n) {
  return String(n).padStart(2, '0');
}

function relDateObj(daysOffset = 0, hours = 10, minutes = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

export function relIso(daysOffset = 0, hours = 10, minutes = 0) {
  return relDateObj(daysOffset, hours, minutes).toISOString();
}

export function relYmd(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export const REGISTRAR_OFFICE_NAME = 'Sub-Registrar Office, Sadar';

export function makeStageStates(currentStage, { completed = false } = {}) {
  const states = {};
  for (let s = 1; s <= 7; s++) {
    if (completed) states[s] = 'DONE';
    else if (s < currentStage) states[s] = 'DONE';
    else if (s === currentStage) states[s] = 'IN_PROGRESS';
    else states[s] = 'NOT_STARTED';
  }
  return states;
}

function makeDemoSvgDataUrl(title, subtitle) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#1e293b"/><rect x="12" y="12" width="296" height="156" rx="8" fill="none" stroke="#475569" stroke-width="2"/><text x="160" y="78" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="16" font-weight="bold">${title}</text><text x="160" y="106" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="12">${subtitle}</text><text x="160" y="142" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="10">Simulated Demo Document Preview</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeDemoSigSvg(name) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="90" viewBox="0 0 220 90"><rect width="220" height="90" fill="#f8fafc"/><path d="M24 58 Q 62 18, 96 52 T 170 46 Q 186 42, 198 54" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/><text x="110" y="78" text-anchor="middle" fill="#475569" font-family="sans-serif" font-size="10">${name} (Demo)</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeSeededBiometrics(sellerName, buyerName) {
  return {
    sellerPhoto: makeDemoSvgDataUrl('Seller Photo', sellerName),
    buyerPhoto: makeDemoSvgDataUrl('Buyer Photo', buyerName),
    sellerSignature: makeDemoSigSvg(sellerName),
    buyerSignature: makeDemoSigSvg(buyerName),
    witness1Signature: makeDemoSigSvg('Witness 1'),
    witness2Signature: makeDemoSigSvg('Witness 2'),
  };
}

function makeDocs({ reviewed = false, mismatch = false } = {}) {
  const base = [
    {
      docId: mismatch ? 'doc-mismatch-1' : 'doc-1',
      type: 'SALE_DEED',
      fileName: mismatch ? 'Sale_Deed_Agreement_Altered.pdf' : 'Sale_Deed_Agreement_2026.pdf',
      hash: mismatch
        ? '0xdeadbeef1234567890abcdef1234567890abcdef1234567890abcdef12345678'
        : '0x3a4b9c1d8e7f60215432ab78cd90ef1234567890abcdef1234567890abcdef12',
      integrity: mismatch ? 'MISMATCH' : 'MATCH',
      integrityMessage: mismatch
        ? 'Cryptographic hash mismatch. File contents do not match submitted hash.'
        : undefined,
      previewUrl: makeDemoSvgDataUrl('Sale Deed Agreement', mismatch ? 'Hash Mismatch Detected' : 'Verified Demo Extract'),
      opened: reviewed,
      reviewStatus: reviewed ? 'OK' : 'PENDING',
      reviewNote: '',
    },
    {
      docId: 'doc-2',
      type: 'IDENTITY_PROOF',
      fileName: 'Identity_Proof_Aadhaar_Masked.pdf',
      hash: '0x4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c',
      integrity: 'MATCH',
      previewUrl: makeDemoSvgDataUrl('Identity Proof (Masked)', 'Demo Citizen ID'),
      opened: reviewed,
      reviewStatus: reviewed ? 'OK' : 'PENDING',
      reviewNote: '',
    },
    {
      docId: 'doc-3',
      type: 'LAND_MAP',
      fileName: 'Revenue_Survey_Land_Map.pdf',
      hash: '0x5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d',
      integrity: 'MATCH',
      previewUrl: makeDemoSvgDataUrl('Revenue Survey Map', 'Pasaiya Parcel Sketch'),
      opened: reviewed,
      reviewStatus: reviewed ? 'OK' : 'PENDING',
      reviewNote: '',
    },
    {
      docId: 'doc-4',
      type: 'ENCUMBRANCE_CERT',
      fileName: 'Non_Encumbrance_Certificate.pdf',
      hash: '0x6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e',
      integrity: 'MATCH',
      previewUrl: makeDemoSvgDataUrl('Non-Encumbrance Cert', 'No Prior Liens (Demo)'),
      opened: reviewed,
      reviewStatus: reviewed ? 'OK' : 'PENDING',
      reviewNote: '',
    },
  ];
  return base;
}

export const INITIAL_USERS = [
  {
    id: 'usr-citizen-rajesh',
    name: 'Rajesh Kumar Singh',
    email: 'rajesh.singh@example.com',
    phone: '9876543210',
    role: 'CITIZEN',
    avatar: 'RS',
    kycStatus: 'VERIFIED',
    token: 'mock-token-citizen-rajesh',
  },
  {
    id: 'usr-citizen-suresh',
    name: 'Suresh Kumar Singh',
    email: 'suresh.singh@example.com',
    phone: '9876543211',
    role: 'CITIZEN',
    avatar: 'SS',
    kycStatus: 'VERIFIED',
    token: 'mock-token-citizen-suresh',
  },
  {
    id: 'usr-registrar-ramesh',
    name: 'Ramesh Sharma',
    email: 'ramesh.sharma@example.com',
    phone: '9876543212',
    role: 'REGISTRAR',
    avatar: 'RS',
    badge: 'REGISTRAR',
    token: 'mock-token-registrar-ramesh',
  },
  {
    id: 'usr-hq-mukesh',
    name: 'Mukesh Kumar',
    email: 'mukesh.kumar@example.com',
    phone: '9876543213',
    role: 'GOVERNMENT_HQ',
    avatar: 'MK',
    badge: 'GOV HQ',
    token: 'mock-token-hq-mukesh',
  },
];

export const INITIAL_PROPERTIES = [
  { propertyId: 'B.H.U.M.I-2026-MP-984210', plotNumber: 'PAS-001', khasraNumber: 'DEMO-KH-3001', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 240084, landType: 'Agricultural', status: 'Active', ownerId: 'usr-citizen-rajesh', ownerName: 'Sandeep Piplotia', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984211', plotNumber: 'PAS-003', khasraNumber: 'DEMO-KH-3003', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 178734, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-adil', ownerName: 'Adil Hashmi', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984212', plotNumber: 'PAS-004', khasraNumber: 'DEMO-KH-3004', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 99388, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-imraan', ownerName: 'Imraan Ali', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984213', plotNumber: 'PAS-009', khasraNumber: 'DEMO-KH-3009', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 132015, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-ashutosh', ownerName: 'Ashutosh Gautam', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984214', plotNumber: 'PAS-005', khasraNumber: 'DEMO-KH-3005', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 100638, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-sikha', ownerName: 'Sikha S Indurkar', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984215', plotNumber: 'PAS-010', khasraNumber: 'DEMO-KH-3010', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 157490, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-bhoomi', ownerName: 'Bhoomi Rathore', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984216', plotNumber: 'PAS-011', khasraNumber: 'DEMO-KH-3011', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 184926, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-ayush', ownerName: 'Ayush Malviya', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984217', plotNumber: 'PAS-015', khasraNumber: 'DEMO-KH-3015', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 235774, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-vipul', ownerName: 'Vipul Pardesi', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984218', plotNumber: 'PAS-006', khasraNumber: 'DEMO-KH-3006', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 136538, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-sikha', ownerName: 'Sikha S Indurkar', history: [] },
  { propertyId: 'B.H.U.M.I-2026-MP-984219', plotNumber: 'PAS-007', khasraNumber: 'DEMO-KH-3007', state: 'Madhya Pradesh', district: 'Bhopal', tehsil: 'Berasia', village: 'Pasaiya', areaSqFt: 120402, landType: 'Agricultural', status: 'Transfer in progress', ownerId: 'usr-owner-adil', ownerName: 'Adil Hashmi', history: [] },
];

export const INITIAL_APPLICATIONS = [
  // Stage 1: Submitted
  {
    id: 'APP-2026-003',
    propertyId: 'B.H.U.M.I-2026-MP-984212',
    plotNumber: 'PAS-004',
    khasraNumber: 'DEMO-KH-3004',
    sellerId: 'usr-citizen-rajesh',
    sellerName: 'Imraan Ali',
    sellerPhone: '9876543212',
    buyerId: 'usr-buyer-seema',
    buyerName: 'Seema Hashmi',
    buyerPhone: '9876543223',
    applicationStatus: 'SUBMITTED',
    currentStage: 1,
    stageStates: makeStageStates(1),
    identityVerified: false,
    blockchainStatus: null,
    txHash: null,
    submittedAt: relIso(0, 8, 45),
    approvedAt: null,
    completedAt: null,
    appointment: null,
    documents: makeDocs(),
    biometrics: {},
    draftDocument: null,
    registryNumber: null,
    hasERegistry: false,
  },

  // Stage 2: Identity & Document Verification (appointment today)
  {
    id: 'APP-2026-002',
    propertyId: 'B.H.U.M.I-2026-MP-984211',
    plotNumber: 'PAS-003',
    khasraNumber: 'DEMO-KH-3003',
    sellerId: 'usr-owner-adil',
    sellerName: 'Adil Hashmi',
    sellerPhone: '9876543211',
    buyerId: 'usr-buyer-imraan',
    buyerName: 'Imraan Ali',
    buyerPhone: '9876543222',
    applicationStatus: 'UNDER_VERIFICATION',
    currentStage: 2,
    stageStates: makeStageStates(2),
    identityVerified: false,
    blockchainStatus: null,
    txHash: null,
    submittedAt: relIso(-2, 11, 0),
    approvedAt: null,
    completedAt: null,
    appointment: {
      office: REGISTRAR_OFFICE_NAME,
      date: relYmd(0),
      slot: '10:30 AM',
    },
    documents: makeDocs(),
    biometrics: {},
    draftDocument: null,
    registryNumber: null,
    hasERegistry: false,
  },

  // Stage 3: Biometrics & Signatures (appointment today)
  {
    id: 'APP-2026-005',
    propertyId: 'B.H.U.M.I-2026-MP-984214',
    plotNumber: 'PAS-005',
    khasraNumber: 'DEMO-KH-3005',
    sellerId: 'usr-owner-sikha',
    sellerName: 'Sikha S Indurkar',
    sellerPhone: '9876543214',
    buyerId: 'usr-buyer-amit',
    buyerName: 'Amit Purohit',
    buyerPhone: '9876543225',
    applicationStatus: 'UNDER_VERIFICATION',
    currentStage: 3,
    stageStates: makeStageStates(3),
    identityVerified: true,
    blockchainStatus: null,
    txHash: null,
    submittedAt: relIso(-1, 13, 20),
    approvedAt: null,
    completedAt: null,
    appointment: {
      office: REGISTRAR_OFFICE_NAME,
      date: relYmd(0),
      slot: '04:00 PM',
    },
    documents: makeDocs({ reviewed: true }),
    biometrics: {},
    draftDocument: null,
    registryNumber: null,
    hasERegistry: false,
  },

  // Stage 4: Registry Document (Draft)
  {
    id: 'APP-2026-006',
    propertyId: 'B.H.U.M.I-2026-MP-984215',
    plotNumber: 'PAS-010',
    khasraNumber: 'DEMO-KH-3010',
    sellerId: 'usr-owner-bhoomi',
    sellerName: 'Bhoomi Rathore',
    sellerPhone: '9876543215',
    buyerId: 'usr-buyer-ayush',
    buyerName: 'Ayush Malviya',
    buyerPhone: '9876543226',
    applicationStatus: 'UNDER_VERIFICATION',
    currentStage: 4,
    stageStates: makeStageStates(4),
    identityVerified: true,
    blockchainStatus: null,
    txHash: null,
    submittedAt: relIso(-3, 10, 0),
    approvedAt: null,
    completedAt: null,
    appointment: {
      office: REGISTRAR_OFFICE_NAME,
      date: relYmd(2),
      slot: '11:00 AM',
    },
    documents: makeDocs({ reviewed: true }),
    biometrics: makeSeededBiometrics('Bhoomi Rathore', 'Ayush Malviya'),
    draftDocument: null,
    registryNumber: null,
    hasERegistry: false,
  },

  // Stage 5: Payment Confirmation — Registrar ticks confirmation checkbox
  {
    id: 'APP-2026-007',
    propertyId: 'B.H.U.M.I-2026-MP-984216',
    plotNumber: 'PAS-011',
    khasraNumber: 'DEMO-KH-3011',
    sellerId: 'usr-citizen-rajesh',
    sellerName: 'Ayush Malviya',
    sellerPhone: '9876543216',
    buyerId: 'usr-buyer-vipul',
    buyerName: 'Vipul Pardesi',
    buyerPhone: '9876543227',
    applicationStatus: 'UNDER_VERIFICATION',
    currentStage: 5,
    stageStates: makeStageStates(5),
    identityVerified: true,
    paymentConfirmed: false,
    paymentConfirmedBy: null,
    paymentConfirmedAt: null,
    blockchainStatus: null,
    txHash: null,
    submittedAt: relIso(-4, 12, 10),
    approvedAt: null,
    completedAt: null,
    appointment: {
      office: REGISTRAR_OFFICE_NAME,
      date: relYmd(4),
      slot: '03:00 PM',
    },
    documents: makeDocs({ reviewed: true }),
    biometrics: makeSeededBiometrics('Ayush Malviya', 'Vipul Pardesi'),
    draftDocument: {
      status: 'DRAFT',
      sha256: '0x8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b',
      stale: false,
      generatedAt: relIso(-1, 15, 0),
    },
    registryNumber: null,
    hasERegistry: false,
  },

  // Stage 6: Final Review & Approval
  {
    id: 'APP-2026-009',
    propertyId: 'B.H.U.M.I-2026-MP-984218',
    plotNumber: 'PAS-006',
    khasraNumber: 'DEMO-KH-3006',
    sellerId: 'usr-owner-sikha',
    sellerName: 'Sikha S Indurkar',
    sellerPhone: '9876543218',
    buyerId: 'usr-buyer-dev',
    buyerName: 'Dev Rajpoot',
    buyerPhone: '9876543229',
    applicationStatus: 'UNDER_VERIFICATION',
    currentStage: 6,
    stageStates: makeStageStates(6),
    identityVerified: true,
    paymentConfirmed: true,
    paymentConfirmedBy: 'Sub-Registrar (Bhopal Central)',
    paymentConfirmedAt: relIso(-1, 17, 45),
    blockchainStatus: null,
    txHash: null,
    submittedAt: relIso(-5, 9, 30),
    approvedAt: null,
    completedAt: null,
    appointment: null,
    documents: makeDocs({ reviewed: true }),
    biometrics: makeSeededBiometrics('Sikha S Indurkar', 'Dev Rajpoot'),
    draftDocument: {
      status: 'DRAFT',
      sha256: '0x11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff',
      stale: false,
      generatedAt: relIso(-1, 17, 15),
    },
    registryNumber: null,
    hasERegistry: false,
  },

  // Stage 7: Blockchain Sync & Completion (COMPLETED)
  {
    id: 'APP-2026-001',
    propertyId: 'B.H.U.M.I-2026-MP-984210',
    plotNumber: 'PAS-001',
    khasraNumber: 'DEMO-KH-3001',
    sellerId: 'usr-citizen-rajesh',
    sellerName: 'Sandeep Piplotia',
    sellerPhone: '9876543210',
    buyerId: 'usr-buyer-shivank',
    buyerName: 'Shivank Soni',
    buyerPhone: '9876543221',
    applicationStatus: 'COMPLETED',
    currentStage: 7,
    stageStates: makeStageStates(7, { completed: true }),
    identityVerified: true,
    paymentConfirmed: true,
    paymentConfirmedBy: 'Sub-Registrar (Bhopal Central)',
    paymentConfirmedAt: relIso(-8, 14, 0),
    blockchainStatus: 'SYNCED',
    txHash: '0x7b4a8e29f10c3d9a5482b610c49e217d83f60a12e345b678c90123456789abcd',
    submittedAt: relIso(-10, 10, 30),
    approvedAt: relIso(-8, 14, 15),
    completedAt: relIso(-7, 16, 0),
    appointment: {
      office: REGISTRAR_OFFICE_NAME,
      date: relYmd(-8),
      slot: '10:00 AM',
    },
    documents: makeDocs({ reviewed: true }),
    biometrics: makeSeededBiometrics('Sandeep Piplotia', 'Shivank Soni'),
    draftDocument: {
      status: 'FINAL',
      sha256: '0x7b4a8e29f10c3d9a5482b610c49e217d83f60a12e345b678c90123456789abcd',
      stale: false,
      generatedAt: relIso(-8, 13, 50),
    },
    registryNumber: 'REG/2026/001',
    hasERegistry: true,
  },

  // Stage 7 FAILED (SYNC_FAILED — Retry needed, appointment today)
  {
    id: 'APP-2026-004',
    propertyId: 'B.H.U.M.I-2026-MP-984213',
    plotNumber: 'PAS-009',
    khasraNumber: 'DEMO-KH-3009',
    sellerId: 'usr-owner-ashutosh',
    sellerName: 'Ashutosh Gautam',
    sellerPhone: '9876543213',
    buyerId: 'usr-buyer-bhoomi',
    buyerName: 'Bhoomi Rathore',
    buyerPhone: '9876543224',
    applicationStatus: 'FAILED',
    currentStage: 7,
    stageStates: makeStageStates(7),
    identityVerified: true,
    paymentConfirmed: true,
    paymentConfirmedBy: 'Sub-Registrar (Bhopal Central)',
    paymentConfirmedAt: relIso(-2, 11, 15),
    blockchainStatus: 'SYNC_FAILED',
    blockchainError:
      'Synchronization between ledger event confirmation and relational state store timed out. Retry blockchain sync.',
    txHash: '0x9923bbcc4411eedd887722001144335566778899aabbccddeeff001122334455',
    submittedAt: relIso(-4, 9, 15),
    approvedAt: relIso(-2, 11, 30),
    completedAt: null,
    appointment: {
      office: REGISTRAR_OFFICE_NAME,
      date: relYmd(0),
      slot: '02:00 PM',
    },
    documents: makeDocs({ reviewed: true }),
    biometrics: makeSeededBiometrics('Ashutosh Gautam', 'Bhoomi Rathore'),
    draftDocument: {
      status: 'DRAFT',
      sha256: '0x9923bbcc4411eedd887722001144335566778899aabbccddeeff001122334455',
      stale: false,
      generatedAt: relIso(-2, 11, 0),
    },
    registryNumber: null,
    hasERegistry: false,
  },

  // RESUBMISSION (returned from Stage 2)
  {
    id: 'APP-2026-008',
    propertyId: 'B.H.U.M.I-2026-MP-984217',
    plotNumber: 'PAS-015',
    khasraNumber: 'DEMO-KH-3015',
    sellerId: 'usr-owner-vipul',
    sellerName: 'Vipul Pardesi',
    sellerPhone: '9876543217',
    buyerId: 'usr-buyer-mayank',
    buyerName: 'Mayank Dubey',
    buyerPhone: '9876543228',
    applicationStatus: 'RESUBMISSION',
    resubmissionReason: 'Sale deed scan is illegible; please upload a clear copy.',
    currentStage: 2,
    stageStates: makeStageStates(2),
    identityVerified: false,
    blockchainStatus: null,
    txHash: null,
    submittedAt: relIso(-3, 14, 0),
    approvedAt: null,
    completedAt: null,
    appointment: null,
    documents: makeDocs({ mismatch: true }),
    biometrics: {},
    draftDocument: null,
    registryNumber: null,
    hasERegistry: false,
  },

  // REJECTED (rejected at Stage 2)
  {
    id: 'APP-2026-010',
    propertyId: 'B.H.U.M.I-2026-MP-984219',
    plotNumber: 'PAS-007',
    khasraNumber: 'DEMO-KH-3007',
    sellerId: 'usr-owner-adil',
    sellerName: 'Adil Hashmi',
    sellerPhone: '9876543219',
    buyerId: 'usr-buyer-sanjay',
    buyerName: 'Sanjay Sharma',
    buyerPhone: '9876543230',
    applicationStatus: 'REJECTED',
    rejectionReason: 'Mismatched land records',
    rejectionComments: 'Khasra boundary area does not match the submitted deed extract.',
    currentStage: 2,
    stageStates: makeStageStates(2),
    identityVerified: false,
    blockchainStatus: null,
    txHash: null,
    submittedAt: relIso(-6, 15, 20),
    approvedAt: null,
    completedAt: null,
    appointment: null,
    documents: makeDocs({ mismatch: true }),
    biometrics: {},
    draftDocument: null,
    registryNumber: null,
    hasERegistry: false,
  },
];
