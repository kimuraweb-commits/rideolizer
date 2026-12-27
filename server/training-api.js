/**
 * Edzőközpontú beltéri edzés: profil, csoportok, szobák, token, élő állapot.
 * A szervező szobát hozhat létre, más sportoló élő egészségadatát nem kapja meg.
 */
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const liveRooms = new Map();

function roomState(roomId) {
  if (!liveRooms.has(roomId)) liveRooms.set(roomId, new Map());
  return liveRooms.get(roomId);
}

function publicRider(rider, viewer) {
  const base = {
    userId: rider.userId,
    name: rider.name,
    elapsedSec: rider.elapsedSec || 0,
    stepName: rider.stepName || null,
    connected: rider.connected !== false,
    started: Boolean(rider.started),
    routeDistanceM: rider.routeDistanceM ?? 0,
    routeSpeedKmh: rider.routeSpeedKmh ?? 0,
  };
  if (!viewer.seeHealth) {
    return { ...base, healthHidden: true };
  }
  return {
    ...base,
    healthHidden: false,
    power: rider.power ?? null,
    targetWatt: rider.targetWatt ?? null,
    heartRate: rider.heartRate ?? null,
    cadence: rider.cadence ?? null,
    ftp: rider.ftp ?? null,
  };
}

function viewerRights(user, room, athleteCoachId, consent) {
  const role = user.role;
  if (role === 'ADMIN') return { seeHealth: true, host: true };
  if (role === 'ORGANIZER') {
    const owns = !athleteCoachId || athleteCoachId === user.id;
    return { seeHealth: Boolean(owns && consent), host: room.hostUserId === user.id };
  }
  return { seeHealth: false, host: false };
}

async function athleteForUser(prisma, user) {
  if (!user) return null;
  const rider = await prisma.groupKid.findFirst({ where: { userId: user.id } });
  if (!rider) return null;
  return {
    id: rider.id,
    name: rider.name,
    currentFtp: rider.ftp || 150,
    weight: rider.weightKg || 70,
    maxHr: rider.maxHr || 180,
    coachId: rider.coachId || null,
  };
}

async function consentFor(prisma, athleteId, coachId) {
  if (!athleteId || !coachId) return false;
  const row = await prisma.trainingConsent.findUnique({
    where: { athleteId_coachId: { athleteId, coachId } },
  });
  return Boolean(row?.liveAllowed);
}

function canHostRoom(user) {
  return user.role === 'ADMIN' || user.role === 'ORGANIZER' || user.role === 'ATHLETE';
}

