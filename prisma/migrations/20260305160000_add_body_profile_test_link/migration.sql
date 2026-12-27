-- Add linkedTestSessionId to BodyProfile for linking measurements to tests
ALTER TABLE "BodyProfile" ADD COLUMN IF NOT EXISTS "linkedTestSessionId" TEXT;

-- Create unique index for one-to-one relation (one test can have at most one linked body profile)
CREATE UNIQUE INDEX IF NOT EXISTS "BodyProfile_linkedTestSessionId_key" ON "BodyProfile"("linkedTestSessionId");

-- Add foreign key
ALTER TABLE "BodyProfile" ADD CONSTRAINT "BodyProfile_linkedTestSessionId_fkey"
  FOREIGN KEY ("linkedTestSessionId") REFERENCES "TestSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
