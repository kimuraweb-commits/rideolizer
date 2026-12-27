const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { sendMail, publicAppUrl } = require('./mail');

function isStaff(user) {
  return user.role === 'ADMIN' || user.role === 'ORGANIZER';
}

async function visibleRiderIds(prisma, user) {
  if (user.role === 'ADMIN') return null;
  if (user.role === 'ATHLETE') {
    const rider = await prisma.groupKid.findFirst({ where: { userId: user.id }, select: { id: true } });
    return rider ? [rider.id] : [];
  }
  if (user.role === 'ORGANIZER') {
    const links = await prisma.coachLink.findMany({
      where: { coachUserId: user.id, status: 'accepted' },
      select: { riderId: true },
    });
    return links.map((link) => link.riderId);
  }
  return [];
}

async function riderWhere(prisma, user) {
  const ids = await visibleRiderIds(prisma, user);
  if (ids == null) return {};
  if (!ids.length) return { id: '__none__' };
  return { id: { in: ids } };
}

async function canSeeRider(prisma, user, riderId) {
  const ids = await visibleRiderIds(prisma, user);
  if (ids == null || ids.includes(riderId)) return true;
  const own = await prisma.groupKid.findFirst({
    where: {
      id: riderId,
      OR: [
        { userId: user.id },
        ...(user.id === 'dev-admin' ? [{ userId: null, name: user.name || 'Admin', coachId: null }] : []),
      ],
    },
    select: { id: true },
  });
  return Boolean(own);
}

async function notifyUser(prisma, { userId, type, title, body, eventId, roomId, email, joinPath }) {
  if (!userId) return null;
  const row = await prisma.appNotification.create({
    data: { userId, type, title, body, eventId: eventId || null, roomId: roomId || null },
  });
  if (!email) return row;
  const link = joinPath ? `${publicAppUrl()}${joinPath}` : '';
  try {
    const sent = await sendMail({
      to: email,
      subject: title,
      text: link ? `${body}\n\nCsatlakozás: ${link}` : body,
    });
    if (sent) {
      await prisma.appNotification.update({ where: { id: row.id }, data: { emailedAt: new Date() } });
    }
  } catch (err) {
    console.error('notification email failed');
  }
  return row;
}

function eventDto(event) {
  return {
    id: event.id,
    title: event.title,
    notes: event.notes,
    scheduledAt: event.scheduledAt,
    durationMin: event.durationMin,
    createdByUserId: event.createdByUserId,
    hostUserId: event.hostUserId,
    startMode: event.startMode,
    rideMode: event.rideMode,
    routeId: event.routeId,
    routeName: event.routeName,
    plan: event.plan,
    roomId: event.roomId,
    status: event.status,
    participants: (event.participants || []).map((p) => ({
      riderId: p.riderId,
      userId: p.userId,
      status: p.status,
      name: p.name || null,
    })),
  };
}

async function loadVisibleEvents(prisma, user, from, to, riderId) {
  const ids = await visibleRiderIds(prisma, user);
  const where = {
    scheduledAt: { gte: from, lte: to },
    status: { not: 'cancelled' },
  };
  if (riderId) {
    if (!(await canSeeRider(prisma, user, riderId))) return [];
    where.participants = { some: { riderId } };
  } else if (ids) {
    where.participants = { some: { riderId: { in: ids.length ? ids : ['__none__'] } } };
  }
  const events = await prisma.calendarEvent.findMany({
    where,
    include: { participants: true },
    orderBy: { scheduledAt: 'asc' },
  });
  const riderIds = [...new Set(events.flatMap((event) => event.participants.map((p) => p.riderId)))];
  const riders = riderIds.length
    ? await prisma.groupKid.findMany({ where: { id: { in: riderIds } }, select: { id: true, name: true } })
    : [];
  const names = new Map(riders.map((rider) => [rider.id, rider.name]));
  return events.map((event) => eventDto({
    ...event,
    participants: event.participants.map((p) => ({ ...p, name: names.get(p.riderId) || null })),
  }));
}