function mountTrainingApi(app, { prisma, authenticate, jwt, jwtSecret }) {
  app.get('/api/training/consent', authenticate, async (req, res) => {
    try {
      const athlete = await athleteForUser(prisma, req.user);
      if (!athlete?.coachId) return res.json({ liveAllowed: false, coachId: null });
      const liveAllowed = await consentFor(prisma, athlete.id, athlete.coachId);
      res.json({ liveAllowed, coachId: athlete.coachId });
    } catch (err) {
      res.status(500).json({ error: 'A hozzájárulás nem tölthető be.' });
    }
  });

  app.post('/api/training/consent', authenticate, async (req, res) => {
    try {
      const athlete = await athleteForUser(prisma, req.user);
      if (!athlete?.coachId) return res.status(400).json({ error: 'Nincs hozzárendelt edző.' });
      const liveAllowed = Boolean(req.body?.liveAllowed);
      const row = await prisma.trainingConsent.upsert({
        where: { athleteId_coachId: { athleteId: athlete.id, coachId: athlete.coachId } },
        update: { liveAllowed },
        create: { athleteId: athlete.id, coachId: athlete.coachId, liveAllowed },
      });
      res.json({ liveAllowed: row.liveAllowed, coachId: row.coachId });
    } catch (err) {
      res.status(500).json({ error: 'A hozzájárulás nem menthető.' });
    }
  });

  app.get('/api/training/rooms', authenticate, async (req, res) => {
    try {
      const rooms = await prisma.trainingRoom.findMany({
        where: {
          OR: [
            { hostUserId: req.user.id },
            { members: { some: { userId: req.user.id } } },
          ],
        },
        orderBy: { scheduledAt: 'desc' },
        take: 40,
        include: { members: true },
      });
      res.json(rooms.map((room) => ({
        id: room.id,
        name: room.name,
        scheduledAt: room.scheduledAt,
        workoutName: room.workoutName,
        hostUserId: room.hostUserId,
        memberCount: room.members.length,
      })));
    } catch (err) {
      res.status(500).json({ error: 'A szobák nem tölthetők be.' });
    }
  });

  app.post('/api/training/rooms', authenticate, async (req, res) => {
    try {
      if (!canHostRoom(req.user)) return res.status(403).json({ error: 'Szobát bejelentkezett felhasználó hozhat létre.' });
      const name = String(req.body?.name || '').trim();
      const scheduledAt = new Date(req.body?.scheduledAt || Date.now());
      if (!name) return res.status(400).json({ error: 'A szoba neve kötelező.' });
      if (Number.isNaN(scheduledAt.getTime())) return res.status(400).json({ error: 'Az időpont érvénytelen.' });
      const room = await prisma.trainingRoom.create({
        data: {
          name,
          hostUserId: req.user.id,
          scheduledAt,
          workoutName: req.body?.workoutName || req.body?.plan?.name || null,
          plan: req.body?.plan || null,
          eventId: req.body?.eventId || null,
          startMode: req.body?.startMode || null,
          rideMode: req.body?.rideMode || null,
          routeId: req.body?.routeId || null,
          status: req.body?.status || 'open',
        },
      });
      await prisma.trainingRoomMember.create({
        data: {
          roomId: room.id,
          userId: req.user.id,
          displayName: req.user.name || req.user.email || 'Gazda',
        },
      });
      res.json({
        id: room.id,
        name: room.name,
        scheduledAt: room.scheduledAt,
        workoutName: room.workoutName,
        plan: room.plan,
        hostUserId: room.hostUserId,
      });
    } catch (err) {
      console.error('create room', err);
      res.status(500).json({ error: 'A szoba nem hozható létre.' });
    }
  });

  async function loadRoomForUser(req, roomId) {
    const room = await prisma.trainingRoom.findUnique({
      where: { id: roomId },
      include: { members: true },
    });
    if (!room) return { error: 404 };
    const member = room.members.some((m) => m.userId === req.user.id);
    const host = room.hostUserId === req.user.id || req.user.role === 'ADMIN';
    if (!member && !host) return { error: 403, room };
    return { room, host };
  }

  app.get('/api/training/rooms/:id', authenticate, async (req, res) => {
    try {
      const loaded = await loadRoomForUser(req, req.params.id);
      if (loaded.error === 404) return res.status(404).json({ error: 'A szoba nem található.' });
      if (loaded.error === 403) return res.status(403).json({ error: 'Ehhez a szobához nincs meghívód.' });
      const room = loaded.room;
      res.json({
        id: room.id,
        name: room.name,
        scheduledAt: room.scheduledAt,
        workoutName: room.workoutName,
        plan: room.plan,
        hostUserId: room.hostUserId,
        eventId: room.eventId,
        startMode: room.startMode,
        rideMode: room.rideMode,
        routeId: room.routeId,
        status: room.status,
        members: room.members.map((m) => ({ userId: m.userId, name: m.displayName })),
      });
    } catch (err) {
      res.status(500).json({ error: 'A szoba nem tölthető be.' });
    }
  });

  app.post('/api/training/rooms/:id/join', authenticate, async (req, res) => {
    try {
      const room = await prisma.trainingRoom.findUnique({ where: { id: req.params.id } });
      if (!room) return res.status(404).json({ error: 'A szoba nem található.' });
      const athlete = await athleteForUser(prisma, req.user);
      const displayName = athlete?.name || req.user.name || req.user.email;
      await prisma.trainingRoomMember.upsert({
        where: { roomId_userId: { roomId: room.id, userId: req.user.id } },
        update: { displayName, athleteId: athlete?.id || null },
        create: {
          roomId: room.id,
          userId: req.user.id,
          athleteId: athlete?.id || null,
          displayName,
        },
      });
      res.json({ ok: true, roomId: room.id });
    } catch (err) {
      res.status(500).json({ error: 'A csatlakozás nem sikerült.' });
    }
  });

  app.post('/api/training/rooms/:id/tokens', authenticate, async (req, res) => {
    try {
      const room = await prisma.trainingRoom.findUnique({ where: { id: req.params.id } });
      if (!room) return res.status(404).json({ error: 'A szoba nem található.' });
      if (req.user.role !== 'ADMIN' && room.hostUserId !== req.user.id) {
        return res.status(403).json({ error: 'Tokent a szoba gazdája készíthet.' });
      }
      const hours = Math.min(24 * 14, Math.max(1, Number(req.body?.hours) || 48));
      const token = crypto.randomBytes(24).toString('hex');
      const expiresAt = room.startMode === 'day'
        ? new Date(new Date(room.scheduledAt).getTime() + 24 * 3600 * 1000)
        : new Date(Date.now() + hours * 3600 * 1000);
      const row = await prisma.trainingRoomToken.create({
        data: {
          roomId: room.id,
          token,
          createdBy: req.user.id,
          expiresAt,
        },
      });
      res.json({
        id: row.id,
        token: row.token,
        expiresAt: row.expiresAt,
        path: `/?roomToken=${row.token}`,
      });
    } catch (err) {
      res.status(500).json({ error: 'A token nem hozható létre.' });
    }
  });

  app.get('/api/training/rooms/:id/tokens', authenticate, async (req, res) => {
    try {
      const room = await prisma.trainingRoom.findUnique({ where: { id: req.params.id } });
      if (!room) return res.status(404).json({ error: 'A szoba nem található.' });
      if (req.user.role !== 'ADMIN' && room.hostUserId !== req.user.id) {
        return res.status(403).json({ error: 'Nincs jog a tokenekhez.' });
      }
      const tokens = await prisma.trainingRoomToken.findMany({
        where: { roomId: room.id },
        orderBy: { createdAt: 'desc' },
      });
      res.json(tokens.map((t) => ({
        id: t.id,
        token: t.token,
        expiresAt: t.expiresAt,
        revokedAt: t.revokedAt,
        path: `/?roomToken=${t.token}`,
      })));
    } catch (err) {
      res.status(500).json({ error: 'A tokenek nem tölthetők be.' });
    }
  });

  app.post('/api/training/tokens/:id/revoke', authenticate, async (req, res) => {
    try {
      const row = await prisma.trainingRoomToken.findUnique({ where: { id: req.params.id } });
      if (!row) return res.status(404).json({ error: 'A token nem található.' });
      const room = await prisma.trainingRoom.findUnique({ where: { id: row.roomId } });
      if (req.user.role !== 'ADMIN' && room?.hostUserId !== req.user.id) {
        return res.status(403).json({ error: 'Nincs jog a visszavonáshoz.' });
      }
      const updated = await prisma.trainingRoomToken.update({
        where: { id: row.id },
        data: { revokedAt: new Date() },
      });
      res.json({ id: updated.id, revokedAt: updated.revokedAt });
    } catch (err) {
      res.status(500).json({ error: 'A token nem vonható vissza.' });
    }
  });

  app.get('/api/training/join/:token', authenticate, async (req, res) => {
    try {
      const row = await prisma.trainingRoomToken.findUnique({ where: { token: req.params.token } });
      if (!row || row.revokedAt || row.expiresAt.getTime() < Date.now()) {
        return res.status(404).json({ error: 'A meghívó lejárt vagy vissza lett vonva.' });
      }
      const room = await prisma.trainingRoom.findUnique({ where: { id: row.roomId } });
      if (!room) return res.status(404).json({ error: 'A szoba nem található.' });
      if (room.startMode === 'day' && Date.now() >= new Date(room.scheduledAt).getTime() + 24 * 3600 * 1000) {
        return res.status(404).json({ error: 'A napi token lejárt.' });
      }
      res.json({
        roomId: room.id,
        name: room.name,
        scheduledAt: room.scheduledAt,
        workoutName: room.workoutName,
        eventId: room.eventId,
        startMode: room.startMode,
        rideMode: room.rideMode,
        routeId: room.routeId,
        plan: room.plan,
      });
    } catch (err) {
      res.status(500).json({ error: 'A meghívó nem ellenőrizhető.' });
    }
  });

  app.post('/api/training/join/:token', authenticate, async (req, res) => {
    try {
      const row = await prisma.trainingRoomToken.findUnique({ where: { token: req.params.token } });
      if (!row || row.revokedAt || row.expiresAt.getTime() < Date.now()) {
        return res.status(404).json({ error: 'A meghívó lejárt vagy vissza lett vonva.' });
      }
      const room = await prisma.trainingRoom.findUnique({ where: { id: row.roomId } });
      if (room?.startMode === 'day' && Date.now() >= new Date(room.scheduledAt).getTime() + 24 * 3600 * 1000) {
        return res.status(404).json({ error: 'A napi token lejárt.' });
      }
      const athlete = await athleteForUser(prisma, req.user);
      const displayName = athlete?.name || req.user.name || req.user.email;
      await prisma.trainingRoomMember.upsert({
        where: { roomId_userId: { roomId: row.roomId, userId: req.user.id } },
        update: { displayName, athleteId: athlete?.id || null },
        create: {
          roomId: row.roomId,
          userId: req.user.id,
          athleteId: athlete?.id || null,
          displayName,
        },
      });
      res.json({ ok: true, roomId: row.roomId });
    } catch (err) {
      res.status(500).json({ error: 'A csatlakozás nem sikerült.' });
    }
  });

  return { roomState };
}

