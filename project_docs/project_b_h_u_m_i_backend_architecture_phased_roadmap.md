# Project B.H.U.M.I. — Backend Architecture & Phased Implementation Roadmap

**Project:** B.H.U.M.I. (Blockchain-Hosted Unified Mutation Infrastructure)  
**Backend Stack:** Node.js, Express.js, PostgreSQL (Neon Cloud), Prisma ORM (v6)  
**Storage & Security:** IPFS (Pinata), AES-256-GCM (CID Encryption), SHA-256 (Document & Payment Hashing), JWT, Google OAuth 2.0  
**Web3 Layer:** Solidity Smart Contracts + Ethers.js (Government-Sponsored Gas Relayer)  
**Portals:** 3-Tier Role-Based Access Control (`CITIZEN`, `REGISTRAR`, `HQ`)

---

## 1. Master Backend Folder Structure

This modular architecture ensures strict separation of concerns. Every feature lives in its own controller, route, and service file so that building a new phase never breaks code written in previous phases.

```text
Backend/
├── prisma/
│   ├── migrations/                     # Auto-generated Prisma SQL migration history
│   └── schema.prisma                   # Single source of truth for all PostgreSQL tables
├── src/
│   ├── config/
│   │   ├── db.js                       # Shared PrismaClient instance
│   │   └── env.js                      # Centralized environment variable loader & validator
│   ├── middlewares/
│   │   ├── auth.middleware.js          # JWT verification (protect)
│   │   ├── role.middleware.js          # Role-Based Access Control (authorizeRoles)
│   │   ├── upload.middleware.js        # Multer memory-storage configuration for document uploads
│   │   └── error.middleware.js         # Global centralized JSON error handler
│   ├── utils/
│   │   ├── jwt.util.js                 # JWT signing and verification helpers
│   │   ├── email.util.js               # SMTP/Nodemailer helper for Forgot Password OTP/Links
│   │   ├── crypto.util.js              # AES-256-GCM (CID encrypt/decrypt) & SHA-256 (doc/payment hash)
│   │   └── khasra.util.js              # Khasra subdivision (Bataankan) generator (e.g., 125 -> 125/1)
│   ├── services/
│   │   ├── pinata.service.js           # IPFS file upload & gateway retrieval via Pinata
│   │   ├── document.service.js         # Orchestrates Pinata + AES-256-GCM + SHA-256 + DB persistence
│   │   ├── payment.service.js          # Royalty payment gateway integration & payment hash generation
│   │   └── blockchain.service.js       # Ethers.js relayer wallet (Gov gas-fee payment + contract write)
│   ├── controllers/
│   │   ├── auth.controller.js          # Signup, Login, Citizen Google Sign-In, Forgot/Reset Password
│   │   ├── citizen.controller.js       # Citizen dashboard, appointment booking, document submission
│   │   ├── registrar.controller.js     # Offline check, e-KYC, signatures, map verify, Khasra generation
│   │   ├── payment.controller.js       # Royalty payment initiation & verification
│   │   ├── public.controller.js        # Public Khasra & Blockchain hash verification
│   │   └── hq.controller.js            # HQ State dashboard, analytics, registrar onboarding, audit logs
│   ├── routes/
│   │   ├── auth.routes.js              # /api/auth/*
│   │   ├── citizen.routes.js           # /api/citizen/*
│   │   ├── registrar.routes.js         # /api/registrar/*
│   │   ├── payment.routes.js           # /api/payments/*
│   │   ├── public.routes.js            # /api/verify/*
│   │   └── hq.routes.js                # /api/hq/*
│   └── app.js                          # Express app setup, middlewares, and route mounting
├── .env                                # Local secrets (NEVER committed to Git)
├── .env.example                        # Template of required environment variables
├── .gitignore                          # Ignores node_modules/ and .env
├── package.json                        # Dependencies and scripts
└── server.js                           # Server entry point
```

---

## 2. Isolation & AI Execution Rules (Anti-Conflict Protocol)

Follow these five rules strictly when executing phases one by one in Antigravity IDE:

