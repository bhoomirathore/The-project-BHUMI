# Project B.H.U.M.I. — Coding Agent & Engineering Rules (v2.0)

**Project:** B.H.U.M.I. (Blockchain-Hosted Unified Mutation Infrastructure)  
**Version:** 2.0 (Strict Agent Guardrails & Blast-Radius Control)  
**Applies To:** All AI Coding Agents (Antigravity, Cursor, Copilot, etc.) and Team Developers  
**Status:** Mandatory & Locked

---

## 1. Mandatory Plan-Before-Edit Protocol (HARD GATE)

Before creating, modifying, or deleting **any** file, the AI agent **MUST** output a short Execution Plan and **WAIT for explicit human approval (`"Proceed"`)**:

1. **Active Phase / Task:** State the exact phase from `project_docs/Backend_Roadmap.md` or frontend task.
2. **Exact File List:** List every file to be **CREATED** and every existing file to be **MODIFIED**.
3. **Blast-Radius Limit:** If a single task requires touching **more than 8 files** or deleting any existing file, **STOP immediately** and ask the Team Lead for confirmation.
4. **No Autonomous Debugging Loops:** If a command or test fails, diagnose the exact error and make the smallest targeted fix. **NEVER** enter a loop of editing unrelated files to fix pre-existing warnings or errors.

---

## 2. Exact Repository & Directory Locks

Respect the exact case-sensitive folder structure of `The-project-BHUMI`:

```text
The-project-BHUMI/
├── Backend/          # Node.js + Express + Prisma (v6) REST API (Capital 'B')
├── frontend/         # React + Vite + Tailwind CSS client
├── project_docs/     # Authoritative documentation
├── .gitignore
└── README.md
```

### Hard Directory Boundaries
* **Backend Tasks:** `frontend/` is **100% READ-ONLY**. Never modify, format, or delete any file inside `frontend/` during a backend task.
* **Frontend Tasks:** `Backend/` is **100% READ-ONLY**. Never modify routes, controllers, or `prisma/schema.prisma` during a frontend task.
* **No Duplicate Root Folders:** Never create lowercase `backend/`, `docs/`, `server/`, or `storage/` folders.

---

## 3. Authoritative Project Documents

Read only the documents that exist in `project_docs/` before making decisions:

* `project_docs/PRD.md` — Product requirements & MVP scope
* `project_docs/Architecture.md` — System architecture & tech stack
* `project_docs/Database_Design.md` — Schema & entity relationships
* `project_docs/Design.md` — UI/UX tokens & frontend design rules
* `project_docs/Backend_Roadmap.md` — Exact phase-by-phase backend blueprint & file matrix
* `project_docs/Rules.md` — This contract

**Rule:** Never invent missing documents. If two documents conflict, **STOP** and ask the Team Lead.

---

## 4. Locked Tech Stack & Version Pins

Do **NOT** introduce unapproved libraries, frameworks, or experimental versions.

| Layer | Locked Technology | Strictly Forbidden |
| :--- | :--- | :--- |
| **Backend** | Node.js, Express.js (Pure JSON REST API) | EJS / Pug / view engines, NestJS, Fastify |
| **Database** | Neon Cloud PostgreSQL + **Prisma v6 (`@prisma/client@6`, `prisma@6`)** | MongoDB, Supabase, Firebase, **Prisma v7 / v8 / `@latest`** |
| **Frontend** | React (`.jsx`), Vite, Tailwind CSS | MUI, Chakra UI, Bootstrap, Next.js |
| **Storage** | IPFS via Pinata (`pinata.service.js`) | Storing raw PDFs/images in Postgres or on-chain |
| **Crypto** | **AES-256-GCM** (two-way CID encryption) + **SHA-256** (one-way `docHash` / `paymentHash`) | Using SHA-256 to hide CIDs; using JWT to "encrypt" CIDs |
| **Auth** | `bcryptjs` + JWT (`jsonwebtoken`) + Google OAuth (`google-auth-library`) | Clerk, Auth0, Firebase Auth |
| **Blockchain** | Solidity (EVM) + `ethers.js` (Gov Relayer Wallet) | Citizen MetaMask prompts, client-side private keys |

---

## 5. Role-Based Access Control (RBAC) & Auth Rules

The system uses **three exact roles** defined in `prisma/schema.prisma`:

```prisma
enum Role {
  CITIZEN
  REGISTRAR
  HQ
}
```

1. **Google Sign-In Restriction:** Google OAuth (`/api/auth/google`) is **strictly restricted to `CITIZEN` accounts**. If an email belongs to a `REGISTRAR` or `HQ` account, reject with `403 Forbidden`.
2. **No Self-Signup for Officials:** `REGISTRAR` accounts are provisioned only by `HQ` (or seeded securely).
3. **Server-Side Enforcement:** Every protected route must use `auth.middleware.js` (`protect`) and `role.middleware.js` (`authorizeRoles(...)`). Never trust a role sent from the frontend body.
4. **No Auth Bypass:** Never disable or comment out authentication middleware for testing convenience.

