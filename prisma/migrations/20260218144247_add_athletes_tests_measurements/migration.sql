-- CreateEnum
CREATE TYPE "TestTypeDb" AS ENUM ('drift', 'power_profile', 'lactate', 'measure', 'hrv', 'device_comparison', 'vlamax');

-- CreateTable
CREATE TABLE "Athlete" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "weight" INTEGER NOT NULL,
    "dateOfBirth" TEXT,
    "currentFtp" INTEGER NOT NULL,
    "maxHr" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "history" JSONB NOT NULL,
    "coachId" TEXT,
    "userId" TEXT,
    "favorite" BOOLEAN NOT NULL DEFAULT false,
    "shareToken" TEXT,
    "shareTokenExpiry" BIGINT,

    CONSTRAINT "Athlete_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestSession" (
    "id" TEXT NOT NULL,
    "athleteId" TEXT NOT NULL,
    "type" "TestTypeDb" NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "ftpSetting" INTEGER NOT NULL,
    "result" JSONB NOT NULL,
    "notes" TEXT,
    "trackPoints" JSONB,
    "attachedMeasurementIds" JSONB,
    "hrvMeasurement" JSONB,

    CONSTRAINT "TestSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeasurementSession" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "durationSec" INTEGER NOT NULL,
    "track" JSONB NOT NULL,

    CONSTRAINT "MeasurementSession_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "TestSession" ADD CONSTRAINT "TestSession_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "Athlete"("id") ON DELETE CASCADE ON UPDATE CASCADE;