async function createRoomForEvent(prisma, user, event, riderIds) {
  const room = await prisma.trainingRoom.create({
    data: {
      name: event.title,
      hostUserId: user.id,
      scheduledAt: event.scheduledAt,
      workoutName: event.plan?.name || event.title,
      plan: event.plan || null,
      eventId: event.id,
      startMode: event.startMode,
      rideMode: event.rideMode,
      routeId: event.routeId,
      status: event.startMode === 'scheduled' || event.startMode === 'day' ? 'planned' : 'open',
    },
  });
  await prisma.trainingRoomMember.create({
    data: {
      roomId: room.id,
      userId: user.id,
      displayName: user.name || user.email || 'Gazda',
    },
  });
  const riders = await prisma.groupKid.findMany({ where: { id: { in: riderIds } } });
  for (const rider of riders) {
    if (!rider.userId || rider.userId === user.id) continue;
    await prisma.trainingRoomMember.upsert({
      where: { roomId_userId: { roomId: room.id, userId: rider.userId } },
      update: { athleteId: rider.id, displayName: rider.name },
      create: {
        roomId: room.id,
        userId: rider.userId,
        athleteId: rider.id,
        displayName: rider.name,
      },
    });
  }
  const hours = event.startMode === 'scheduled' ? 24 * 7 : 48;
  const expiresAt = event.startMode === 'day'
    ? new Date(new Date(event.scheduledAt).getTime() + 24 * 3600 * 1000)
    : new Date(Date.now() + hours * 3600 * 1000);
  const token = crypto.randomBytes(24).toString('hex');
  const tokenRow = await prisma.trainingRoomToken.create({
    data: {
      roomId: room.id,
      token,
      createdBy: user.id,
      expiresAt,
    },
  });
  await prisma.calendarEvent.update({
    where: { id: event.id },
    data: { roomId: room.id, status: event.startMode === 'scheduled' || event.startMode === 'day' ? 'planned' : 'open' },
  });
  return { room, token: tokenRow.token, path: `/?roomToken=${tokenRow.token}` };
}