1. **One Phase Per Session:** Never prompt the AI to build multiple phases at once. Complete, test, and commit Phase $N$ before starting Phase $N+1$.
2. **Additive Database Migrations Only:** Each phase only **adds** new models, enums, or optional (`?`) fields to `prisma/schema.prisma`. Never rename or delete columns created in earlier phases.
3. **Single Touchpoint in `src/app.js`:** Previous route and controller files are never refactored when adding a new phase. The only shared file modified per phase is `src/app.js` (to mount the new route prefix) and `prisma/schema.prisma`.
4. **Strict Layer Boundaries:**
   - **Routes** only define HTTP paths and attach middlewares/controllers.
   - **Controllers** validate input, call Prisma/services, and return standardized JSON responses.
   - **Services** handle external integrations (Pinata IPFS, Payment Gateway, Blockchain Smart Contract).
   - **Utils** contain pure, stateless functions (Hashing, Encryption, JWT, Khasra math).
5. **Database Ownership Rule:** Whenever `prisma/schema.prisma` is updated, run `npx prisma migrate dev --name <phase_name>` (or coordinate with the DB lead) and ensure all teammates run `npx prisma generate` after pulling.

---

## 3. Phased Backend Implementation Plan

### Phase 0: Core Boilerplate & Cloud Database Setup *(Completed Baseline)*

- **Objective:** Establish a working Express REST API connected to Neon Cloud PostgreSQL via Prisma v6.
- **Existing Files:** `server.js`, `src/app.js`, `src/config/db.js`, `prisma/schema.prisma` (with base `Role` enum and `User` model), `.env`, `.env.example`, `.gitignore`.
- **Verified Endpoints:** `GET /` (Live API Status Page) and `GET /api/health` (JSON DB health check).

---

### Phase 1: Authentication, RBAC, Citizen Google Sign-In & Forgot Password

#### Detailed Description
Implements the unified identity and access management layer for all three portals (`CITIZEN`, `REGISTRAR`, `HQ`). Standard email/password login works for all roles, while **Google Sign-In is strictly restricted to the Citizen portal** (preventing unauthorized self-registration as a Registrar or HQ admin). Includes a complete Forgot/Reset Password flow using time-limited hashed reset tokens/OTPs.

#### Packages & Environment Variables
- **Install:** `npm install bcryptjs jsonwebtoken google-auth-library nodemailer`
- **Add to `.env` & `.env.example`:**
  - `JWT_SECRET`
  - `JWT_EXPIRES_IN=7d`
  - `GOOGLE_CLIENT_ID`
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (with console-log fallback in development)

#### Database Changes (`prisma/schema.prisma`)
- **Modify `model User` (Additive Only):**
  - Make `password String?` optional (to support Google OAuth citizens who have no local password).
  - Add `googleId String? @unique`
  - Add `phone String?`
  - Add `resetPasswordToken String?`
  - Add `resetPasswordExpiry DateTime?`
  - Add `isActive Boolean @default(true)`
- **Migration Command:** `npx prisma migrate dev --name phase1_auth_rbac`

#### New Files to Create
| File Path | Responsibility |
| :--- | :--- |
| `src/utils/jwt.util.js` | Functions `signToken(payload)` and `verifyToken(token)` using `JWT_SECRET`. |
| `src/utils/email.util.js` | Sends password reset OTP/link via Nodemailer (logs token to terminal if SMTP is not configured). |
| `src/middlewares/auth.middleware.js` | `protect` middleware: extracts Bearer token, verifies JWT, fetches active user, attaches `req.user`. |
| `src/middlewares/role.middleware.js` | `authorizeRoles(...allowedRoles)` middleware: returns `403 Forbidden` if `req.user.role` is not permitted. |
| `src/middlewares/error.middleware.js` | Centralized Express error handler returning clean `{ status, message }` JSON. |
| `src/controllers/auth.controller.js` | Handlers for `signup`, `login`, `googleCitizenLogin`, `forgotPassword`, `resetPassword`, and `getMe`. |
| `src/routes/auth.routes.js` | Maps `/api/auth/*` endpoints to controllers and `protect` middleware. |

