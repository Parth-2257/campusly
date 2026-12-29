-- CreateEnum
CREATE TYPE "BusCondition" AS ENUM ('GOOD', 'MAINTENANCE', 'OUT_OF_SERVICE');

-- CreateEnum
CREATE TYPE "BusShift" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING', 'NIGHT');

-- CreateEnum
CREATE TYPE "BusPassPeriod" AS ENUM ('MONTHLY', 'SEMESTER', 'ANNUAL');

-- CreateEnum
CREATE TYPE "BusPassStatus" AS ENUM ('PENDING', 'APPROVED', 'WAITLISTED', 'REJECTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BusTripStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BusIncidentCategory" AS ENUM ('LATE', 'UNSAFE_DRIVING', 'CLEANLINESS', 'OTHER');

-- CreateEnum
CREATE TYPE "BusIncidentStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "VisitorRequestStatus" AS ENUM ('PENDING_HOST', 'PENDING_WARDEN', 'APPROVED', 'REJECTED', 'CHECKED_IN', 'CHECKED_OUT', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('CAR', 'MOTORCYCLE', 'SCOOTER', 'BICYCLE', 'EV', 'OTHER');

-- CreateEnum
CREATE TYPE "VehicleRegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "GateLogEntityType" AS ENUM ('PERSON', 'VEHICLE', 'VISITOR', 'OUTPASS');

-- CreateEnum
CREATE TYPE "GateDirection" AS ENUM ('ENTRY', 'EXIT');

-- CreateEnum
CREATE TYPE "CampusAlertSeverity" AS ENUM ('LOCKDOWN', 'EVACUATION', 'EMERGENCY_NOTICE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Role" ADD VALUE 'TRANSPORT_MANAGER';
ALTER TYPE "Role" ADD VALUE 'BUS_DRIVER';

-- CreateTable
CREATE TABLE "BusRoute" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusStop" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "scheduledOffsetMin" INTEGER NOT NULL DEFAULT 0,
    "landmark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bus" (
    "id" TEXT NOT NULL,
    "numberPlate" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "driverId" TEXT,
    "condition" "BusCondition" NOT NULL DEFAULT 'GOOD',
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusSchedule" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "busId" TEXT,
    "dayOfWeek" "DayOfWeek" NOT NULL,
    "shift" "BusShift" NOT NULL DEFAULT 'MORNING',
    "departureTime" TEXT NOT NULL,
    "isHoliday" BOOLEAN NOT NULL DEFAULT false,
    "holidayDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusRouteSubscription" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stopId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusRouteSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusPass" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "stopId" TEXT NOT NULL,
    "period" "BusPassPeriod" NOT NULL,
    "status" "BusPassStatus" NOT NULL DEFAULT 'PENDING',
    "waitlistPosition" INTEGER,
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "tokenNonce" TEXT,
    "feeReference" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusPass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusTrip" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "busId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "scheduleId" TEXT,
    "status" "BusTripStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "scheduledStartAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "lastLatitude" DOUBLE PRECISION,
    "lastLongitude" DOUBLE PRECISION,
    "lastSpeedKmh" DOUBLE PRECISION,
    "lastLocationAt" TIMESTAMP(3),
    "nextStopId" TEXT,
    "etaMinutes" INTEGER,
    "delayMinutes" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusTrip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusBoardingLog" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "passId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scannedById" TEXT NOT NULL,
    "boardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusBoardingLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusIncident" (
    "id" TEXT NOT NULL,
    "tripId" TEXT,
    "routeId" TEXT,
    "reporterId" TEXT NOT NULL,
    "category" "BusIncidentCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "BusIncidentStatus" NOT NULL DEFAULT 'OPEN',
    "reviewedById" TEXT,
    "resolutionNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusIncident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VisitorPass" (
    "id" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "registeredById" TEXT NOT NULL,
    "isWalkIn" BOOLEAN NOT NULL DEFAULT false,
    "isHostelVisit" BOOLEAN NOT NULL DEFAULT false,
    "visitorName" TEXT NOT NULL,
    "visitorPhone" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "visitDate" TIMESTAMP(3) NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "peopleCount" INTEGER NOT NULL DEFAULT 1,
    "vehicleNumber" TEXT,
    "shortCode" TEXT NOT NULL,
    "tokenNonce" TEXT,
    "status" "VisitorRequestStatus" NOT NULL DEFAULT 'PENDING_HOST',
    "hostApprovedById" TEXT,
    "hostApprovedAt" TIMESTAMP(3),
    "wardenApprovedById" TEXT,
    "wardenApprovedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "entryTime" TIMESTAMP(3),
    "exitTime" TIMESTAMP(3),
    "checkedInById" TEXT,
    "checkedOutById" TEXT,
    "overstayFlagged" BOOLEAN NOT NULL DEFAULT false,
    "anonymizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisitorPass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VisitorBlacklist" (
    "id" TEXT NOT NULL,
    "visitorName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "addedById" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisitorBlacklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParkingLot" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "locationDesc" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParkingLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleRegistration" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "vehicleType" "VehicleType" NOT NULL,
    "numberPlate" TEXT NOT NULL,
    "makeModel" TEXT,
    "color" TEXT,
    "documentUrl" TEXT,
    "documentName" TEXT,
    "stickerNumber" TEXT,
    "tokenNonce" TEXT,
    "status" "VehicleRegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateLog" (
    "id" TEXT NOT NULL,
    "gateName" TEXT NOT NULL DEFAULT 'Main Gate',
    "entityType" "GateLogEntityType" NOT NULL,
    "direction" "GateDirection" NOT NULL,
    "subjectName" TEXT NOT NULL,
    "identifier" TEXT,
    "userId" TEXT,
    "vehicleId" TEXT,
    "visitorPassId" TEXT,
    "outpassId" TEXT,
    "parkingLotId" TEXT,
    "isUnregisteredVehicle" BOOLEAN NOT NULL DEFAULT false,
    "loggedById" TEXT NOT NULL,
    "notes" TEXT,
    "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GateLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampusAlert" (
    "id" TEXT NOT NULL,
    "severity" "CampusAlertSeverity" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "triggeredById" TEXT NOT NULL,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampusAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BusRoute_code_key" ON "BusRoute"("code");

-- CreateIndex
CREATE UNIQUE INDEX "BusRoute_name_key" ON "BusRoute"("name");

-- CreateIndex
CREATE INDEX "BusRoute_isActive_idx" ON "BusRoute"("isActive");

-- CreateIndex
CREATE INDEX "BusStop_routeId_sequence_idx" ON "BusStop"("routeId", "sequence");

-- CreateIndex
CREATE INDEX "BusStop_name_idx" ON "BusStop"("name");

-- CreateIndex
CREATE UNIQUE INDEX "BusStop_routeId_sequence_key" ON "BusStop"("routeId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "Bus_numberPlate_key" ON "Bus"("numberPlate");

-- CreateIndex
CREATE INDEX "Bus_driverId_idx" ON "Bus"("driverId");

-- CreateIndex
CREATE INDEX "Bus_isActive_condition_idx" ON "Bus"("isActive", "condition");

-- CreateIndex
CREATE INDEX "BusSchedule_routeId_dayOfWeek_shift_idx" ON "BusSchedule"("routeId", "dayOfWeek", "shift");

-- CreateIndex
CREATE INDEX "BusSchedule_busId_idx" ON "BusSchedule"("busId");

-- CreateIndex
CREATE INDEX "BusRouteSubscription_userId_idx" ON "BusRouteSubscription"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BusRouteSubscription_routeId_userId_key" ON "BusRouteSubscription"("routeId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "BusPass_tokenNonce_key" ON "BusPass"("tokenNonce");

-- CreateIndex
CREATE INDEX "BusPass_userId_status_idx" ON "BusPass"("userId", "status");

-- CreateIndex
CREATE INDEX "BusPass_routeId_status_waitlistPosition_idx" ON "BusPass"("routeId", "status", "waitlistPosition");

-- CreateIndex
CREATE INDEX "BusTrip_routeId_status_idx" ON "BusTrip"("routeId", "status");

-- CreateIndex
CREATE INDEX "BusTrip_busId_status_idx" ON "BusTrip"("busId", "status");

-- CreateIndex
CREATE INDEX "BusTrip_driverId_status_idx" ON "BusTrip"("driverId", "status");

-- CreateIndex
CREATE INDEX "BusTrip_startedAt_idx" ON "BusTrip"("startedAt");

-- CreateIndex
CREATE INDEX "BusBoardingLog_tripId_boardedAt_idx" ON "BusBoardingLog"("tripId", "boardedAt");

-- CreateIndex
CREATE INDEX "BusBoardingLog_userId_idx" ON "BusBoardingLog"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BusBoardingLog_tripId_passId_key" ON "BusBoardingLog"("tripId", "passId");

-- CreateIndex
CREATE INDEX "BusIncident_status_createdAt_idx" ON "BusIncident"("status", "createdAt");

-- CreateIndex
CREATE INDEX "BusIncident_reporterId_idx" ON "BusIncident"("reporterId");

-- CreateIndex
CREATE INDEX "BusIncident_routeId_idx" ON "BusIncident"("routeId");

-- CreateIndex
CREATE UNIQUE INDEX "VisitorPass_shortCode_key" ON "VisitorPass"("shortCode");

-- CreateIndex
CREATE UNIQUE INDEX "VisitorPass_tokenNonce_key" ON "VisitorPass"("tokenNonce");

-- CreateIndex
CREATE INDEX "VisitorPass_hostId_status_idx" ON "VisitorPass"("hostId", "status");

-- CreateIndex
CREATE INDEX "VisitorPass_status_windowEnd_idx" ON "VisitorPass"("status", "windowEnd");

-- CreateIndex
CREATE INDEX "VisitorPass_visitDate_idx" ON "VisitorPass"("visitDate");

-- CreateIndex
CREATE INDEX "VisitorPass_anonymizedAt_idx" ON "VisitorPass"("anonymizedAt");

-- CreateIndex
CREATE UNIQUE INDEX "VisitorBlacklist_phone_key" ON "VisitorBlacklist"("phone");

-- CreateIndex
CREATE INDEX "VisitorBlacklist_isActive_idx" ON "VisitorBlacklist"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "ParkingLot_code_key" ON "ParkingLot"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ParkingLot_name_key" ON "ParkingLot"("name");

-- CreateIndex
CREATE INDEX "ParkingLot_isActive_idx" ON "ParkingLot"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleRegistration_numberPlate_key" ON "VehicleRegistration"("numberPlate");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleRegistration_stickerNumber_key" ON "VehicleRegistration"("stickerNumber");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleRegistration_tokenNonce_key" ON "VehicleRegistration"("tokenNonce");

-- CreateIndex
CREATE INDEX "VehicleRegistration_ownerId_status_idx" ON "VehicleRegistration"("ownerId", "status");

-- CreateIndex
CREATE INDEX "VehicleRegistration_status_idx" ON "VehicleRegistration"("status");

-- CreateIndex
CREATE INDEX "GateLog_loggedAt_idx" ON "GateLog"("loggedAt");

-- CreateIndex
CREATE INDEX "GateLog_entityType_loggedAt_idx" ON "GateLog"("entityType", "loggedAt");

-- CreateIndex
CREATE INDEX "GateLog_gateName_loggedAt_idx" ON "GateLog"("gateName", "loggedAt");

-- CreateIndex
CREATE INDEX "GateLog_vehicleId_loggedAt_idx" ON "GateLog"("vehicleId", "loggedAt");

-- CreateIndex
CREATE INDEX "GateLog_parkingLotId_direction_idx" ON "GateLog"("parkingLotId", "direction");

-- CreateIndex
CREATE INDEX "CampusAlert_isActive_createdAt_idx" ON "CampusAlert"("isActive", "createdAt");

-- AddForeignKey
ALTER TABLE "BusStop" ADD CONSTRAINT "BusStop_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "BusRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bus" ADD CONSTRAINT "Bus_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusSchedule" ADD CONSTRAINT "BusSchedule_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "BusRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusSchedule" ADD CONSTRAINT "BusSchedule_busId_fkey" FOREIGN KEY ("busId") REFERENCES "Bus"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusRouteSubscription" ADD CONSTRAINT "BusRouteSubscription_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "BusRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusRouteSubscription" ADD CONSTRAINT "BusRouteSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusRouteSubscription" ADD CONSTRAINT "BusRouteSubscription_stopId_fkey" FOREIGN KEY ("stopId") REFERENCES "BusStop"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusPass" ADD CONSTRAINT "BusPass_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusPass" ADD CONSTRAINT "BusPass_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "BusRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusPass" ADD CONSTRAINT "BusPass_stopId_fkey" FOREIGN KEY ("stopId") REFERENCES "BusStop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusPass" ADD CONSTRAINT "BusPass_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusTrip" ADD CONSTRAINT "BusTrip_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "BusRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusTrip" ADD CONSTRAINT "BusTrip_busId_fkey" FOREIGN KEY ("busId") REFERENCES "Bus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusTrip" ADD CONSTRAINT "BusTrip_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusTrip" ADD CONSTRAINT "BusTrip_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "BusSchedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusTrip" ADD CONSTRAINT "BusTrip_nextStopId_fkey" FOREIGN KEY ("nextStopId") REFERENCES "BusStop"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusBoardingLog" ADD CONSTRAINT "BusBoardingLog_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "BusTrip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusBoardingLog" ADD CONSTRAINT "BusBoardingLog_passId_fkey" FOREIGN KEY ("passId") REFERENCES "BusPass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusBoardingLog" ADD CONSTRAINT "BusBoardingLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusBoardingLog" ADD CONSTRAINT "BusBoardingLog_scannedById_fkey" FOREIGN KEY ("scannedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusIncident" ADD CONSTRAINT "BusIncident_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "BusTrip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusIncident" ADD CONSTRAINT "BusIncident_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusIncident" ADD CONSTRAINT "BusIncident_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitorPass" ADD CONSTRAINT "VisitorPass_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitorPass" ADD CONSTRAINT "VisitorPass_registeredById_fkey" FOREIGN KEY ("registeredById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitorPass" ADD CONSTRAINT "VisitorPass_hostApprovedById_fkey" FOREIGN KEY ("hostApprovedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitorPass" ADD CONSTRAINT "VisitorPass_wardenApprovedById_fkey" FOREIGN KEY ("wardenApprovedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitorPass" ADD CONSTRAINT "VisitorPass_checkedInById_fkey" FOREIGN KEY ("checkedInById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitorPass" ADD CONSTRAINT "VisitorPass_checkedOutById_fkey" FOREIGN KEY ("checkedOutById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitorBlacklist" ADD CONSTRAINT "VisitorBlacklist_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleRegistration" ADD CONSTRAINT "VehicleRegistration_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleRegistration" ADD CONSTRAINT "VehicleRegistration_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateLog" ADD CONSTRAINT "GateLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateLog" ADD CONSTRAINT "GateLog_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "VehicleRegistration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateLog" ADD CONSTRAINT "GateLog_visitorPassId_fkey" FOREIGN KEY ("visitorPassId") REFERENCES "VisitorPass"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateLog" ADD CONSTRAINT "GateLog_parkingLotId_fkey" FOREIGN KEY ("parkingLotId") REFERENCES "ParkingLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateLog" ADD CONSTRAINT "GateLog_loggedById_fkey" FOREIGN KEY ("loggedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusAlert" ADD CONSTRAINT "CampusAlert_triggeredById_fkey" FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusAlert" ADD CONSTRAINT "CampusAlert_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

