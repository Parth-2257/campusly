-- CreateEnum
CREATE TYPE "PlacementPostingType" AS ENUM ('JOB', 'INTERNSHIP');

-- CreateEnum
CREATE TYPE "PlacementPostingStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "PlacementApplicationStatus" AS ENUM ('APPLIED', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'SELECTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ResumeTemplate" AS ENUM ('CLASSIC', 'MODERN', 'MINIMAL');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'PLACEMENT_OFFICER';

-- CreateTable
CREATE TABLE "PlacementProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cgpa" DOUBLE PRECISION,
    "graduationYear" INTEGER,
    "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "linkedinUrl" TEXT,
    "githubUrl" TEXT,
    "portfolioUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlacementProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "logoUrl" TEXT,
    "logoName" TEXT,
    "logoMimeType" TEXT,
    "logoSize" INTEGER,
    "website" TEXT,
    "industry" TEXT,
    "description" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlacementPosting" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "PlacementPostingType" NOT NULL,
    "status" "PlacementPostingStatus" NOT NULL DEFAULT 'OPEN',
    "location" TEXT NOT NULL,
    "workMode" TEXT,
    "compensationLabel" TEXT NOT NULL,
    "packageLpa" DOUBLE PRECISION,
    "stipendMonthly" DOUBLE PRECISION,
    "eligibleDepartments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "minCgpa" DOUBLE PRECISION,
    "graduationYears" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "requiredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extraQuestions" JSONB,
    "deadline" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "attachmentUrl" TEXT,
    "attachmentName" TEXT,
    "attachmentMimeType" TEXT,
    "attachmentSize" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlacementPosting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlacementApplication" (
    "id" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "resumeId" TEXT,
    "resumeSnapshot" JSONB,
    "resumeFileUrl" TEXT,
    "resumeFileName" TEXT,
    "resumeFileMimeType" TEXT,
    "resumeFileSize" INTEGER,
    "coverNote" TEXT,
    "answers" JSONB,
    "status" "PlacementApplicationStatus" NOT NULL DEFAULT 'APPLIED',
    "interviewAt" TIMESTAMP(3),
    "interviewNotes" TEXT,
    "officerNotes" TEXT,
    "offeredPackageLpa" DOUBLE PRECISION,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlacementApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlacementBookmark" (
    "id" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlacementBookmark_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resume" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "template" "ResumeTemplate" NOT NULL DEFAULT 'MODERN',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sectionOrder" TEXT[] DEFAULT ARRAY['summary', 'education', 'experience', 'projects', 'skills', 'certifications', 'achievements', 'links']::TEXT[],
    "personalInfo" JSONB NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "education" JSONB NOT NULL DEFAULT '[]',
    "experience" JSONB NOT NULL DEFAULT '[]',
    "projects" JSONB NOT NULL DEFAULT '[]',
    "skills" JSONB NOT NULL DEFAULT '[]',
    "certifications" JSONB NOT NULL DEFAULT '[]',
    "achievements" JSONB NOT NULL DEFAULT '[]',
    "links" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Resume_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlacementProfile_userId_key" ON "PlacementProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Company_name_key" ON "Company"("name");

-- CreateIndex
CREATE INDEX "Company_name_idx" ON "Company"("name");

-- CreateIndex
CREATE INDEX "PlacementPosting_deadline_type_idx" ON "PlacementPosting"("deadline", "type");

-- CreateIndex
CREATE INDEX "PlacementPosting_status_deadline_idx" ON "PlacementPosting"("status", "deadline");

-- CreateIndex
CREATE INDEX "PlacementPosting_companyId_idx" ON "PlacementPosting"("companyId");

-- CreateIndex
CREATE INDEX "PlacementPosting_type_status_idx" ON "PlacementPosting"("type", "status");

-- CreateIndex
CREATE INDEX "PlacementApplication_userId_status_idx" ON "PlacementApplication"("userId", "status");

-- CreateIndex
CREATE INDEX "PlacementApplication_postingId_status_idx" ON "PlacementApplication"("postingId", "status");

-- CreateIndex
CREATE INDEX "PlacementApplication_status_idx" ON "PlacementApplication"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementApplication_postingId_userId_key" ON "PlacementApplication"("postingId", "userId");

-- CreateIndex
CREATE INDEX "PlacementBookmark_userId_createdAt_idx" ON "PlacementBookmark"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementBookmark_postingId_userId_key" ON "PlacementBookmark"("postingId", "userId");

-- CreateIndex
CREATE INDEX "Resume_userId_updatedAt_idx" ON "Resume"("userId", "updatedAt");

-- AddForeignKey
ALTER TABLE "PlacementProfile" ADD CONSTRAINT "PlacementProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementPosting" ADD CONSTRAINT "PlacementPosting_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementPosting" ADD CONSTRAINT "PlacementPosting_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementApplication" ADD CONSTRAINT "PlacementApplication_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "PlacementPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementApplication" ADD CONSTRAINT "PlacementApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementApplication" ADD CONSTRAINT "PlacementApplication_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementBookmark" ADD CONSTRAINT "PlacementBookmark_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "PlacementPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementBookmark" ADD CONSTRAINT "PlacementBookmark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
