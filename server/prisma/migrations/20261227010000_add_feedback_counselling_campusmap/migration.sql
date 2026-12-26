-- CreateEnum
CREATE TYPE "FeedbackCategory" AS ENUM ('ACADEMICS', 'FACULTY', 'HOSTEL', 'CANTEEN', 'INFRASTRUCTURE', 'HARASSMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "FeedbackStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CounsellingTopic" AS ENUM ('STRESS', 'ACADEMICS', 'CAREER', 'PERSONAL', 'OTHER');

-- CreateEnum
CREATE TYPE "CounsellingMode" AS ENUM ('IN_PERSON', 'ONLINE');

-- CreateEnum
CREATE TYPE "CounsellingBookingStatus" AS ENUM ('BOOKED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WellbeingMood" AS ENUM ('VERY_LOW', 'LOW', 'NEUTRAL', 'GOOD', 'GREAT');

-- CreateEnum
CREATE TYPE "CampusPlaceCategory" AS ENUM ('DEPARTMENT', 'LIBRARY', 'HOSTEL', 'CANTEEN', 'GROUND', 'ADMIN_OFFICE', 'ATM', 'MEDICAL_ROOM', 'PARKING', 'ENTRANCE', 'OTHER');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'COUNSELLOR';

-- CreateTable
CREATE TABLE "FeedbackItem" (
    "id" TEXT NOT NULL,
    "trackingCode" TEXT NOT NULL,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT true,
    "submitterId" TEXT,
    "category" "FeedbackCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "photoUrl" TEXT,
    "photoName" TEXT,
    "photoMimeType" TEXT,
    "photoSize" INTEGER,
    "status" "FeedbackStatus" NOT NULL DEFAULT 'SUBMITTED',
    "assignedToId" TEXT,
    "officialResponse" TEXT,
    "respondedById" TEXT,
    "respondedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedbackItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackCommitteeMember" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "addedById" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackCommitteeMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseFeedback" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "semesterLabel" TEXT NOT NULL,
    "teachingRating" INTEGER NOT NULL,
    "contentRating" INTEGER NOT NULL,
    "communicationRating" INTEGER NOT NULL,
    "overallRating" INTEGER NOT NULL,
    "comment" TEXT,
    "submittedDay" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseFeedbackReceipt" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "semesterLabel" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "submittedDay" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseFeedbackReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CounsellingAvailability" (
    "id" TEXT NOT NULL,
    "counsellorId" TEXT NOT NULL,
    "dayOfWeek" "DayOfWeek" NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "slotDurationMinutes" INTEGER NOT NULL DEFAULT 45,
    "defaultMode" "CounsellingMode" NOT NULL DEFAULT 'IN_PERSON',
    "defaultRoom" TEXT,
    "defaultMeetingLink" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CounsellingAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CounsellingBooking" (
    "id" TEXT NOT NULL,
    "counsellorId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "topic" "CounsellingTopic" NOT NULL,
    "mode" "CounsellingMode" NOT NULL,
    "room" TEXT,
    "meetingLink" TEXT,
    "studentNote" TEXT,
    "status" "CounsellingBookingStatus" NOT NULL DEFAULT 'BOOKED',
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "reminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CounsellingBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CounsellingSessionNote" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "counsellorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "followUpRecommended" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CounsellingSessionNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CounsellingResource" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL DEFAULT 'ARTICLE',
    "phone" TEXT,
    "url" TEXT,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "isUrgent" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CounsellingResource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WellbeingCheckIn" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "moodScore" INTEGER NOT NULL,
    "moodLabel" "WellbeingMood" NOT NULL,
    "energyScore" INTEGER,
    "reflection" TEXT,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WellbeingCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampusPlace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "CampusPlaceCategory" NOT NULL,
    "description" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "openingHours" TEXT,
    "buildingCode" TEXT,
    "floorInfo" TEXT,
    "contactInfo" TEXT,
    "photoUrl" TEXT,
    "photoName" TEXT,
    "photoMimeType" TEXT,
    "photoSize" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampusPlace_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FeedbackItem_trackingCode_key" ON "FeedbackItem"("trackingCode");

-- CreateIndex
CREATE INDEX "FeedbackItem_category_status_createdAt_idx" ON "FeedbackItem"("category", "status", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackItem_status_createdAt_idx" ON "FeedbackItem"("status", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackItem_assignedToId_status_idx" ON "FeedbackItem"("assignedToId", "status");

-- CreateIndex
CREATE INDEX "FeedbackItem_submitterId_createdAt_idx" ON "FeedbackItem"("submitterId", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackItem_isAnonymous_idx" ON "FeedbackItem"("isAnonymous");

-- CreateIndex
CREATE UNIQUE INDEX "FeedbackCommitteeMember_userId_key" ON "FeedbackCommitteeMember"("userId");

-- CreateIndex
CREATE INDEX "FeedbackCommitteeMember_addedById_idx" ON "FeedbackCommitteeMember"("addedById");

-- CreateIndex
CREATE INDEX "CourseFeedback_courseId_semesterLabel_idx" ON "CourseFeedback"("courseId", "semesterLabel");

-- CreateIndex
CREATE INDEX "CourseFeedback_semesterLabel_idx" ON "CourseFeedback"("semesterLabel");

-- CreateIndex
CREATE INDEX "CourseFeedbackReceipt_studentId_semesterLabel_idx" ON "CourseFeedbackReceipt"("studentId", "semesterLabel");

-- CreateIndex
CREATE UNIQUE INDEX "CourseFeedbackReceipt_courseId_semesterLabel_studentId_key" ON "CourseFeedbackReceipt"("courseId", "semesterLabel", "studentId");

-- CreateIndex
CREATE INDEX "CounsellingAvailability_counsellorId_dayOfWeek_isActive_idx" ON "CounsellingAvailability"("counsellorId", "dayOfWeek", "isActive");

-- CreateIndex
CREATE INDEX "CounsellingBooking_counsellorId_startTime_status_idx" ON "CounsellingBooking"("counsellorId", "startTime", "status");

-- CreateIndex
CREATE INDEX "CounsellingBooking_studentId_startTime_status_idx" ON "CounsellingBooking"("studentId", "startTime", "status");

-- CreateIndex
CREATE INDEX "CounsellingBooking_status_startTime_idx" ON "CounsellingBooking"("status", "startTime");

-- CreateIndex
CREATE UNIQUE INDEX "CounsellingSessionNote_bookingId_key" ON "CounsellingSessionNote"("bookingId");

-- CreateIndex
CREATE INDEX "CounsellingSessionNote_counsellorId_updatedAt_idx" ON "CounsellingSessionNote"("counsellorId", "updatedAt");

-- CreateIndex
CREATE INDEX "CounsellingResource_isPublished_resourceType_sortOrder_idx" ON "CounsellingResource"("isPublished", "resourceType", "sortOrder");

-- CreateIndex
CREATE INDEX "CounsellingResource_isUrgent_isPublished_idx" ON "CounsellingResource"("isUrgent", "isPublished");

-- CreateIndex
CREATE INDEX "WellbeingCheckIn_studentId_weekStart_idx" ON "WellbeingCheckIn"("studentId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "WellbeingCheckIn_studentId_weekStart_key" ON "WellbeingCheckIn"("studentId", "weekStart");

-- CreateIndex
CREATE INDEX "CampusPlace_category_isActive_idx" ON "CampusPlace"("category", "isActive");

-- CreateIndex
CREATE INDEX "CampusPlace_name_idx" ON "CampusPlace"("name");

-- CreateIndex
CREATE INDEX "CampusPlace_latitude_longitude_idx" ON "CampusPlace"("latitude", "longitude");

-- AddForeignKey
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_submitterId_fkey" FOREIGN KEY ("submitterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackCommitteeMember" ADD CONSTRAINT "FeedbackCommitteeMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackCommitteeMember" ADD CONSTRAINT "FeedbackCommitteeMember_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseFeedback" ADD CONSTRAINT "CourseFeedback_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseFeedbackReceipt" ADD CONSTRAINT "CourseFeedbackReceipt_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseFeedbackReceipt" ADD CONSTRAINT "CourseFeedbackReceipt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingAvailability" ADD CONSTRAINT "CounsellingAvailability_counsellorId_fkey" FOREIGN KEY ("counsellorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingBooking" ADD CONSTRAINT "CounsellingBooking_counsellorId_fkey" FOREIGN KEY ("counsellorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingBooking" ADD CONSTRAINT "CounsellingBooking_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingSessionNote" ADD CONSTRAINT "CounsellingSessionNote_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "CounsellingBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingSessionNote" ADD CONSTRAINT "CounsellingSessionNote_counsellorId_fkey" FOREIGN KEY ("counsellorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellingResource" ADD CONSTRAINT "CounsellingResource_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WellbeingCheckIn" ADD CONSTRAINT "WellbeingCheckIn_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusPlace" ADD CONSTRAINT "CampusPlace_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Partial unique index: prevent concurrent double-booking of an active counselling slot
CREATE UNIQUE INDEX "CounsellingBooking_active_slot_key"
  ON "CounsellingBooking" ("counsellorId", "startTime")
  WHERE "status" = 'BOOKED';