#### Existing Files to Modify
| File Path | Exact Type of Change |
| :--- | :--- |
| `prisma/schema.prisma` | Add optional auth/reset fields to `model User`. |
| `src/app.js` | Import and mount `app.use("/api/auth", authRoutes)` and attach `errorMiddleware` at the bottom. |
| `.env.example` | Append JWT, Google OAuth, and SMTP placeholder variables. |

#### API Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/signup` | Public | Registers a new `CITIZEN` with `bcryptjs` hashed password. |
| `POST` | `/api/auth/login` | Public | Authenticates `CITIZEN`, `REGISTRAR`, or `HQ` and returns JWT + user role. |
| `POST` | `/api/auth/google` | Public (Citizen Only) | Verifies Google ID token via `google-auth-library`. Creates/logs in user strictly as `CITIZEN`. Rejects with `403` if the email belongs to a `REGISTRAR` or `HQ` account. |
| `POST` | `/api/auth/forgot-password` | Public | Generates a 6-digit OTP or random token, stores SHA-256 hash + 15-min expiry in DB, emails user. |
| `POST` | `/api/auth/reset-password` | Public | Verifies token/OTP and expiry, hashes new password, clears reset fields. |
| `GET` | `/api/auth/me` | Protected (All Roles) | Returns the authenticated user's profile and role. |

#### Verification Checklist
- [ ] Citizen signup & login returns a valid JWT.
- [ ] Google Sign-In works for Citizen accounts and blocks Registrar/HQ emails.
- [ ] Forgot Password generates an expiring token and Reset Password updates the password.
- [ ] Accessing `/api/auth/me` without a token returns `401 Unauthorized`.

---

### Phase 2: Cryptography Engine & IPFS Document Storage Service

#### Detailed Description
Builds the core security and decentralized storage backbone used by both the Citizen and Registrar portals. Any uploaded file (Aadhaar, PAN, Khasra, Property Images, Witness Docs) is:
1. Uploaded to **IPFS (Pinata)** to obtain its content address (`CID`).
2. Encrypted using **AES-256-GCM** (two-way encryption with a 32-byte `.env` key) so the `CID` is never exposed in plaintext inside PostgreSQL, while still allowing authorized Registrars to decrypt and view it later.
3. Hashed using **SHA-256** (one-way cryptographic hash of the raw file buffer) to produce `docHash` for immutable Blockchain verification in Phase 6.

