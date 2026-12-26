-- CreateEnum
CREATE TYPE "MarketplaceCategory" AS ENUM ('BOOKS', 'ELECTRONICS', 'FURNITURE', 'CYCLES', 'CLOTHING', 'OTHER');

-- CreateEnum
CREATE TYPE "MarketplaceCondition" AS ENUM ('NEW', 'LIKE_NEW', 'USED');

-- CreateEnum
CREATE TYPE "MarketplaceListingStatus" AS ENUM ('ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "MarketplaceInterestStatus" AS ENUM ('OPEN', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "MarketplaceReportStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "MarketplaceReportTargetType" AS ENUM ('LISTING', 'USER');

-- CreateEnum
CREATE TYPE "CarpoolRideStatus" AS ENUM ('OPEN', 'FULL', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CarpoolRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CarpoolReportStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "CarpoolVehicleType" AS ENUM ('CAR', 'BIKE', 'SCOOTER', 'AUTO', 'VAN', 'OTHER');

-- CreateTable
CREATE TABLE "MarketplaceListing" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "buyerId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "MarketplaceCategory" NOT NULL,
    "condition" "MarketplaceCondition" NOT NULL,
    "price" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isFree" BOOLEAN NOT NULL DEFAULT false,
    "pickupLocation" TEXT NOT NULL,
    "status" "MarketplaceListingStatus" NOT NULL DEFAULT 'ACTIVE',
    "hiddenReason" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "soldAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketplaceListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplacePhoto" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplacePhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceInterest" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "conversationId" TEXT,
    "status" "MarketplaceInterestStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketplaceInterest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceSavedItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceSavedItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceRating" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "review" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceReport" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "targetType" "MarketplaceReportTargetType" NOT NULL,
    "listingId" TEXT,
    "reportedUserId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "MarketplaceReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolutionNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceBan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "bannedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceBan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarpoolRide" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "fromLocation" TEXT NOT NULL,
    "toLocation" TEXT NOT NULL,
    "departureTime" TIMESTAMP(3) NOT NULL,
    "totalSeats" INTEGER NOT NULL,
    "availableSeats" INTEGER NOT NULL,
    "costPerSeat" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isFree" BOOLEAN NOT NULL DEFAULT false,
    "vehicleType" "CarpoolVehicleType" NOT NULL DEFAULT 'CAR',
    "notes" TEXT,
    "womenOnly" BOOLEAN NOT NULL DEFAULT false,
    "isRecurring" BOOLEAN NOT NULL DEFAULT false,
    "recurringDays" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recurringUntil" TIMESTAMP(3),
    "status" "CarpoolRideStatus" NOT NULL DEFAULT 'OPEN',
    "cancelledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarpoolRide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarpoolRequest" (
    "id" TEXT NOT NULL,
    "rideId" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "seatsRequested" INTEGER NOT NULL DEFAULT 1,
    "message" TEXT,
    "status" "CarpoolRequestStatus" NOT NULL DEFAULT 'PENDING',
    "conversationId" TEXT,
    "respondedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarpoolRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarpoolRating" (
    "id" TEXT NOT NULL,
    "rideId" TEXT NOT NULL,
    "raterId" TEXT NOT NULL,
    "rateeId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "review" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CarpoolRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarpoolReport" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "rideId" TEXT,
    "reportedUserId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "CarpoolReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolutionNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CarpoolReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarpoolBlock" (
    "id" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL,
    "blockedId" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CarpoolBlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketplaceListing_category_status_createdAt_idx" ON "MarketplaceListing"("category", "status", "createdAt");

-- CreateIndex
CREATE INDEX "MarketplaceListing_status_expiresAt_idx" ON "MarketplaceListing"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "MarketplaceListing_sellerId_status_idx" ON "MarketplaceListing"("sellerId", "status");

-- CreateIndex
CREATE INDEX "MarketplaceListing_isFree_price_idx" ON "MarketplaceListing"("isFree", "price");

-- CreateIndex
CREATE INDEX "MarketplacePhoto_listingId_sortOrder_idx" ON "MarketplacePhoto"("listingId", "sortOrder");

-- CreateIndex
CREATE INDEX "MarketplaceInterest_buyerId_status_idx" ON "MarketplaceInterest"("buyerId", "status");

-- CreateIndex
CREATE INDEX "MarketplaceInterest_listingId_status_idx" ON "MarketplaceInterest"("listingId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceInterest_listingId_buyerId_key" ON "MarketplaceInterest"("listingId", "buyerId");

-- CreateIndex
CREATE INDEX "MarketplaceSavedItem_userId_createdAt_idx" ON "MarketplaceSavedItem"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceSavedItem_userId_listingId_key" ON "MarketplaceSavedItem"("userId", "listingId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceRating_listingId_key" ON "MarketplaceRating"("listingId");

-- CreateIndex
CREATE INDEX "MarketplaceRating_sellerId_createdAt_idx" ON "MarketplaceRating"("sellerId", "createdAt");

-- CreateIndex
CREATE INDEX "MarketplaceReport_status_createdAt_idx" ON "MarketplaceReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MarketplaceReport_listingId_idx" ON "MarketplaceReport"("listingId");

-- CreateIndex
CREATE INDEX "MarketplaceReport_reportedUserId_idx" ON "MarketplaceReport"("reportedUserId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceBan_userId_key" ON "MarketplaceBan"("userId");

-- CreateIndex
CREATE INDEX "CarpoolRide_departureTime_fromLocation_toLocation_idx" ON "CarpoolRide"("departureTime", "fromLocation", "toLocation");

-- CreateIndex
CREATE INDEX "CarpoolRide_status_departureTime_idx" ON "CarpoolRide"("status", "departureTime");

-- CreateIndex
CREATE INDEX "CarpoolRide_driverId_status_idx" ON "CarpoolRide"("driverId", "status");

-- CreateIndex
CREATE INDEX "CarpoolRequest_riderId_status_idx" ON "CarpoolRequest"("riderId", "status");

-- CreateIndex
CREATE INDEX "CarpoolRequest_rideId_status_idx" ON "CarpoolRequest"("rideId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CarpoolRequest_rideId_riderId_key" ON "CarpoolRequest"("rideId", "riderId");

-- CreateIndex
CREATE INDEX "CarpoolRating_rateeId_createdAt_idx" ON "CarpoolRating"("rateeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CarpoolRating_rideId_raterId_rateeId_key" ON "CarpoolRating"("rideId", "raterId", "rateeId");

-- CreateIndex
CREATE INDEX "CarpoolReport_status_createdAt_idx" ON "CarpoolReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CarpoolReport_reportedUserId_idx" ON "CarpoolReport"("reportedUserId");

-- CreateIndex
CREATE INDEX "CarpoolBlock_blockerId_idx" ON "CarpoolBlock"("blockerId");

-- CreateIndex
CREATE INDEX "CarpoolBlock_blockedId_idx" ON "CarpoolBlock"("blockedId");

-- CreateIndex
CREATE UNIQUE INDEX "CarpoolBlock_blockerId_blockedId_key" ON "CarpoolBlock"("blockerId", "blockedId");

-- AddForeignKey
ALTER TABLE "MarketplaceListing" ADD CONSTRAINT "MarketplaceListing_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceListing" ADD CONSTRAINT "MarketplaceListing_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplacePhoto" ADD CONSTRAINT "MarketplacePhoto_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceInterest" ADD CONSTRAINT "MarketplaceInterest_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceInterest" ADD CONSTRAINT "MarketplaceInterest_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceSavedItem" ADD CONSTRAINT "MarketplaceSavedItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceSavedItem" ADD CONSTRAINT "MarketplaceSavedItem_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceRating" ADD CONSTRAINT "MarketplaceRating_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceRating" ADD CONSTRAINT "MarketplaceRating_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceRating" ADD CONSTRAINT "MarketplaceRating_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceReport" ADD CONSTRAINT "MarketplaceReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceReport" ADD CONSTRAINT "MarketplaceReport_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceReport" ADD CONSTRAINT "MarketplaceReport_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceReport" ADD CONSTRAINT "MarketplaceReport_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceBan" ADD CONSTRAINT "MarketplaceBan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceBan" ADD CONSTRAINT "MarketplaceBan_bannedById_fkey" FOREIGN KEY ("bannedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolRide" ADD CONSTRAINT "CarpoolRide_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolRequest" ADD CONSTRAINT "CarpoolRequest_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "CarpoolRide"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolRequest" ADD CONSTRAINT "CarpoolRequest_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolRating" ADD CONSTRAINT "CarpoolRating_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "CarpoolRide"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolRating" ADD CONSTRAINT "CarpoolRating_raterId_fkey" FOREIGN KEY ("raterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolRating" ADD CONSTRAINT "CarpoolRating_rateeId_fkey" FOREIGN KEY ("rateeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolReport" ADD CONSTRAINT "CarpoolReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolReport" ADD CONSTRAINT "CarpoolReport_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "CarpoolRide"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolReport" ADD CONSTRAINT "CarpoolReport_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolReport" ADD CONSTRAINT "CarpoolReport_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolBlock" ADD CONSTRAINT "CarpoolBlock_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarpoolBlock" ADD CONSTRAINT "CarpoolBlock_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

