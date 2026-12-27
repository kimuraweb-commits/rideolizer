-- CreateTable
CREATE TABLE IF NOT EXISTS `GroupKid` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `weightKg` DOUBLE NULL,
    `heightCm` DOUBLE NULL,
    `test10minWatt` INTEGER NULL,
    `test1minWatt` INTEGER NULL,
    `thresholdHr` INTEGER NULL,
    `maxHr` INTEGER NULL,
    `ftp` INTEGER NULL,
    `powerZones` JSON NULL,
    `hrZones` JSON NULL,
    `lastTestFileName` VARCHAR(191) NULL,
    `lastTestAt` DATETIME(3) NULL,
    `coachId` VARCHAR(191) NULL,
    `tpAthleteId` VARCHAR(80) NULL,
    `syncStatus` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `GroupWorkoutFile` (
    `id` VARCHAR(191) NOT NULL,
    `kidId` VARCHAR(191) NOT NULL,
    `kidName` VARCHAR(191) NULL,
    `startedAt` DATETIME(3) NOT NULL,
    `endedAt` DATETIME(3) NOT NULL,
    `durationSec` INTEGER NOT NULL,
    `fileName` VARCHAR(191) NULL,
    `filePath` VARCHAR(191) NULL,
    `tcxContent` LONGTEXT NULL,
    `avgPower` INTEGER NULL,
    `avgHr` INTEGER NULL,
    `maxPower` INTEGER NULL,
    `maxHrReached` INTEGER NULL,
    `track` JSON NULL,
    `workoutPlan` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `GroupWorkoutLibraryItem` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `plan` JSON NOT NULL,
    `sourceFileName` VARCHAR(191) NULL,
    `coachId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Alter existing GroupKid (ignore error if column exists — use db push for additive sync)
-- Note: production sync via `npx prisma db push` is preferred for additive columns on Rackhost.

-- Indexes (safe re-run: ignore duplicate index errors on Rackhost if already present)
CREATE INDEX `GroupKid_coachId_idx` ON `GroupKid`(`coachId`);
CREATE INDEX `GroupKid_name_idx` ON `GroupKid`(`name`);
CREATE INDEX `GroupWorkoutFile_kidId_idx` ON `GroupWorkoutFile`(`kidId`);
CREATE INDEX `GroupWorkoutFile_startedAt_idx` ON `GroupWorkoutFile`(`startedAt`);
CREATE INDEX `GroupWorkoutLibraryItem_coachId_idx` ON `GroupWorkoutLibraryItem`(`coachId`);

-- FK: workout → kid (cascade delete)
ALTER TABLE `GroupWorkoutFile`
  ADD CONSTRAINT `GroupWorkoutFile_kidId_fkey`
  FOREIGN KEY (`kidId`) REFERENCES `GroupKid`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
