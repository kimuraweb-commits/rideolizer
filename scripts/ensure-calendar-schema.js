/**
 * Csak rz_* táblákat hoz létre vagy bővít. Nem futtat prisma db push-t.
 */
const { prisma } = require('../server/prismaClient');

async function tableExists(name) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${name}'`
  );
  return Number(rows[0]?.c || 0) > 0;
}

async function columnExists(table, column) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${table}' AND COLUMN_NAME = '${column}'`
  );
  return Number(rows[0]?.c || 0) > 0;
}

async function addColumn(table, column, ddl) {
  if (await columnExists(table, column)) return;
  await prisma.$executeRawUnsafe(`ALTER TABLE \`${table}\` ADD COLUMN ${ddl}`);
  console.log(`added ${table}.${column}`);
}

async function main() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS rz_coach_link (
      id VARCHAR(191) NOT NULL,
      athleteUserId VARCHAR(191) NOT NULL,
      riderId VARCHAR(191) NOT NULL,
      coachUserId VARCHAR(191) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'pending',
      requestedByUserId VARCHAR(191) NOT NULL,
      createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      respondedAt DATETIME(3) NULL,
      PRIMARY KEY (id),
      UNIQUE KEY rz_coach_link_athlete_coach (athleteUserId, coachUserId),
      KEY rz_coach_link_coach (coachUserId),
      KEY rz_coach_link_rider (riderId)
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS rz_calendar_event (
      id VARCHAR(191) NOT NULL,
      title VARCHAR(191) NOT NULL,
      notes TEXT NULL,
      scheduledAt DATETIME(3) NOT NULL,
      durationMin INT NULL,
      createdByUserId VARCHAR(191) NOT NULL,
      hostUserId VARCHAR(191) NOT NULL,
      startMode VARCHAR(20) NOT NULL,
      rideMode VARCHAR(20) NOT NULL,
      routeId VARCHAR(191) NULL,
      routeName VARCHAR(191) NULL,
      plan JSON NULL,
      roomId VARCHAR(191) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'planned',
      createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updatedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (id),
      KEY rz_calendar_event_when (scheduledAt),
      KEY rz_calendar_event_host (hostUserId),
      KEY rz_calendar_event_room (roomId)
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS rz_calendar_participant (
      id VARCHAR(191) NOT NULL,
      eventId VARCHAR(191) NOT NULL,
      riderId VARCHAR(191) NOT NULL,
      userId VARCHAR(191) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'invited',
      PRIMARY KEY (id),
      UNIQUE KEY rz_calendar_participant_event_rider (eventId, riderId),
      KEY rz_calendar_participant_user (userId),
      KEY rz_calendar_participant_rider (riderId),
      CONSTRAINT rz_calendar_participant_event FOREIGN KEY (eventId) REFERENCES rz_calendar_event(id) ON DELETE CASCADE
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS rz_notification (
      id VARCHAR(191) NOT NULL,
      userId VARCHAR(191) NOT NULL,
      type VARCHAR(40) NOT NULL,
      title VARCHAR(191) NOT NULL,
      body TEXT NOT NULL,
      eventId VARCHAR(191) NULL,
      roomId VARCHAR(191) NULL,
      readAt DATETIME(3) NULL,
      emailedAt DATETIME(3) NULL,
      createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (id),
      KEY rz_notification_user (userId, createdAt)
    )
  `);

  if (await tableExists('rz_room')) {
    await addColumn('rz_room', 'eventId', 'eventId VARCHAR(191) NULL');
    await addColumn('rz_room', 'startMode', 'startMode VARCHAR(20) NULL');
    await addColumn('rz_room', 'rideMode', 'rideMode VARCHAR(20) NULL');
    await addColumn('rz_room', 'routeId', 'routeId VARCHAR(191) NULL');
    await addColumn('rz_room', 'status', 'status VARCHAR(20) NULL');
  }
  if (await tableExists('rz_route')) {
    await addColumn('rz_route', 'world', 'world VARCHAR(32) NULL');
  }
  if (await tableExists('rz_workout_file')) {
    await addColumn('rz_workout_file', 'eventId', 'eventId VARCHAR(191) NULL');
  }

  const coaches = await prisma.user.findMany({
    where: { role: { in: ['ADMIN', 'ORGANIZER'] } },
    select: { id: true, role: true },
  });
  const coachIds = new Set(coaches.map((coach) => coach.id));
  const organizers = coaches.filter((coach) => coach.role === 'ORGANIZER');
  const riders = await prisma.groupKid.findMany({
    where: { userId: { not: null } },
    select: { id: true, userId: true, coachId: true },
  });
  let linked = 0;
  for (const rider of riders) {
    if (!rider.userId) continue;
    const targets = [];
    if (rider.coachId && coachIds.has(rider.coachId)) targets.push(rider.coachId);
    else if (organizers.length === 1) targets.push(organizers[0].id);
    for (const coachUserId of targets) {
      const existing = await prisma.coachLink.findUnique({
        where: { athleteUserId_coachUserId: { athleteUserId: rider.userId, coachUserId } },
      });
      if (existing) continue;
      await prisma.coachLink.create({
        data: {
          athleteUserId: rider.userId,
          riderId: rider.id,
          coachUserId,
          status: 'accepted',
          requestedByUserId: coachUserId,
          respondedAt: new Date(),
        },
      });
      if (!rider.coachId || !coachIds.has(rider.coachId)) {
        await prisma.groupKid.update({ where: { id: rider.id }, data: { coachId: coachUserId } });
      }
      linked += 1;
    }
  }
  console.log(`calendar schema ready, backfilled links: ${linked}`);
}

main()
  .catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => {});
  });
