-- Add new before/after columns
ALTER TABLE "BodyProfile" ADD COLUMN IF NOT EXISTS "spo2Before" DOUBLE PRECISION;
ALTER TABLE "BodyProfile" ADD COLUMN IF NOT EXISTS "spo2After" DOUBLE PRECISION;
ALTER TABLE "BodyProfile" ADD COLUMN IF NOT EXISTS "systolicBefore" INTEGER;
ALTER TABLE "BodyProfile" ADD COLUMN IF NOT EXISTS "diastolicBefore" INTEGER;
ALTER TABLE "BodyProfile" ADD COLUMN IF NOT EXISTS "systolicAfter" INTEGER;
ALTER TABLE "BodyProfile" ADD COLUMN IF NOT EXISTS "diastolicAfter" INTEGER;

-- Migrate existing data (if old columns exist)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='BodyProfile' AND column_name='spo2') THEN
    UPDATE "BodyProfile" SET "spo2Before" = "spo2" WHERE "spo2" IS NOT NULL;
    ALTER TABLE "BodyProfile" DROP COLUMN "spo2";
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='BodyProfile' AND column_name='systolic') THEN
    UPDATE "BodyProfile" SET "systolicBefore" = "systolic" WHERE "systolic" IS NOT NULL;
    ALTER TABLE "BodyProfile" DROP COLUMN "systolic";
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='BodyProfile' AND column_name='diastolic') THEN
    UPDATE "BodyProfile" SET "diastolicBefore" = "diastolic" WHERE "diastolic" IS NOT NULL;
    ALTER TABLE "BodyProfile" DROP COLUMN "diastolic";
  END IF;
END $$;
