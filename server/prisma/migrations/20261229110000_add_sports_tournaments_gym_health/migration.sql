-- CreateEnum
CREATE TYPE "SportFacilityType" AS ENUM ('BADMINTON', 'BASKETBALL', 'CRICKET', 'FOOTBALL', 'TABLE_TENNIS', 'SWIMMING', 'INDOOR_GAMES', 'OTHER');

-- CreateEnum
CREATE TYPE "SportsBookingStatus" AS ENUM ('BOOKED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW', 'COMPLETED');

-- CreateEnum
CREATE TYPE "EquipmentCondition" AS ENUM ('GOOD', 'FAIR', 'DAMAGED', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "EquipmentLoanStatus" AS ENUM ('RESERVED', 'ISSUED', 'RETURNED', 'CANCELLED', 'OVERDUE');

-- CreateEnum
CREATE TYPE "TournamentFormat" AS ENUM ('KNOCKOUT', 'ROUND_ROBIN');

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('DRAFT', 'REGISTRATION_OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TeamRegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('SCHEDULED', 'LIVE', 'COMPLETED', 'WALKOVER');

-- CreateEnum
CREATE TYPE "GymMembershipStatus" AS ENUM ('PENDING', 'ACTIVE', 'EXPIRED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GymSlotBookingStatus" AS ENUM ('BOOKED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "SymptomCategory" AS ENUM ('GENERAL', 'FEVER_COLD', 'INJURY', 'STOMACH', 'RESPIRATORY', 'SKIN', 'DENTAL', 'EYE', 'MENTAL_WELLBEING', 'FOLLOW_UP', 'OTHER');

-- CreateEnum
CREATE TYPE "HealthAppointmentStatus" AS ENUM ('BOOKED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "HealthAwarenessType" AS ENUM ('TIP', 'VACCINATION_DRIVE', 'HEALTH_CAMP', 'ALERT');

-- CreateEnum
CREATE TYPE "MedicalRecordAuditAction" AS ENUM ('VIEW', 'CREATE', 'UPDATE', 'CERTIFICATE_ISSUE', 'CERTIFICATE_VIEW', 'PROFILE_VIEW');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Role" ADD VALUE 'SPORTS_STAFF';
ALTER TYPE "Role" ADD VALUE 'DOCTOR';

-- CreateTable
CREATE TABLE "SportsFacility" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sportType" "SportFacilityType" NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "rules" TEXT,
    "photoUrl" TEXT,
    "photoName" TEXT,
    "photoMimeType" TEXT,
    "openTime" TEXT NOT NULL DEFAULT '06:00',
    "closeTime" TEXT NOT NULL DEFAULT '22:00',
    "slotDurationMinutes" INTEGER NOT NULL DEFAULT 60,
    "capacityPerSlot" INTEGER NOT NULL DEFAULT 4,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SportsFacility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SportsFacilityBlock" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SportsFacilityBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SportsBooking" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingDate" TIMESTAMP(3) NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "status" "SportsBookingStatus" NOT NULL DEFAULT 'BOOKED',
    "isGroup" BOOLEAN NOT NULL DEFAULT false,
    "partySize" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "checkInNonce" TEXT NOT NULL,
    "checkedInAt" TIMESTAMP(3),
    "checkedInById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "noShowMarkedAt" TIMESTAMP(3),
    "noShowMarkedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SportsBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SportsBookingMember" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SportsBookingMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SportsRestriction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "noShowCount" INTEGER NOT NULL DEFAULT 0,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SportsRestriction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SportsEquipment" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "photoUrl" TEXT,
    "totalQuantity" INTEGER NOT NULL,
    "availableQuantity" INTEGER NOT NULL,
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'GOOD',
    "defaultLoanHours" INTEGER NOT NULL DEFAULT 2,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SportsEquipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentLoan" (
    "id" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "status" "EquipmentLoanStatus" NOT NULL DEFAULT 'RESERVED',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "issuedAt" TIMESTAMP(3),
    "issuedById" TEXT,
    "returnedAt" TIMESTAMP(3),
    "returnedById" TEXT,
    "notes" TEXT,
    "overdueNotifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EquipmentLoan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tournament" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sportType" "SportFacilityType" NOT NULL,
    "format" "TournamentFormat" NOT NULL DEFAULT 'KNOCKOUT',
    "status" "TournamentStatus" NOT NULL DEFAULT 'REGISTRATION_OPEN',
    "description" TEXT,
    "rules" TEXT,
    "prizes" TEXT,
    "venue" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "registrationDeadline" TIMESTAMP(3) NOT NULL,
    "teamSizeMin" INTEGER NOT NULL DEFAULT 1,
    "teamSizeMax" INTEGER NOT NULL DEFAULT 11,
    "maxTeams" INTEGER NOT NULL DEFAULT 16,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentTeam" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "captainId" TEXT NOT NULL,
    "registrationStatus" "TeamRegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "seed" INTEGER,
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentTeam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentTeamMember" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "jerseyNumber" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentTeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentMatch" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "matchNumber" INTEGER NOT NULL,
    "bracketPosition" TEXT,
    "homeTeamId" TEXT,
    "awayTeamId" TEXT,
    "winnerTeamId" TEXT,
    "homeScore" INTEGER,
    "awayScore" INTEGER,
    "status" "MatchStatus" NOT NULL DEFAULT 'SCHEDULED',
    "scheduledAt" TIMESTAMP(3),
    "venue" TEXT,
    "nextMatchId" TEXT,
    "nextMatchSlot" TEXT,
    "notes" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SportsAchievement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tournamentId" TEXT,
    "sportType" "SportFacilityType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "points" INTEGER NOT NULL DEFAULT 10,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "awardedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SportsAchievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymPlan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "durationDays" INTEGER NOT NULL,
    "pricePaise" INTEGER NOT NULL,
    "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GymPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "status" "GymMembershipStatus" NOT NULL DEFAULT 'PENDING',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "feeReferenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GymMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymSlotConfig" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 30,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GymSlotConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymSlotBooking" (
    "id" TEXT NOT NULL,
    "slotConfigId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingDate" TIMESTAMP(3) NOT NULL,
    "status" "GymSlotBookingStatus" NOT NULL DEFAULT 'BOOKED',
    "checkedInAt" TIMESTAMP(3),
    "checkedOutAt" TIMESTAMP(3),
    "checkedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GymSlotBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutPlan" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "level" TEXT NOT NULL DEFAULT 'BEGINNER',
    "exercises" JSONB NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkoutPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT,
    "workoutDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "exercise" TEXT NOT NULL,
    "sets" INTEGER NOT NULL,
    "reps" INTEGER NOT NULL,
    "weightKg" DOUBLE PRECISION,
    "durationMinutes" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkoutLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorAvailability" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "dayOfWeek" "DayOfWeek" NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "slotDurationMinutes" INTEGER NOT NULL DEFAULT 20,
    "room" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DoctorAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthAppointment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "symptomCategory" "SymptomCategory" NOT NULL DEFAULT 'GENERAL',
    "reason" TEXT NOT NULL,
    "status" "HealthAppointmentStatus" NOT NULL DEFAULT 'BOOKED',
    "shareHealthProfile" BOOLEAN NOT NULL DEFAULT false,
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthVisitRecord" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "diagnosis" TEXT NOT NULL,
    "prescription" TEXT NOT NULL,
    "advice" TEXT,
    "followUpDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthVisitRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentHealthProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bloodGroup" TEXT,
    "allergies" TEXT,
    "chronicConditions" TEXT,
    "medications" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "emergencyContactRelation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentHealthProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicalCertificate" (
    "id" TEXT NOT NULL,
    "certificateNumber" TEXT NOT NULL,
    "appointmentId" TEXT,
    "visitRecordId" TEXT,
    "studentId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "restDays" INTEGER NOT NULL DEFAULT 1,
    "remarks" TEXT NOT NULL,
    "tokenNonce" TEXT NOT NULL,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MedicalCertificate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicalRecordAuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "action" "MedicalRecordAuditAction" NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MedicalRecordAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicineStock" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'tablets',
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 10,
    "batchNumber" TEXT,
    "expiryDate" TIMESTAMP(3),
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MedicineStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthAwarenessPost" (
    "id" TEXT NOT NULL,
    "type" "HealthAwarenessType" NOT NULL DEFAULT 'TIP',
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "eventDate" TIMESTAMP(3),
    "location" TEXT,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthAwarenessPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SportsFacility_name_key" ON "SportsFacility"("name");

-- CreateIndex
CREATE INDEX "SportsFacility_sportType_isActive_idx" ON "SportsFacility"("sportType", "isActive");

-- CreateIndex
CREATE INDEX "SportsFacility_isActive_name_idx" ON "SportsFacility"("isActive", "name");

-- CreateIndex
CREATE INDEX "SportsFacilityBlock_facilityId_startDate_endDate_idx" ON "SportsFacilityBlock"("facilityId", "startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "SportsBooking_checkInNonce_key" ON "SportsBooking"("checkInNonce");

-- CreateIndex
CREATE INDEX "SportsBooking_facilityId_startTime_endTime_status_idx" ON "SportsBooking"("facilityId", "startTime", "endTime", "status");

-- CreateIndex
CREATE INDEX "SportsBooking_userId_startTime_status_idx" ON "SportsBooking"("userId", "startTime", "status");

-- CreateIndex
CREATE INDEX "SportsBooking_bookingDate_status_idx" ON "SportsBooking"("bookingDate", "status");

-- CreateIndex
CREATE INDEX "SportsBookingMember_userId_idx" ON "SportsBookingMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SportsBookingMember_bookingId_userId_key" ON "SportsBookingMember"("bookingId", "userId");

-- CreateIndex
CREATE INDEX "SportsRestriction_userId_isActive_endsAt_idx" ON "SportsRestriction"("userId", "isActive", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "SportsEquipment_name_key" ON "SportsEquipment"("name");

-- CreateIndex
CREATE INDEX "SportsEquipment_category_isActive_idx" ON "SportsEquipment"("category", "isActive");

-- CreateIndex
CREATE INDEX "SportsEquipment_isActive_availableQuantity_idx" ON "SportsEquipment"("isActive", "availableQuantity");

-- CreateIndex
CREATE INDEX "EquipmentLoan_equipmentId_status_idx" ON "EquipmentLoan"("equipmentId", "status");

-- CreateIndex
CREATE INDEX "EquipmentLoan_userId_status_idx" ON "EquipmentLoan"("userId", "status");

-- CreateIndex
CREATE INDEX "EquipmentLoan_status_dueAt_idx" ON "EquipmentLoan"("status", "dueAt");

-- CreateIndex
CREATE INDEX "Tournament_sportType_status_idx" ON "Tournament"("sportType", "status");

-- CreateIndex
CREATE INDEX "Tournament_startDate_status_idx" ON "Tournament"("startDate", "status");

-- CreateIndex
CREATE INDEX "TournamentTeam_tournamentId_registrationStatus_idx" ON "TournamentTeam"("tournamentId", "registrationStatus");

-- CreateIndex
CREATE INDEX "TournamentTeam_captainId_idx" ON "TournamentTeam"("captainId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentTeam_tournamentId_name_key" ON "TournamentTeam"("tournamentId", "name");

-- CreateIndex
CREATE INDEX "TournamentTeamMember_userId_idx" ON "TournamentTeamMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentTeamMember_teamId_userId_key" ON "TournamentTeamMember"("teamId", "userId");

-- CreateIndex
CREATE INDEX "TournamentMatch_tournamentId_round_matchNumber_idx" ON "TournamentMatch"("tournamentId", "round", "matchNumber");

-- CreateIndex
CREATE INDEX "TournamentMatch_status_scheduledAt_idx" ON "TournamentMatch"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "SportsAchievement_userId_sportType_idx" ON "SportsAchievement"("userId", "sportType");

-- CreateIndex
CREATE INDEX "SportsAchievement_sportType_points_idx" ON "SportsAchievement"("sportType", "points");

-- CreateIndex
CREATE UNIQUE INDEX "GymPlan_name_key" ON "GymPlan"("name");

-- CreateIndex
CREATE INDEX "GymPlan_isActive_pricePaise_idx" ON "GymPlan"("isActive", "pricePaise");

-- CreateIndex
CREATE INDEX "GymMembership_userId_status_idx" ON "GymMembership"("userId", "status");

-- CreateIndex
CREATE INDEX "GymMembership_status_endDate_idx" ON "GymMembership"("status", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "GymSlotConfig_name_key" ON "GymSlotConfig"("name");

-- CreateIndex
CREATE INDEX "GymSlotConfig_isActive_startTime_idx" ON "GymSlotConfig"("isActive", "startTime");

-- CreateIndex
CREATE INDEX "GymSlotBooking_slotConfigId_bookingDate_status_idx" ON "GymSlotBooking"("slotConfigId", "bookingDate", "status");

-- CreateIndex
CREATE INDEX "GymSlotBooking_userId_bookingDate_idx" ON "GymSlotBooking"("userId", "bookingDate");

-- CreateIndex
CREATE UNIQUE INDEX "GymSlotBooking_slotConfigId_userId_bookingDate_key" ON "GymSlotBooking"("slotConfigId", "userId", "bookingDate");

-- CreateIndex
CREATE INDEX "WorkoutPlan_isPublished_level_idx" ON "WorkoutPlan"("isPublished", "level");

-- CreateIndex
CREATE INDEX "WorkoutLog_userId_workoutDate_idx" ON "WorkoutLog"("userId", "workoutDate");

-- CreateIndex
CREATE INDEX "WorkoutLog_userId_exercise_workoutDate_idx" ON "WorkoutLog"("userId", "exercise", "workoutDate");

-- CreateIndex
CREATE INDEX "DoctorAvailability_doctorId_dayOfWeek_isActive_idx" ON "DoctorAvailability"("doctorId", "dayOfWeek", "isActive");

-- CreateIndex
CREATE INDEX "HealthAppointment_doctorId_startTime_endTime_status_idx" ON "HealthAppointment"("doctorId", "startTime", "endTime", "status");

-- CreateIndex
CREATE INDEX "HealthAppointment_studentId_startTime_status_idx" ON "HealthAppointment"("studentId", "startTime", "status");

-- CreateIndex
CREATE UNIQUE INDEX "HealthVisitRecord_appointmentId_key" ON "HealthVisitRecord"("appointmentId");

-- CreateIndex
CREATE INDEX "HealthVisitRecord_studentId_createdAt_idx" ON "HealthVisitRecord"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "HealthVisitRecord_doctorId_createdAt_idx" ON "HealthVisitRecord"("doctorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentHealthProfile_userId_key" ON "StudentHealthProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MedicalCertificate_certificateNumber_key" ON "MedicalCertificate"("certificateNumber");

-- CreateIndex
CREATE UNIQUE INDEX "MedicalCertificate_tokenNonce_key" ON "MedicalCertificate"("tokenNonce");

-- CreateIndex
CREATE INDEX "MedicalCertificate_studentId_issuedAt_idx" ON "MedicalCertificate"("studentId", "issuedAt");

-- CreateIndex
CREATE INDEX "MedicalCertificate_doctorId_issuedAt_idx" ON "MedicalCertificate"("doctorId", "issuedAt");

-- CreateIndex
CREATE INDEX "MedicalRecordAuditLog_targetType_targetId_createdAt_idx" ON "MedicalRecordAuditLog"("targetType", "targetId", "createdAt");

-- CreateIndex
CREATE INDEX "MedicalRecordAuditLog_studentId_createdAt_idx" ON "MedicalRecordAuditLog"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "MedicalRecordAuditLog_actorId_createdAt_idx" ON "MedicalRecordAuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MedicineStock_name_key" ON "MedicineStock"("name");

-- CreateIndex
CREATE INDEX "MedicineStock_category_idx" ON "MedicineStock"("category");

-- CreateIndex
CREATE INDEX "MedicineStock_quantity_lowStockThreshold_idx" ON "MedicineStock"("quantity", "lowStockThreshold");

-- CreateIndex
CREATE INDEX "HealthAwarenessPost_type_isPublished_createdAt_idx" ON "HealthAwarenessPost"("type", "isPublished", "createdAt");

-- AddForeignKey
ALTER TABLE "SportsFacility" ADD CONSTRAINT "SportsFacility_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsFacilityBlock" ADD CONSTRAINT "SportsFacilityBlock_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "SportsFacility"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsFacilityBlock" ADD CONSTRAINT "SportsFacilityBlock_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsBooking" ADD CONSTRAINT "SportsBooking_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "SportsFacility"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsBooking" ADD CONSTRAINT "SportsBooking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsBooking" ADD CONSTRAINT "SportsBooking_checkedInById_fkey" FOREIGN KEY ("checkedInById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsBooking" ADD CONSTRAINT "SportsBooking_noShowMarkedById_fkey" FOREIGN KEY ("noShowMarkedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsBookingMember" ADD CONSTRAINT "SportsBookingMember_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "SportsBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsBookingMember" ADD CONSTRAINT "SportsBookingMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsRestriction" ADD CONSTRAINT "SportsRestriction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsRestriction" ADD CONSTRAINT "SportsRestriction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentLoan" ADD CONSTRAINT "EquipmentLoan_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "SportsEquipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentLoan" ADD CONSTRAINT "EquipmentLoan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentLoan" ADD CONSTRAINT "EquipmentLoan_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentLoan" ADD CONSTRAINT "EquipmentLoan_returnedById_fkey" FOREIGN KEY ("returnedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentTeam" ADD CONSTRAINT "TournamentTeam_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentTeam" ADD CONSTRAINT "TournamentTeam_captainId_fkey" FOREIGN KEY ("captainId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentTeam" ADD CONSTRAINT "TournamentTeam_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentTeamMember" ADD CONSTRAINT "TournamentTeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "TournamentTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentTeamMember" ADD CONSTRAINT "TournamentTeamMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_homeTeamId_fkey" FOREIGN KEY ("homeTeamId") REFERENCES "TournamentTeam"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_awayTeamId_fkey" FOREIGN KEY ("awayTeamId") REFERENCES "TournamentTeam"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_winnerTeamId_fkey" FOREIGN KEY ("winnerTeamId") REFERENCES "TournamentTeam"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsAchievement" ADD CONSTRAINT "SportsAchievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsAchievement" ADD CONSTRAINT "SportsAchievement_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SportsAchievement" ADD CONSTRAINT "SportsAchievement_awardedById_fkey" FOREIGN KEY ("awardedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymPlan" ADD CONSTRAINT "GymPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymMembership" ADD CONSTRAINT "GymMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymMembership" ADD CONSTRAINT "GymMembership_planId_fkey" FOREIGN KEY ("planId") REFERENCES "GymPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymMembership" ADD CONSTRAINT "GymMembership_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymSlotBooking" ADD CONSTRAINT "GymSlotBooking_slotConfigId_fkey" FOREIGN KEY ("slotConfigId") REFERENCES "GymSlotConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymSlotBooking" ADD CONSTRAINT "GymSlotBooking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymSlotBooking" ADD CONSTRAINT "GymSlotBooking_checkedById_fkey" FOREIGN KEY ("checkedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlan" ADD CONSTRAINT "WorkoutPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutLog" ADD CONSTRAINT "WorkoutLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutLog" ADD CONSTRAINT "WorkoutLog_planId_fkey" FOREIGN KEY ("planId") REFERENCES "WorkoutPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorAvailability" ADD CONSTRAINT "DoctorAvailability_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthAppointment" ADD CONSTRAINT "HealthAppointment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthAppointment" ADD CONSTRAINT "HealthAppointment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthVisitRecord" ADD CONSTRAINT "HealthVisitRecord_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "HealthAppointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthVisitRecord" ADD CONSTRAINT "HealthVisitRecord_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthVisitRecord" ADD CONSTRAINT "HealthVisitRecord_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentHealthProfile" ADD CONSTRAINT "StudentHealthProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalCertificate" ADD CONSTRAINT "MedicalCertificate_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "HealthAppointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalCertificate" ADD CONSTRAINT "MedicalCertificate_visitRecordId_fkey" FOREIGN KEY ("visitRecordId") REFERENCES "HealthVisitRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalCertificate" ADD CONSTRAINT "MedicalCertificate_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalCertificate" ADD CONSTRAINT "MedicalCertificate_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalRecordAuditLog" ADD CONSTRAINT "MedicalRecordAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalRecordAuditLog" ADD CONSTRAINT "MedicalRecordAuditLog_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicineStock" ADD CONSTRAINT "MedicineStock_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthAwarenessPost" ADD CONSTRAINT "HealthAwarenessPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