#### Packages & Environment Variables
- **Install:** `npm install multer` (Node's built-in `crypto` module is used for AES-256-GCM and SHA-256).
- **Add to `.env` & `.env.example`:**
  - `CID_ENCRYPTION_KEY` (64-character hex string representing 32 bytes)
  - `PINATA_JWT`
  - `PINATA_GATEWAY`

#### Database Changes (`prisma/schema.prisma`)
- **Add `enum DocumentType`:** `AADHAAR`, `PAN`, `KHASRA_DOC`, `PROPERTY_IMAGE`, `BUYER_IMAGE`, `CHATUR_SEEMA`, `WITNESS_DOC`, `GENERATED_KHASRA`.
- **Add `model Document`:**
  - `id String @id @default(uuid())`
  - `docType DocumentType`
  - `fileName String`
  - `mimeType String`
  - `encryptedCid String` (AES-256-GCM format: `iv:authTag:encryptedHex`)
  - `docHash String` (SHA-256 hex digest of raw file buffer)
  - `uploadedById String` (FK to `User`)
  - `appointmentId String?` (Nullable FK to be linked in Phase 3)
  - `createdAt DateTime @default(now())`
- **Migration Command:** `npx prisma migrate dev --name phase2_documents_crypto`

#### New Files to Create
| File Path | Responsibility |
| :--- | :--- |
| `src/utils/crypto.util.js` | Exports `encryptCID(cid)`, `decryptCID(encryptedString)`, and `generateSHA256(bufferOrString)`. |
| `src/middlewares/upload.middleware.js` | Configures `multer.memoryStorage()` with 5MB max file size and MIME filter (PDF, JPEG, PNG). |

#### Existing Files to Modify
| File Path | Exact Type of Change |
| :--- | :--- |
| `prisma/schema.prisma` | Add `enum DocumentType` and `model Document`. |
| `src/services/pinata.service.js` | Standardize `uploadBufferToIPFS(buffer, fileName)` and `buildGatewayUrl(cid)`. |
| `src/services/document.service.js` | Combine `pinata.service.js` + `crypto.util.js` + Prisma into `uploadAndSaveDocument()` and `getDecryptedDocument()`. |
| `.env.example` | Append `CID_ENCRYPTION_KEY`, `PINATA_JWT`, and `PINATA_GATEWAY`. |

#### Verification Checklist
- [ ] `encryptCID` followed by `decryptCID` returns the exact original IPFS CID.
- [ ] Uploading a sample PDF stores an encrypted string in `Document.encryptedCid` and a 64-char SHA-256 string in `Document.docHash`.

---

### Phase 3: Citizen Portal — Property Records, Appointment Booking & Document Submission

#### Detailed Description
Implements the Buyer/Seller dashboard workflow from your flowchart. Citizens can view their owned properties, book an offline Sub-Registrar appointment by providing Buyer details, Seller details, Property/Khasra details, Chatur Seema, transfer area (full or partial), and preferred appointment date & time, and upload all mandatory KYC and land documents. All appointment metadata is saved to PostgreSQL first so it immediately appears in the Registrar's incoming queue.

#### Database Changes (`prisma/schema.prisma`)
- **Add `enum AppointmentStatus`:** `PENDING`, `OFFLINE_VERIFIED`, `DOCS_VERIFIED`, `TRANSFER_INITIATED`, `KHASRA_GENERATED`, `PAYMENT_PENDING`, `PAID`, `COMPLETED`, `REJECTED`.
- **Add `model Property`:**
  - `id String @id @default(uuid())`
  - `khasraNumber String @unique`
  - `parentKhasra String?` (Populated when created via subdivision)
  - `ownerId String` (FK to `User`)
  - `totalArea Float` (e.g., in Bigha or Sq.Ft)
  - `areaUnit String @default("BIGHA")`
  - `district String`, `tehsil String`, `village String`
  - `chaturSeema Json` (`{ north, south, east, west }`)
  - `isActive Boolean @default(true)`
  - `createdAt DateTime @default(now())`
- **Add `model Appointment`:**
  - `id String @id @default(uuid())`
  - `buyerId String` (FK to `User`)
  - `sellerName String`, `sellerAadhaarLast4 String`, `sellerPhone String` (or `sellerId String?` FK to `User`)
  - `propertyId String` (FK to `Property`)
  - `registrarId String?` (Assigned when Registrar claims/processes it)
  - `appointmentDate DateTime`
  - `appointmentSlot String`
  - `transferArea Float`
  - `isPartialTransfer Boolean @default(false)`
  - `status AppointmentStatus @default(PENDING)`
  - `documents Document[]` (Relation to Phase 2 `Document` model)
  - `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`
- **Migration Command:** `npx prisma migrate dev --name phase3_citizen_appointments`

#### New Files to Create
| File Path | Responsibility |
| :--- | :--- |
| `src/controllers/citizen.controller.js` | Handlers for booking appointments, uploading appointment documents (via `document.service.js`), listing appointments, tracking status, and listing owned properties. |
| `src/routes/citizen.routes.js` | Mounts citizen routes protected by `protect` + `authorizeRoles("CITIZEN")`. |

#### Existing Files to Modify
| File Path | Exact Type of Change |
| :--- | :--- |
| `prisma/schema.prisma` | Add `enum AppointmentStatus`, `model Property`, `model Appointment`, and link `Document.appointmentId`. |
| `src/app.js` | Import and mount `app.use("/api/citizen", citizenRoutes)`. |

#### API Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/citizen/appointments` | `CITIZEN` | Books a new registry appointment with Buyer, Seller, Property, and Date/Time details. |
| `POST` | `/api/citizen/appointments/:id/documents` | `CITIZEN` | Uploads Aadhaar, PAN, Khasra, Property/Buyer images, Chatur Seema, and Witness docs via `document.service.js`. |
| `GET` | `/api/citizen/appointments` | `CITIZEN` | Lists all appointments booked by the logged-in citizen. |
| `GET` | `/api/citizen/appointments/:id` | `CITIZEN` | Fetches full status timeline and attached document metadata for a specific appointment. |
| `GET` | `/api/citizen/properties` | `CITIZEN` | Lists all active properties owned by the logged-in citizen. |

#### Verification Checklist
- [ ] A `CITIZEN` can book an appointment and upload multiple document types.
- [ ] A `REGISTRAR` token attempting to hit `/api/citizen/*` receives `403 Forbidden`.
- [ ] Partial transfer validation rejects `transferArea > property.totalArea`.

---

### Phase 4: Registrar Portal — Offline Validation, e-KYC, Signatures & Khasra Subdivision

#### Detailed Description
Implements the complete Sub-Registrar Office verification pipeline from your handwritten flowcharts:
1. **Fetch Queue:** Registrar views all incoming appointment requests from PostgreSQL.
2. **Offline Presence Check:** Confirms the individuals physically present at the office match the booked appointment.
3. **Identity Verification & e-KYC + Document Verification:** Decrypts `encryptedCid` values from PostgreSQL to inspect Aadhaar, PAN, Khasra, and Witness docs from IPFS.
4. **Transfer Initiation:** Captures live Buyer photo, Biometrics/Digital Signatures of Seller, Buyer, and Witnesses (*Gawah*), and verifies Land Images & *Chatur Seema* on the map.
5. **New Khasra Generation & Subdivision (*Bataankan*):**
   - **Full Transfer:** Prepares ownership transfer of the existing Khasra number.
   - **Partial Transfer:** Automatically generates the next child Khasra number (e.g., selling 2 Bigha out of 20 Bigha on Khasra `125` generates child Khasra `125/1` for the Buyer and leaves 18 Bigha on parent Khasra `125` for the Seller; similarly `25` $\rightarrow$ `25/1`), generates the new Khasra document record, and moves status to `PAYMENT_PENDING`.

#### Database Changes (`prisma/schema.prisma`)
- **Add `model VerificationLog`:**
  - `id String @id @default(uuid())`
  - `appointmentId String @unique` (FK to `Appointment`)
  - `registrarId String` (FK to `User`)
  - `offlinePresenceVerified Boolean @default(false)`
  - `ekycVerified Boolean @default(false)`
  - `docsVerified Boolean @default(false)`
  - `mapAndChaturSeemaVerified Boolean @default(false)`
  - `liveBuyerPhotoCid String?` (Encrypted CID)
  - `sellerSignatureHash String?`
  - `buyerSignatureHash String?`
  - `witnessSignatureHash String?`
  - `generatedKhasraNumber String?`
  - `remarks String?`
  - `verifiedAt DateTime @default(now())`
- **Migration Command:** `npx prisma migrate dev --name phase4_registrar_verification`

#### New Files to Create
| File Path | Responsibility |
| :--- | :--- |
| `src/utils/khasra.util.js` | Pure logic: `generateNextSubdivisionKhasra(parentKhasra, existingChildKhasras)` (e.g., `125` $\rightarrow$ `125/1`, `125/2`) and remaining area calculation. |
| `src/controllers/registrar.controller.js` | Handlers for fetching queue, decrypting documents, step-by-step verification, capturing signatures/photo, and generating new Khasra. |
| `src/routes/registrar.routes.js` | Mounts registrar routes protected by `protect` + `authorizeRoles("REGISTRAR")`. |

#### Existing Files to Modify
| File Path | Exact Type of Change |
| :--- | :--- |
| `prisma/schema.prisma` | Add `model VerificationLog` and link it to `Appointment`. |
| `src/app.js` | Import and mount `app.use("/api/registrar", registrarRoutes)`. |

#### API Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/registrar/appointments` | `REGISTRAR` | Fetches pending/in-progress registry appointments. |
| `GET` | `/api/registrar/appointments/:id/documents` | `REGISTRAR` | Decrypts IPFS CIDs via `document.service.js` and returns viewing URLs + SHA-256 hashes. |
| `PATCH` | `/api/registrar/appointments/:id/verify-identity` | `REGISTRAR` | Marks offline presence, e-KYC, and document verification complete. |
| `POST` | `/api/registrar/appointments/:id/initiate-transfer` | `REGISTRAR` | Uploads live buyer photo, saves Seller/Buyer/Witness digital signature hashes, marks map & Chatur Seema verified. |
| `POST` | `/api/registrar/appointments/:id/generate-khasra` | `REGISTRAR` | Runs `khasra.util.js` (if partial transfer), generates new Khasra record & doc, sets status to `PAYMENT_PENDING`. |
| `PATCH` | `/api/registrar/appointments/:id/reject` | `REGISTRAR` | Rejects appointment with mandatory `remarks`. |

#### Verification Checklist
- [ ] Registrar can decrypt and inspect Citizen documents.
- [ ] Partial transfer of Khasra `125` (2 Bigha out of 20 Bigha) cleanly computes `125/1` and `18` Bigha remaining.
- [ ] Status transitions strictly follow the state machine (`PENDING` $\rightarrow$ `OFFLINE_VERIFIED` $\rightarrow$ `DOCS_VERIFIED` $\rightarrow$ `TRANSFER_INITIATED` $\rightarrow$ `KHASRA_GENERATED` $\rightarrow$ `PAYMENT_PENDING`).

---

### Phase 5: Payment Gateway — Buyer Royalty to Government & Payment Hashing

#### Detailed Description
Implements the payment stage where the Buyer pays government royalty and stamp duty (via Razorpay/Stripe test mode or a structured simulated gateway for minor project demos). Upon successful payment verification, the backend generates a cryptographic **SHA-256 `paymentHash`** from the receipt payload and updates the appointment status to `PAID`, unlocking the Final Preview and Blockchain anchoring stage.

#### Packages & Environment Variables
- **Install:** `npm install razorpay` *(optional if using live test mode; otherwise uses built-in `crypto` for simulated gateway verification)*.
- **Add to `.env` & `.env.example`:**
  - `PAYMENT_MODE=SIMULATED` *(or `RAZORPAY`)*
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` *(if using Razorpay)*

#### Database Changes (`prisma/schema.prisma`)
- **Add `enum PaymentStatus`:** `INITIATED`, `SUCCESS`, `FAILED`.
- **Add `model Payment`:**
  - `id String @id @default(uuid())`
  - `appointmentId String @unique` (FK to `Appointment`)
  - `payerId String` (FK to `User`)
  - `royaltyAmountInr Float`
  - `gatewayOrderId String @unique`
  - `gatewayPaymentId String?`
  - `paymentHash String?` (SHA-256 hash of payment receipt to be anchored on-chain)
  - `status PaymentStatus @default(INITIATED)`
  - `paidAt DateTime?`
  - `createdAt DateTime @default(now())`
- **Migration Command:** `npx prisma migrate dev --name phase5_royalty_payments`

#### New Files to Create
| File Path | Responsibility |
| :--- | :--- |
| `src/services/payment.service.js` | Calculates stamp duty/royalty, creates payment order, verifies signature, and generates SHA-256 `paymentHash`. |
| `src/controllers/payment.controller.js` | Handlers for creating orders, verifying payments, and retrieving receipts. |
| `src/routes/payment.routes.js` | Mounts payment routes protected by `protect`. |

#### Existing Files to Modify
| File Path | Exact Type of Change |
| :--- | :--- |
| `prisma/schema.prisma` | Add `enum PaymentStatus`, `model Payment`, and link to `Appointment`. |
| `src/app.js` | Import and mount `app.use("/api/payments", paymentRoutes)`. |
| `.env.example` | Append payment mode / gateway keys. |

#### API Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/payments/create-order` | `CITIZEN`, `REGISTRAR` | Creates a royalty payment order for an appointment in `PAYMENT_PENDING` status. |
| `POST` | `/api/payments/verify` | `CITIZEN`, `REGISTRAR` | Verifies payment, generates `paymentHash`, saves receipt, updates appointment to `PAID`. |
| `GET` | `/api/payments/:appointmentId` | `CITIZEN`, `REGISTRAR`, `HQ` | Returns payment receipt, status, and `paymentHash`. |

#### Verification Checklist
- [ ] Payment cannot be initiated unless appointment status is `PAYMENT_PENDING`.
- [ ] Successful verification generates a 64-character SHA-256 `paymentHash` and updates status to `PAID`.

---

### Phase 6: Final Preview, Government Gas-Fee Relayer & Blockchain Smart Contract Anchoring

#### Detailed Description
Executes the final registry completion step from your architecture diagram:
1. **Final Detail Check Preview:** Aggregates Buyer, Seller, New Khasra, Verification Log, Documents, and Payment receipt for one last verification before writing to the immutable ledger.
2. **Government-Sponsored Gas Relayer:** Using the Government's crypto wallet (`GOV_WALLET_PRIVATE_KEY` in `.env`), the backend pays the blockchain gas fees and calls the deployed Solidity Smart Contract to anchor the `khasraNumber`, `docHash`, and `paymentHash`.
3. **Atomic Ownership Transfer:** Once the new block is mined and `txHash` is returned, PostgreSQL atomically saves the `BlockchainRecord`, transfers `Property.ownerId` (or creates the new subdivided child `Property` record), and marks the appointment `COMPLETED`.
4. **Public Verification:** Provides an open endpoint so anyone can enter a Khasra number and verify that the off-chain PostgreSQL/IPFS record matches the immutable on-chain Smart Contract hash.

#### Packages & Environment Variables
- **Install:** `npm install ethers`
- **Add to `.env` & `.env.example`:**
  - `BLOCKCHAIN_RPC_URL` (e.g., Sepolia / Polygon Amoy testnet RPC)
  - `SMART_CONTRACT_ADDRESS`
  - `GOV_WALLET_PRIVATE_KEY`

#### Database Changes (`prisma/schema.prisma`)
- **Add `model BlockchainRecord`:**
  - `id String @id @default(uuid())`
  - `appointmentId String @unique` (FK to `Appointment`)
  - `khasraNumber String`
  - `docHash String`
  - `paymentHash String`
  - `txHash String @unique`
  - `blockNumber Int`
  - `gasUsed String`
  - `anchoredAt DateTime @default(now())`
- **Migration Command:** `npx prisma migrate dev --name phase6_blockchain_anchoring`

#### New Files to Create
| File Path | Responsibility |
| :--- | :--- |
| `src/services/blockchain.service.js` | Connects via `ethers.JsonRpcProvider` + Government Relayer Wallet; exposes `anchorMutationOnChain()` and `verifyKhasraOnChain()`. |
| `src/controllers/public.controller.js` | Compares live PostgreSQL `docHash` against the Smart Contract's stored hash for tamper detection. |
| `src/routes/public.routes.js` | Public read-only verification routes (`/api/verify/*`). |

#### Existing Files to Modify
| File Path | Exact Type of Change |
| :--- | :--- |
| `prisma/schema.prisma` | Add `model BlockchainRecord` and link to `Appointment`. |
| `src/controllers/registrar.controller.js` | Append `getFinalPreview` and `finalizeRegistryOnChain` handlers. |
| `src/routes/registrar.routes.js` | Append `GET /appointments/:id/final-preview` and `POST /appointments/:id/finalize`. |
| `src/app.js` | Import and mount `app.use("/api/verify", publicRoutes)`. |
| `.env.example` | Append RPC URL, contract address, and relayer wallet key placeholders. |

#### API Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/registrar/appointments/:id/final-preview` | `REGISTRAR` | Returns complete consolidated summary before on-chain commit. |
| `POST` | `/api/registrar/appointments/:id/finalize` | `REGISTRAR` | Relays gas fee via Gov wallet, anchors `docHash` + `paymentHash` on Smart Contract, updates `Property` ownership, marks `COMPLETED`. |
| `GET` | `/api/verify/:khasraNumber` | Public | Verifies land authenticity by matching Postgres hash against Smart Contract hash. |

#### Verification Checklist
- [ ] Finalize endpoint rejects any appointment whose status is not `PAID`.
- [ ] On-chain transaction returns a valid `txHash` and `blockNumber` stored in `BlockchainRecord`.
- [ ] Public `/api/verify/:khasraNumber` returns `verified: true` for intact records and flags tampering if hashes mismatch.

---

### Phase 7: HQ State Dashboard — Oversight, Analytics & Registrar Management

#### Detailed Description
Provides state-level Headquarters (`HQ`) administrators with macro-level governance over the entire registry ecosystem: state-wide mutation metrics, total government royalty revenue collected, registrar performance tracking, secure onboarding of new `REGISTRAR` accounts (since Registrars cannot self-register via Google), and a paginated audit trail of all verification and blockchain events.

#### Database Changes (`prisma/schema.prisma`)
- **No schema changes required** — Phase 7 queries and aggregates the models established in Phases 1–6.

#### New Files to Create
| File Path | Responsibility |
| :--- | :--- |
| `src/controllers/hq.controller.js` | Prisma aggregation queries (`count`, `sum`, `groupBy`), registrar account creation/deactivation, and audit log pagination. |
| `src/routes/hq.routes.js` | Mounts HQ routes protected by `protect` + `authorizeRoles("HQ")`. |

#### Existing Files to Modify
| File Path | Exact Type of Change |
| :--- | :--- |
| `src/app.js` | Import and mount `app.use("/api/hq", hqRoutes)`. |

#### API Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/hq/stats` | `HQ` | Returns total completed mutations, pending appointments, total INR royalty collected, and on-chain anchored count. |
| `GET` | `/api/hq/registrars` | `HQ` | Lists all registrars with their processed/rejected appointment counts. |
| `POST` | `/api/hq/registrars` | `HQ` | Creates a new `REGISTRAR` account with hashed temporary password. |
| `PATCH` | `/api/hq/registrars/:id/status` | `HQ` | Activates or suspends a registrar account (`isActive`). |
| `GET` | `/api/hq/audit-logs` | `HQ` | Paginated feed of `VerificationLog` and `BlockchainRecord` entries across the state. |

#### Verification Checklist
- [ ] Only `HQ` tokens can access `/api/hq/*` (`CITIZEN` and `REGISTRAR` receive `403`).
- [ ] HQ can onboard a new `REGISTRAR`, who can then immediately log in via `/api/auth/login`.

---

## 4. Phase Impact & File Matrix (Quick Reference)

| Phase | Core Feature | New Files Created | Existing Files Modified |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Auth, RBAC, Citizen Google OAuth, Forgot Password | `jwt.util.js`, `email.util.js`, `auth.middleware.js`, `role.middleware.js`, `error.middleware.js`, `auth.controller.js`, `auth.routes.js` | `schema.prisma`, `app.js`, `.env.example`, `package.json` |
| **Phase 2** | AES-256-GCM + SHA-256 + IPFS Engine | `crypto.util.js`, `upload.middleware.js` | `schema.prisma`, `pinata.service.js`, `document.service.js`, `.env.example` |
| **Phase 3** | Citizen Appointments & Doc Uploads | `citizen.controller.js`, `citizen.routes.js` | `schema.prisma`, `app.js` |
| **Phase 4** | Registrar Validation, e-KYC & Khasra Subdivision | `khasra.util.js`, `registrar.controller.js`, `registrar.routes.js` | `schema.prisma`, `app.js` |
| **Phase 5** | Royalty Payment Gateway & Payment Hash | `payment.service.js`, `payment.controller.js`, `payment.routes.js` | `schema.prisma`, `app.js`, `.env.example` |
| **Phase 6** | Final Preview, Gov Gas Relayer & Blockchain | `blockchain.service.js`, `public.controller.js`, `public.routes.js` | `schema.prisma`, `registrar.controller.js`, `registrar.routes.js`, `app.js`, `.env.example` |
| **Phase 7** | HQ State Dashboard & Audit Oversight | `hq.controller.js`, `hq.routes.js` | `app.js` |

---

## 5. How to Execute Each Phase in Antigravity IDE

Whenever you are ready to build a phase, paste this exact prompt template into Antigravity IDE (replacing `<X>` with the phase number):

> "Work strictly inside `Backend/`. Read `project_docs/Backend_Roadmap.md` and implement **Phase `<X>`** only. Follow the exact folder structure, additive Prisma schema changes, and isolation rules listed for Phase `<X>`. Do not modify code from previous phases except the explicitly listed touchpoints (`src/app.js`, `prisma/schema.prisma`, `.env.example`). Do not implement any future phases."