function mountCalendarApi(app, { prisma, authenticate }) {
  app.get('/api/me/coaches', authenticate, async (req, res) => {
    try {
      const links = await prisma.coachLink.findMany({
        where: { athleteUserId: req.user.id },
        orderBy: { createdAt: 'desc' },
      });
      const coaches = await prisma.user.findMany({
        where: { id: { in: links.map((link) => link.coachUserId) } },
        select: { id: true, name: true, email: true, role: true },
      });
      const byId = new Map(coaches.map((coach) => [coach.id, coach]));
      res.json(links.map((link) => ({
        id: link.id,
        status: link.status,
        coach: byId.get(link.coachUserId) || null,
      })));
    } catch (err) {
      res.status(500).json({ error: 'A szervezők nem tölthetők be.' });
    }
  });

  app.post('/api/me/coaches', authenticate, async (req, res) => {
    try {
      if (req.user.role !== 'ATHLETE') return res.status(403).json({ error: 'Szervezőt a sportoló adhat hozzá.' });
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!email) return res.status(400).json({ error: 'Az e-mail kötelező.' });
      const coach = await prisma.user.findUnique({ where: { email } });
      if (!coach || (coach.role !== 'ORGANIZER' && coach.role !== 'ADMIN')) {
        return res.status(404).json({ error: 'Nincs ilyen szervező vagy admin.' });
      }
      const rider = await prisma.groupKid.findFirst({ where: { userId: req.user.id } });
      if (!rider) return res.status(400).json({ error: 'Nincs sportolóprofil.' });
      const link = await prisma.coachLink.upsert({
        where: { athleteUserId_coachUserId: { athleteUserId: req.user.id, coachUserId: coach.id } },
        update: { status: 'pending', requestedByUserId: req.user.id, respondedAt: null, riderId: rider.id },
        create: {
          athleteUserId: req.user.id,
          riderId: rider.id,
          coachUserId: coach.id,
          status: 'pending',
          requestedByUserId: req.user.id,
        },
      });
      await notifyUser(prisma, {
        userId: coach.id,
        type: 'coach_request',
        title: 'Új sportolókapcsolat',
        body: `${req.user.name || req.user.email} kapcsolódni szeretne.`,
        email: coach.email,
      });
      res.json({ id: link.id, status: link.status });
    } catch (err) {
      console.error('coach request', err);
      res.status(500).json({ error: 'A kapcsolódás nem sikerült.' });
    }
  });

  app.get('/api/coach/athletes', authenticate, async (req, res) => {
    try {
      if (!isStaff(req.user)) return res.status(403).json({ error: 'Ehhez szervezői jog kell.' });
      const where = await riderWhere(prisma, req.user);
      const riders = await prisma.groupKid.findMany({
        where,
        orderBy: { name: 'asc' },
        include: { user: { select: { email: true } } },
      });
      const pending = req.user.role === 'ADMIN'
        ? await prisma.coachLink.findMany({ where: { status: 'pending' } })
        : await prisma.coachLink.findMany({ where: { coachUserId: req.user.id, status: 'pending' } });
      const pendingUsers = pending.length
        ? await prisma.user.findMany({
          where: { id: { in: pending.map((link) => link.athleteUserId) } },
          select: { id: true, name: true, email: true },
        })
        : [];
      const pendingByUser = new Map(pendingUsers.map((user) => [user.id, user]));
      res.json({
        athletes: riders.map((rider) => ({
          id: rider.id,
          userId: rider.userId,
          name: rider.name,
          email: rider.user?.email || null,
          ftp: rider.ftp,
          weightKg: rider.weightKg,
          maxHr: rider.maxHr,
        })),
        pending: pending.map((link) => ({
          id: link.id,
          athleteUserId: link.athleteUserId,
          riderId: link.riderId,
          name: pendingByUser.get(link.athleteUserId)?.name || 'Sportoló',
          email: pendingByUser.get(link.athleteUserId)?.email || null,
        })),
      });
    } catch (err) {
      console.error('coach athletes failed', err && err.message ? err.message : err);
      res.status(500).json({ error: 'A sportolók nem tölthetők be.' });
    }
  });

  app.post('/api/coach/athletes', authenticate, async (req, res) => {
    try {
      if (!isStaff(req.user)) return res.status(403).json({ error: 'Sportolót szervező vagy admin hozhat létre.' });
      const name = String(req.body?.name || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      if (!name || !email || password.length < 6) {
        return res.status(400).json({ error: 'Név, e-mail és legalább 6 karakteres jelszó kell.' });
      }
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) return res.status(409).json({ error: 'Ez az e-mail már foglalt.' });
      const passwordHash = await bcrypt.hash(password, 10);
      const user = await prisma.user.create({
        data: { email, name, role: 'ATHLETE', passwordHash },
      });
      const rider = await prisma.groupKid.create({
        data: {
          userId: user.id,
          name,
          ftp: req.body?.ftp != null ? Math.round(Number(req.body.ftp)) : null,
          weightKg: req.body?.weightKg != null ? Number(req.body.weightKg) : null,
          coachId: req.user.id === 'dev-admin' ? null : req.user.id,
        },
      });
      if (req.user.id !== 'dev-admin') {
        await prisma.coachLink.create({
          data: {
            athleteUserId: user.id,
            riderId: rider.id,
            coachUserId: req.user.id,
            status: 'accepted',
            requestedByUserId: req.user.id,
            respondedAt: new Date(),
          },
        });
      }
      res.json({ id: rider.id, userId: user.id, name: rider.name, email: user.email });
    } catch (err) {
      console.error('create athlete', err);
      res.status(500).json({ error: 'A sportoló nem hozható létre.' });
    }
  });

  app.post('/api/coach/links/:id/accept', authenticate, async (req, res) => {
    try {
      if (!isStaff(req.user)) return res.status(403).json({ error: 'Nincs jog.' });
      const link = await prisma.coachLink.findUnique({ where: { id: req.params.id } });
      if (!link) return res.status(404).json({ error: 'A kérés nem található.' });
      if (req.user.role !== 'ADMIN' && link.coachUserId !== req.user.id) {
        return res.status(403).json({ error: 'Nincs jog.' });
      }
      const updated = await prisma.coachLink.update({
        where: { id: link.id },
        data: { status: 'accepted', respondedAt: new Date() },
      });
      await prisma.groupKid.update({
        where: { id: link.riderId },
        data: { coachId: link.coachUserId },
      });
      res.json({ id: updated.id, status: updated.status });
    } catch (err) {
      res.status(500).json({ error: 'A kérés nem fogadható el.' });
    }
  });

  app.post('/api/coach/links/:id/reject', authenticate, async (req, res) => {
    try {
      if (!isStaff(req.user)) return res.status(403).json({ error: 'Nincs jog.' });
      const link = await prisma.coachLink.findUnique({ where: { id: req.params.id } });
      if (!link) return res.status(404).json({ error: 'A kérés nem található.' });
      if (req.user.role !== 'ADMIN' && link.coachUserId !== req.user.id) {
        return res.status(403).json({ error: 'Nincs jog.' });
      }
      const updated = await prisma.coachLink.update({
        where: { id: link.id },
        data: { status: 'rejected', respondedAt: new Date() },
      });
      res.json({ id: updated.id, status: updated.status });
    } catch (err) {
      res.status(500).json({ error: 'A kérés nem utasítható el.' });
    }
  });

  app.get('/api/calendar', authenticate, async (req, res) => {
    try {
      const from = new Date(String(req.query.from || ''));
      const to = new Date(String(req.query.to || ''));
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        return res.status(400).json({ error: 'Az időszak érvénytelen.' });
      }
      const riderId = req.query.riderId ? String(req.query.riderId) : null;
      const events = await loadVisibleEvents(prisma, req.user, from, to, riderId);
      const ids = riderId ? [riderId] : await visibleRiderIds(prisma, req.user);
      const workoutWhere = {
        startedAt: { gte: from, lte: to },
        ...(ids ? { kidId: { in: ids.length ? ids : ['__none__'] } } : {}),
        OR: [{ eventId: null }, { NOT: { eventId: { startsWith: 'teszt_' } } }],
      };
      const workouts = await prisma.groupWorkoutFile.findMany({
        where: workoutWhere,
        orderBy: { startedAt: 'asc' },
        take: 400,
        select: {
          id: true,
          kidId: true,
          kidName: true,
          startedAt: true,
          durationSec: true,
          avgPower: true,
          avgHr: true,
          maxPower: true,
          fileName: true,
          eventId: true,
        },
      });
      res.json({
        events,
        workouts: workouts.map((row) => ({
          id: row.id,
          kidId: row.kidId,
          kidName: row.kidName,
          startedAt: row.startedAt,
          durationSec: row.durationSec,
          avgPower: row.avgPower,
          avgHr: row.avgHr,
          maxPower: row.maxPower,
          fileName: row.fileName,
          eventId: row.eventId,
        })),
      });
    } catch (err) {
      console.error('calendar', err);
      res.status(500).json({ error: 'A naptár nem tölthető be.' });
    }
  });

  app.post('/api/calendar', authenticate, async (req, res) => {
    try {
      const body = req.body || {};
      const title = String(body.title || '').trim() || 'Edzés';
      const scheduledAt = new Date(body.scheduledAt || Date.now());
      if (Number.isNaN(scheduledAt.getTime())) return res.status(400).json({ error: 'Az időpont érvénytelen.' });
      const startMode = ['local', 'online', 'scheduled', 'day'].includes(body.startMode) ? body.startMode : 'scheduled';
      const rideMode = body.rideMode === 'workout' ? 'workout' : 'freeride';
      let riderIds = Array.isArray(body.riderIds) ? body.riderIds.map(String) : [];
      if (req.user.role === 'ATHLETE') {
        const own = await prisma.groupKid.findFirst({ where: { userId: req.user.id } });
        if (!own) return res.status(400).json({ error: 'Nincs sportolóprofil.' });
        riderIds = [own.id];
      }
      if (!riderIds.length) return res.status(400).json({ error: 'Válassz legalább egy sportolót.' });
      for (const riderId of riderIds) {
        if (!(await canSeeRider(prisma, req.user, riderId))) {
          return res.status(403).json({ error: 'Ehhez a sportolóhoz nincs jogod.' });
        }
      }
      const riders = await prisma.groupKid.findMany({ where: { id: { in: riderIds } } });
      const event = await prisma.calendarEvent.create({
        data: {
          title,
          notes: body.notes ? String(body.notes).slice(0, 2000) : null,
          scheduledAt,
          durationMin: body.durationMin != null ? Math.round(Number(body.durationMin)) : null,
          createdByUserId: req.user.id,
          hostUserId: req.user.id,
          startMode,
          rideMode,
          routeId: body.routeId ? String(body.routeId) : null,
          routeName: body.routeName ? String(body.routeName) : null,
          plan: body.plan || null,
          status: startMode === 'scheduled' || startMode === 'day' ? 'planned' : 'open',
          participants: {
            create: riders.map((rider) => ({
              riderId: rider.id,
              userId: rider.userId,
              status: 'invited',
            })),
          },
        },
        include: { participants: true },
      });

      let share = null;
      const wantsRoom = startMode !== 'local' || body.createRoom === true;
      if (wantsRoom) {
        share = await createRoomForEvent(prisma, req.user, event, riderIds);
      }

      const when = scheduledAt.toLocaleString('hu-HU');
      for (const rider of riders) {
        if (!rider.userId || rider.userId === req.user.id) continue;
        const athlete = await prisma.user.findUnique({ where: { id: rider.userId }, select: { email: true } });
        await notifyUser(prisma, {
          userId: rider.userId,
          type: 'workout_planned',
          title: `Új edzés: ${title}`,
          body: `${title} · ${when}${event.routeName ? ` · ${event.routeName}` : ''}`,
          eventId: event.id,
          roomId: share?.room.id || null,
          email: athlete?.email,
          joinPath: share?.path,
        });
      }

      const fresh = await prisma.calendarEvent.findUnique({ where: { id: event.id }, include: { participants: true } });
      res.json({
        event: eventDto(fresh),
        roomId: share?.room.id || null,
        token: share?.token || null,
        path: share?.path || null,
      });
    } catch (err) {
      console.error('create calendar', err);
      res.status(500).json({ error: 'Az edzés nem hozható létre.' });
    }
  });

  app.post('/api/calendar/:id/share', authenticate, async (req, res) => {
    try {
      const event = await prisma.calendarEvent.findUnique({
        where: { id: req.params.id },
        include: { participants: true },
      });
      if (!event) return res.status(404).json({ error: 'Az edzés nem található.' });
      const own = event.participants.some((p) => p.userId === req.user.id) || event.hostUserId === req.user.id || req.user.role === 'ADMIN';
      if (!own) return res.status(403).json({ error: 'Nincs jog.' });
      if (event.roomId) {
        const token = await prisma.trainingRoomToken.findFirst({
          where: { roomId: event.roomId, revokedAt: null, expiresAt: { gt: new Date() } },
          orderBy: { createdAt: 'desc' },
        });
        if (token) return res.json({ roomId: event.roomId, token: token.token, path: `/?roomToken=${token.token}` });
      }
      const share = await createRoomForEvent(prisma, req.user, event, event.participants.map((p) => p.riderId));
      res.json({ roomId: share.room.id, token: share.token, path: share.path });
    } catch (err) {
      res.status(500).json({ error: 'A megosztás nem sikerült.' });
    }
  });

  app.get('/api/notifications', authenticate, async (req, res) => {
    try {
      const rows = await prisma.appNotification.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: 'desc' },
        take: 40,
      });
      res.json(rows.map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        eventId: row.eventId,
        roomId: row.roomId,
        readAt: row.readAt,
        createdAt: row.createdAt,
      })));
    } catch (err) {
      res.status(500).json({ error: 'Az értesítések nem tölthetők be.' });
    }
  });

  app.post('/api/notifications/:id/read', authenticate, async (req, res) => {
    try {
      const row = await prisma.appNotification.findUnique({ where: { id: req.params.id } });
      if (!row || row.userId !== req.user.id) return res.status(404).json({ error: 'Az értesítés nem található.' });
      const updated = await prisma.appNotification.update({
        where: { id: row.id },
        data: { readAt: row.readAt || new Date() },
      });
      res.json({ id: updated.id, readAt: updated.readAt });
    } catch (err) {
      res.status(500).json({ error: 'Az értesítés nem jelölhető olvasottnak.' });
    }
  });
}

module.exports = { mountCalendarApi, visibleRiderIds, riderWhere, canSeeRider };
