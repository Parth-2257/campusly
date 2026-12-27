-- AlterEnum
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SECURITY';

-- AlterEnum
ALTER TYPE "ComplaintCategory" ADD VALUE IF NOT EXISTS 'PLUMBING';
ALTER TYPE "ComplaintCategory" ADD VALUE IF NOT EXISTS 'FURNITURE';
ALTER TYPE "ComplaintCategory" ADD VALUE IF NOT EXISTS 'INTERNET';
ALTER TYPE "ComplaintCategory" ADD VALUE IF NOT EXISTS 'MESS';

-- AlterEnum
ALTER TYPE "ComplaintStatus" ADD VALUE IF NOT EXISTS 'SUBMITTED';
ALTER TYPE "ComplaintStatus" ADD VALUE IF NOT EXISTS 'CLOSED';

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "RoomApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OutpassType" AS ENUM ('DAY_OUTING', 'LATE_NIGHT', 'OVERNIGHT');

-- CreateEnum
CREATE TYPE "ParentConfirmStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'CONFIRMED', 'DECLINED');

-- CreateEnum
CREATE TYPE "MealType" AS ENUM ('BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER');

-- AlterTable: User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "gender" "Gender";

-- AlterTable: Hostel
ALTER TABLE "Hostel" ADD COLUMN IF NOT EXISTS "address" TEXT;

-- CreateTable: HostelBlock
CREATE TABLE "HostelBlock" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,

    CONSTRAINT "HostelBlock_pkey" PRIMARY KEY ("id")
);

-- AlterTable: HostelFloor
ALTER TABLE "HostelFloor" ADD COLUMN IF NOT EXISTS "blockId" TEXT;

-- AlterTable: HostelRoom
ALTER TABLE "HostelRoom"
  ADD COLUMN IF NOT EXISTS "blockId" TEXT,
  ADD COLUMN IF NOT EXISTS "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "fee" INTEGER;

-- AlterTable: HostelAllocation
ALTER TABLE "HostelAllocation"
  ADD COLUMN IF NOT EXISTS "clearanceChecklist" JSONB,
  ADD COLUMN IF NOT EXISTS "checkoutNote" TEXT;

-- CreateTable: HostelApplication
CREATE TABLE "HostelApplication" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "preferredHostelId" TEXT,
    "preferredRoomType" TEXT,
    "notes" TEXT,
    "status" "RoomApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "allocatedRoomId" TEXT,
    "reviewReason" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HostelApplication_pkey" PRIMARY KEY ("id")
);

-- AlterTable: HostelComplaint
ALTER TABLE "HostelComplaint"
  ADD COLUMN IF NOT EXISTS "photoKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "assignedToId" TEXT,
  ADD COLUMN IF NOT EXISTS "assignedToName" TEXT,
  ADD COLUMN IF NOT EXISTS "expectedCompletionDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "resolvedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "closedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reopenCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "reopenedAt" TIMESTAMP(3);

-- CreateTable: HostelComplaintTimeline
CREATE TABLE "HostelComplaintTimeline" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "actorId" TEXT,
    "fromStatus" "ComplaintStatus",
    "toStatus" "ComplaintStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HostelComplaintTimeline_pkey" PRIMARY KEY ("id")
);

-- AlterTable: HostelOutpass
ALTER TABLE "HostelOutpass"
  ADD COLUMN IF NOT EXISTS "type" "OutpassType" NOT NULL DEFAULT 'DAY_OUTING',
  ADD COLUMN IF NOT EXISTS "destination" TEXT,
  ADD COLUMN IF NOT EXISTS "emergencyContact" TEXT,
  ADD COLUMN IF NOT EXISTS "parentContact" TEXT,
  ADD COLUMN IF NOT EXISTS "parentConfirmStatus" "ParentConfirmStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS "parentConfirmCode" TEXT,
  ADD COLUMN IF NOT EXISTS "parentConfirmedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "qrNonce" TEXT,
  ADD COLUMN IF NOT EXISTS "actualExitAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "actualEntryAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "exitScannedById" TEXT,
  ADD COLUMN IF NOT EXISTS "entryScannedById" TEXT,
  ADD COLUMN IF NOT EXISTS "isLateReturn" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "lateMinutes" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lateNotifiedAt" TIMESTAMP(3);

-- CreateTable: HostelOutpassScanLog
CREATE TABLE "HostelOutpassScanLog" (
    "id" TEXT NOT NULL,
    "outpassId" TEXT NOT NULL,
    "scannedById" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "scannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isLate" BOOLEAN NOT NULL DEFAULT false,
    "lateMinutes" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,

    CONSTRAINT "HostelOutpassScanLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable: HostelMealSkip
CREATE TABLE "HostelMealSkip" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "mealDate" TIMESTAMP(3) NOT NULL,
    "mealType" "MealType" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HostelMealSkip_pkey" PRIMARY KEY ("id")
);

-- CreateTable: HostelMealRating
CREATE TABLE "HostelMealRating" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "mealDate" TIMESTAMP(3) NOT NULL,
    "mealType" "MealType" NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HostelMealRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable: HostelFoodQualityIssue
CREATE TABLE "HostelFoodQualityIssue" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "mealDate" TIMESTAMP(3) NOT NULL,
    "mealType" "MealType" NOT NULL,
    "description" TEXT NOT NULL,
    "photoKey" TEXT,
    "photoName" TEXT,
    "photoMimeType" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "wardenNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HostelFoodQualityIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Hostel_type_idx" ON "Hostel"("type");