function attachTrainingLive(server, { prisma, jwt, jwtSecret }) {
  const wss = new WebSocketServer({ server, path: '/api/training/live' });

  async function userFromToken(token) {
    const payload = jwt.verify(token, jwtSecret);
    const userId = payload.sub || payload.id;
    if (userId === 'dev-admin') {
      return { id: 'dev-admin', role: 'ADMIN', name: 'Admin', email: 'admin' };
    }
    return prisma.user.findUnique({ where: { id: userId } });
  }

  function broadcast(roomId) {
    const state = roomState(roomId);
    for (const client of wss.clients) {
      if (client.readyState !== 1 || client.roomId !== roomId) continue;
      const riders = [];
      for (const rider of state.values()) {
        const rights = viewerRights(client.user, client.room, rider.coachId, rider.consent);
        const own = rider.userId === client.user.id;
        riders.push(publicRider(rider, { seeHealth: own || rights.seeHealth }));
      }
      client.send(JSON.stringify({ type: 'room', riders }));
    }
  }

  wss.on('connection', async (socket, req) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const token = url.searchParams.get('token');
      const roomId = url.searchParams.get('roomId');
      if (!token || !roomId) {
        socket.close();
        return;
      }
      const user = await userFromToken(token);
      const room = await prisma.trainingRoom.findUnique({
        where: { id: roomId },
        include: { members: true },
      });
      if (!user || !room) {
        socket.close();
        return;
      }
      const allowed = room.hostUserId === user.id
        || user.role === 'ADMIN'
        || room.members.some((m) => m.userId === user.id);
      if (!allowed) {
        socket.close();
        return;
      }
      const athlete = await athleteForUser(prisma, user);
      const consent = athlete?.coachId ? await consentFor(prisma, athlete.id, athlete.coachId) : false;
      socket.user = user;
      socket.room = room;
      socket.roomId = roomId;
      const state = roomState(roomId);
      const prev = state.get(user.id) || {};
      state.set(user.id, {
        ...prev,
        userId: user.id,
        name: athlete?.name || user.name || user.email,
        coachId: athlete?.coachId || null,
        consent,
        ftp: athlete?.currentFtp || prev.ftp || null,
        connected: true,
      });
      broadcast(roomId);

      socket.on('message', (raw) => {
        let msg;
        try { msg = JSON.parse(String(raw)); } catch { return; }
        if (msg.type !== 'sample') return;
        const current = state.get(user.id) || { userId: user.id };
        state.set(user.id, {
          ...current,
          elapsedSec: Number(msg.elapsedSec) || 0,
          power: msg.power == null ? null : Number(msg.power),
          targetWatt: msg.targetWatt == null ? null : Number(msg.targetWatt),
          heartRate: msg.heartRate == null ? null : Number(msg.heartRate),
          cadence: msg.cadence == null ? null : Number(msg.cadence),
          routeDistanceM: msg.routeDistanceM == null ? (current.routeDistanceM || 0) : Math.max(0, Number(msg.routeDistanceM) || 0),
          routeSpeedKmh: msg.routeSpeedKmh == null ? (current.routeSpeedKmh || 0) : Math.max(0, Number(msg.routeSpeedKmh) || 0),
          stepName: msg.stepName || null,
          started: true,
          connected: true,
          updatedAt: Date.now(),
        });
        broadcast(roomId);
      });

      socket.on('close', () => {
        const current = state.get(user.id);
        if (current) state.set(user.id, { ...current, connected: false });
        broadcast(roomId);
      });
    } catch (err) {
      console.error('training live', err);
      try { socket.close(); } catch { /* */ }
    }
  });
}

module.exports = { mountTrainingApi, attachTrainingLive };