---

## 6. Database & Prisma Safety Rules (Shared Neon DB)

Because the entire team shares a live **Neon Cloud PostgreSQL** instance:

1. **Strictly BANNED Commands:** NEVER run any of the following:
   * `npx prisma migrate reset`
   * `npx prisma db push --force-reset`
   * `npm install prisma@latest` or `npx prisma@latest`
2. **Additive Schema Changes Only:** Only add new models, enums, or optional (`?`) fields. Never drop or rename existing tables/columns without explicit Team Lead + DB Lead approval.
3. **Single Migration Owner:** Only the **Database Lead (Bhoomi)** (or Team Lead when explicitly coordinating a phase) runs `npx prisma migrate dev --name <phase_name>`.
4. **Teammate Sync Command:** After `git pull`, all other developers and agents run **only** `npx prisma generate` (never `migrate dev`).
5. **No Manual SQL Edits:** Never create or alter tables manually in the Neon SQL Editor.

---

## 7. Cryptography, Document & Privacy Boundaries

1. **Off-Chain Sensitive Data:** Aadhaar, PAN, KYC details, personal phone/email, and raw files must **NEVER** be written to the blockchain.
2. **Exact Document Pipeline:**
   `File Upload (Multer Memory)` → `Upload Buffer to IPFS (Pinata)` → `Encrypt CID with AES-256-GCM` → `Hash Exact Raw Buffer with SHA-256` → `Save encryptedCid + docHash in Postgres`.
3. **No Plaintext CIDs in Postgres:** Always store `encryptedCid` (`iv:authTag:encryptedHex`). Decrypt only server-side for authorized `REGISTRAR` / `HQ` / owning `CITIZEN` requests.
4. **Minimum Public Exposure:** Public verification (`/api/verify/:khasraNumber`) returns only verification status, Khasra metadata, and on-chain hash match—never Aadhaar, PAN, or private KYC links.

---

## 8. Blockchain & Payment Separation Rules

1. **Government-Sponsored Gas Only:** Citizens pay government royalty/stamp duty in INR via the Payment Gateway (Phase 5). The Government Relayer Wallet (`GOV_WALLET_PRIVATE_KEY` in `Backend/.env`) pays blockchain gas fees (Phase 6). Citizens never need MetaMask or crypto.
2. **Zero Key Exposure:** Private keys, `JWT_SECRET`, `CID_ENCRYPTION_KEY`, `DATABASE_URL`, and `PINATA_JWT` are strictly backend-only. Never place them in `frontend/`, `VITE_*`, source code, or Git.
3. **Submission ≠ Confirmation:** Never mark a land mutation `COMPLETED` when a transaction is merely submitted. Wait for on-chain confirmation (`tx.wait()`), store `txHash` + `blockNumber` in `BlockchainRecord`, and atomically update `Property` ownership.
4. **Idempotent Processing:** Prevent duplicate mutations by enforcing unique `appointmentId` and `txHash` constraints.

---

## 9. Backend Architecture & Phased Execution Discipline

Follow the exact layering defined in `project_docs/Backend_Roadmap.md`:

```text
Route (URL + Middlewares) → Controller (Validation + HTTP) → Service (IPFS / Payment / Blockchain) → Prisma / Utils
```

1. **One Phase at a Time:** Implement only the active phase requested. Do not pre-build future phases.
2. **Minimal Touchpoints:** Keep previous controllers and routes untouched. Only append new route mounts in `Backend/src/app.js` and additive models in `Backend/prisma/schema.prisma`.
3. **Preserve Business Sequence:** Never skip required stages (`PENDING` → `OFFLINE_VERIFIED` → `DOCS_VERIFIED` → `TRANSFER_INITIATED` → `KHASRA_GENERATED` → `PAYMENT_PENDING` → `PAID` → `COMPLETED`).

---

## 10. Git, Branching & Commit Rules

1. **No Direct Pushes to `main`:** All work must happen on a dedicated feature branch (e.g., `feat/phase-1-auth`, `fix/citizen-upload`) and merge only via a reviewed Pull Request.
2. **Pre-Commit Inspection:** Before committing, run `git status` and `git diff --stat` to verify:
   * No `.env` or `node_modules/` files are staged.
   * No unintended files in `frontend/` (for backend PRs) or `Backend/` (for frontend PRs) were modified.
3. **No Destructive Git Commands:** Never run `git push --force`, `git reset --hard`, or rewrite shared commit history without explicit Team Lead approval.

---

## 11. Mandatory Stop Conditions

The AI agent **MUST STOP** and ask for human input if:

* More than **8 files** need to be modified in a single task.
* A task appears to require touching both `Backend/` and `frontend/` simultaneously.
* A new npm package outside `Backend_Roadmap.md` is needed.
* A Prisma migration requires dropping or altering existing data.
* Any secret, private key, or `.env` file would be exposed or overwritten.
* Requirements between `PRD.md`, `Architecture.md`, and `Backend_Roadmap.md` conflict.