CREATE INDEX IF NOT EXISTS "Hostel_wardenId_idx" ON "Hostel"("wardenId");
CREATE UNIQUE INDEX IF NOT EXISTS "HostelBlock_hostelId_name_key" ON "HostelBlock"("hostelId", "name");
CREATE INDEX IF NOT EXISTS "HostelBlock_hostelId_idx" ON "HostelBlock"("hostelId");
CREATE INDEX IF NOT EXISTS "HostelFloor_blockId_idx" ON "HostelFloor"("blockId");
CREATE INDEX IF NOT EXISTS "HostelRoom_blockId_status_idx" ON "HostelRoom"("blockId", "status");
CREATE INDEX IF NOT EXISTS "HostelAllocation_hostelId_isActive_idx" ON "HostelAllocation"("hostelId", "isActive");
CREATE INDEX IF NOT EXISTS "HostelApplication_studentId_status_idx" ON "HostelApplication"("studentId", "status");
CREATE INDEX IF NOT EXISTS "HostelApplication_preferredHostelId_status_idx" ON "HostelApplication"("preferredHostelId", "status");
CREATE INDEX IF NOT EXISTS "HostelApplication_status_createdAt_idx" ON "HostelApplication"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "HostelComplaint_hostelId_status_idx" ON "HostelComplaint"("hostelId", "status");
CREATE INDEX IF NOT EXISTS "HostelComplaint_category_status_idx" ON "HostelComplaint"("category", "status");
CREATE INDEX IF NOT EXISTS "HostelComplaint_expectedCompletionDate_status_idx" ON "HostelComplaint"("expectedCompletionDate", "status");
CREATE INDEX IF NOT EXISTS "HostelComplaintTimeline_complaintId_createdAt_idx" ON "HostelComplaintTimeline"("complaintId", "createdAt");
CREATE INDEX IF NOT EXISTS "HostelOutpass_hostelId_status_idx" ON "HostelOutpass"("hostelId", "status");
CREATE INDEX IF NOT EXISTS "HostelOutpass_fromDate_toDate_idx" ON "HostelOutpass"("fromDate", "toDate");
CREATE INDEX IF NOT EXISTS "HostelOutpass_isLateReturn_actualEntryAt_idx" ON "HostelOutpass"("isLateReturn", "actualEntryAt");
CREATE INDEX IF NOT EXISTS "HostelOutpassScanLog_outpassId_scannedAt_idx" ON "HostelOutpassScanLog"("outpassId", "scannedAt");
CREATE INDEX IF NOT EXISTS "HostelOutpassScanLog_scannedById_scannedAt_idx" ON "HostelOutpassScanLog"("scannedById", "scannedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "HostelMealSkip_studentId_mealDate_mealType_key" ON "HostelMealSkip"("studentId", "mealDate", "mealType");
CREATE INDEX IF NOT EXISTS "HostelMealSkip_hostelId_mealDate_mealType_idx" ON "HostelMealSkip"("hostelId", "mealDate", "mealType");
CREATE INDEX IF NOT EXISTS "HostelMealSkip_studentId_mealDate_idx" ON "HostelMealSkip"("studentId", "mealDate");
CREATE UNIQUE INDEX IF NOT EXISTS "HostelMealRating_studentId_mealDate_mealType_key" ON "HostelMealRating"("studentId", "mealDate", "mealType");
CREATE INDEX IF NOT EXISTS "HostelMealRating_hostelId_mealDate_mealType_idx" ON "HostelMealRating"("hostelId", "mealDate", "mealType");
CREATE INDEX IF NOT EXISTS "HostelFoodQualityIssue_hostelId_status_createdAt_idx" ON "HostelFoodQualityIssue"("hostelId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "HostelFoodQualityIssue_studentId_createdAt_idx" ON "HostelFoodQualityIssue"("studentId", "createdAt");

-- AddForeignKey
ALTER TABLE "HostelBlock" ADD CONSTRAINT "HostelBlock_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelFloor" ADD CONSTRAINT "HostelFloor_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "HostelBlock"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelRoom" ADD CONSTRAINT "HostelRoom_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "HostelBlock"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelApplication" ADD CONSTRAINT "HostelApplication_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelApplication" ADD CONSTRAINT "HostelApplication_preferredHostelId_fkey" FOREIGN KEY ("preferredHostelId") REFERENCES "Hostel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelApplication" ADD CONSTRAINT "HostelApplication_allocatedRoomId_fkey" FOREIGN KEY ("allocatedRoomId") REFERENCES "HostelRoom"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelApplication" ADD CONSTRAINT "HostelApplication_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelComplaint" ADD CONSTRAINT "HostelComplaint_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelComplaintTimeline" ADD CONSTRAINT "HostelComplaintTimeline_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "HostelComplaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelComplaintTimeline" ADD CONSTRAINT "HostelComplaintTimeline_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelOutpass" ADD CONSTRAINT "HostelOutpass_exitScannedById_fkey" FOREIGN KEY ("exitScannedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelOutpass" ADD CONSTRAINT "HostelOutpass_entryScannedById_fkey" FOREIGN KEY ("entryScannedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HostelOutpassScanLog" ADD CONSTRAINT "HostelOutpassScanLog_outpassId_fkey" FOREIGN KEY ("outpassId") REFERENCES "HostelOutpass"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelOutpassScanLog" ADD CONSTRAINT "HostelOutpassScanLog_scannedById_fkey" FOREIGN KEY ("scannedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelMealSkip" ADD CONSTRAINT "HostelMealSkip_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelMealSkip" ADD CONSTRAINT "HostelMealSkip_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelMealRating" ADD CONSTRAINT "HostelMealRating_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelMealRating" ADD CONSTRAINT "HostelMealRating_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelFoodQualityIssue" ADD CONSTRAINT "HostelFoodQualityIssue_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HostelFoodQualityIssue" ADD CONSTRAINT "HostelFoodQualityIssue_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
