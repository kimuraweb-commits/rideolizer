-- CreateTable
CREATE TABLE "NutritionSettings" (
    "id" TEXT NOT NULL,
    "athleteId" TEXT NOT NULL,
    "maxAbsorptionGPerHour" INTEGER NOT NULL DEFAULT 90,
    "gutTrainingLevel" TEXT NOT NULL DEFAULT 'moderate',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NutritionSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NutritionSettings_athleteId_key" ON "NutritionSettings"("athleteId");

-- CreateIndex
CREATE INDEX "NutritionSettings_athleteId_idx" ON "NutritionSettings"("athleteId");

-- AddForeignKey
ALTER TABLE "NutritionSettings" ADD CONSTRAINT "NutritionSettings_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "Athlete"("id") ON DELETE CASCADE ON UPDATE CASCADE;
