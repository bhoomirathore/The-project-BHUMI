-- CreateEnum
CREATE TYPE "RegistryDocumentStatus" AS ENUM ('DRAFT', 'FINAL');

-- CreateEnum
CREATE TYPE "StageAction" AS ENUM ('COMPLETED', 'RETURNED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DocumentType" ADD VALUE 'BUYER_PHOTO';
ALTER TYPE "DocumentType" ADD VALUE 'SELLER_PHOTO';
ALTER TYPE "DocumentType" ADD VALUE 'BUYER_SIGNATURE';
ALTER TYPE "DocumentType" ADD VALUE 'SELLER_SIGNATURE';
ALTER TYPE "DocumentType" ADD VALUE 'WITNESS1_SIGNATURE';
ALTER TYPE "DocumentType" ADD VALUE 'WITNESS2_SIGNATURE';

-- AlterEnum
ALTER TYPE "PropertyStatus" ADD VALUE 'UNREGISTERED';

-- DropForeignKey
ALTER TABLE "Property" DROP CONSTRAINT "Property_currentOwnerId_fkey";

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "currentStage" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "finalApprovedAt" TIMESTAMP(3),
ADD COLUMN     "finalApprovedById" TEXT,
ADD COLUMN     "paymentConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "paymentConfirmedById" TEXT;

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "areaHectares" DECIMAL(10,4),
ADD COLUMN     "areaSqM" DECIMAL(12,2),
ADD COLUMN     "geometry" JSONB,
ADD COLUMN     "plotNumber" TEXT,
ALTER COLUMN "currentOwnerId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ownerRef" TEXT,
ADD COLUMN     "username" TEXT;

-- AlterTable
ALTER TABLE "VerificationLog" ADD COLUMN     "liveSellerPhotoCid" TEXT,
ADD COLUMN     "witness2SignatureHash" TEXT;

-- CreateTable
CREATE TABLE "RegistryDocument" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "status" "RegistryDocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "fileName" TEXT NOT NULL,
    "storageReference" TEXT NOT NULL,
    "sha256" VARCHAR(66) NOT NULL,
    "generatedById" TEXT,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizedAt" TIMESTAMP(3),
    "isStale" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RegistryDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageEvent" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "stage" INTEGER NOT NULL,
    "action" "StageAction" NOT NULL,
    "actorId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RegistryDocument_appointmentId_key" ON "RegistryDocument"("appointmentId");

-- CreateIndex
CREATE INDEX "StageEvent_appointmentId_createdAt_idx" ON "StageEvent"("appointmentId", "createdAt");

-- CreateIndex
CREATE INDEX "Appointment_currentStage_idx" ON "Appointment"("currentStage");

-- CreateIndex
CREATE UNIQUE INDEX "Property_plotNumber_key" ON "Property"("plotNumber");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_ownerRef_key" ON "User"("ownerRef");

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_currentOwnerId_fkey" FOREIGN KEY ("currentOwnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistryDocument" ADD CONSTRAINT "RegistryDocument_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageEvent" ADD CONSTRAINT "StageEvent_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
