const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const { prisma } = require('./prismaClient');
const { mountTrainingApi, attachTrainingLive } = require('./training-api');
const { mountCalendarApi, riderWhere, canSeeRider } = require('./calendar-api');
const { resolveCoachUserId, createAthleteLogin, linkAthleteToCoach } = require('./athleteAccount');
const { registerAccount } = require('./registerAccount');
const { buildGroupTcx } = require('./groupTcx');
const { sendMail, publicAppUrl } = require('./mail');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '.env.local'), override: !process.env.RENDER });

const app = express();
const PORT = Number(process.env.PORT) || 3002;
const JWT_SECRET = process.env.AUTH_JWT_SECRET || 'dev-secret-change-me';

app.use(cors());
app.use(express.json({ limit: '50mb' }));

const distPath = path.join(__dirname, '..', 'dist');
const hasFrontendBuild = fs.existsSync(path.join(distPath, 'index.html'));
if (hasFrontendBuild) app.use(express.static(distPath));

function toFrontendUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return {
    ...rest,
    role: rest.role?.toLowerCase?.() || rest.role,
    createdAt: rest.createdAt instanceof Date ? rest.createdAt.toISOString() : rest.createdAt,
  };
}

function isLoopbackAddress(value) {
  const ip = String(value || '').replace('::ffff:', '');
  return ip === '127.0.0.1' || ip === '::1' || ip === 'localhost';
}

function requestHostname(value) {
  if (!value) return '';
  try { return new URL(value).hostname; } catch { return ''; }
}

function isAdminRole(role) {
  return String(role || '').toUpperCase() === 'ADMIN';
}

function isLocalSwitchRequest(req) {
  if (process.env.NODE_ENV === 'production' && process.env.DEV_USER_SWITCH !== '1') return false;
  const remote = req.socket?.remoteAddress || req.ip;
  if (!isLoopbackAddress(remote)) return false;
  const originHost = requestHostname(req.headers.origin) || requestHostname(req.headers.referer);
  if (originHost && !isLoopbackAddress(originHost)) return false;
  return true;
}

async function canSwitchUsers(req) {
  if (isAdminRole(req.user?.role)) return true;
  if (req.impersonator) {
    if (req.impersonator === 'dev-admin') return true;
    const admin = await prisma.user.findUnique({ where: { id: String(req.impersonator) } });
    if (admin && isAdminRole(admin.role)) return true;
  }
  return isLocalSwitchRequest(req);
}

async function allowUserSwitch(req, res, next) {
  try {
    if (await canSwitchUsers(req)) return next();
  } catch (err) {
    console.error('allowUserSwitch', err);
  }
  return res.status(404).json({ error: 'Not found' });
}

function signUserToken(user, impersonator) {
  const payload = { sub: user.id, role: user.role };
  if (impersonator && String(user.id) !== String(impersonator)) {
    payload.impersonator = String(impersonator);
  }
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function frontendUserWithSwitch(user, impersonator) {
  return {
    ...toFrontendUser(user),
    impersonating: Boolean(impersonator && String(user.id) !== String(impersonator)),
  };
}

function localAdminUser() {
  return {
    id: 'dev-admin',
    email: process.env.ADMIN_EMAIL || 'kimuraweb@gmail.com',
    name: 'Admin',
    role: 'ADMIN',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const payload = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
    const userId = payload.sub || payload.id || payload.userId;
    if (!userId) return res.status(401).json({ error: 'Invalid token: missing user ID' });
    if (userId === 'dev-admin') {
      req.user = localAdminUser();
      req.impersonator = payload.impersonator ? String(payload.impersonator) : null;
      return next();
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.user = { ...user, id: String(user.id), role: user.role };
    req.impersonator = payload.impersonator ? String(payload.impersonator) : null;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  next();
};

app.post('/api/course-layout', (req, res) => {
  if (process.env.NODE_ENV === 'production' && process.env.RENDER) {
    return res.status(403).json({ error: 'A pályaméretek csak a helyi projektben menthetők.' });
  }
  try {
    const file = path.join(__dirname, '..', 'public', 'course-layout.json');
    fs.writeFileSync(file, `${JSON.stringify(req.body || {}, null, 2)}\n`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'A mentés nem sikerült.' });
  }
});

app.get('/api/health', async (_req, res) => {
  try {
    const riderCount = await Promise.race([
      prisma.groupKid.count(),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('database timeout')), 2500);
      }),
    ]);
    res.json({ status: 'ok', database: 'connected', riderCount, app: 'rideolizer' });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'disconnected', error: err.message });
  }
});

function boundedNumber(value, min, max) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  const rounded = Math.round(n * 10) / 10;
  if (rounded < min || rounded > max) return undefined;
  return rounded;
}

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = String(req.body?.email || '').trim();
  const generic = { ok: true, message: 'Ha van ilyen fiók, elküldtük a visszaállító linket.' };
  if (!email) return res.status(400).json({ error: 'Az e-mail cím kötelező.' });
  try {
    const user = await prisma.user.findFirst({
      where: { OR: [{ email }, { email: email.toLowerCase() }] },
    });
    if (!user?.passwordHash) return res.json(generic);
    const value = crypto.randomBytes(24).toString('hex');
    await prisma.token.updateMany({
      where: { userId: user.id, type: 'PASSWORD_RESET', usedAt: null },
      data: { usedAt: new Date() },
    });
    await prisma.token.create({
      data: {
        type: 'PASSWORD_RESET',
        value,
        userId: user.id,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    const resetUrl = `${publicAppUrl()}/?reset=${value}`;
    const sent = await sendMail({
      to: user.email,
      subject: 'Rideolizer jelszó-visszaállítás',
      text: `Új jelszót itt tudsz beállítani (1 óráig érvényes):\n${resetUrl}\n\nHa nem te kérted, hagyd figyelmen kívül.`,
    }).catch((err) => {
      console.error('password reset mail', err);
      return false;
    });
    if (!sent && process.env.NODE_ENV !== 'production') {
      return res.json({ ...generic, resetUrl });
    }
    if (!sent) {
      return res.status(503).json({ error: 'A visszaállító levelet most nem tudjuk elküldeni.' });
    }
    return res.json(generic);
  } catch (err) {
    console.error('forgot-password', err);
    return res.status(500).json({ error: 'A jelszó-visszaállítás nem indítható.' });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  const value = String(req.body?.token || '').trim();
  const password = String(req.body?.password || '');
  if (!value || password.length < 6) {
    return res.status(400).json({ error: 'A token és egy legalább 6 karakteres jelszó kell.' });
  }
  try {
    const row = await prisma.token.findUnique({ where: { value } });
    if (!row || row.type !== 'PASSWORD_RESET' || row.usedAt || row.expiresAt.getTime() < Date.now()) {
      return res.status(400).json({ error: 'A visszaállító link érvénytelen vagy lejárt.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: row.userId },
        data: { passwordHash },
      }),
      prisma.token.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    console.error('reset-password', err);
    res.status(500).json({ error: 'A jelszó nem állítható vissza.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const user = await registerAccount(prisma, req.body || {});
    const token = jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user: toFrontendUser(user) });
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    console.error('Register error:', err);
    res.status(500).json({ error: 'A regisztráció nem sikerült.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body?.email || '').trim();
  const password = String(req.body?.password || '');
  if (!email || !password) return res.status(400).json({ error: 'Email és jelszó szükséges' });
  try {
    const devAdminEmail = process.env.ADMIN_EMAIL;
    const devAdminPass = process.env.ADMIN_PASSWORD;
    if (devAdminEmail && devAdminPass && email === devAdminEmail && password === devAdminPass) {
      const devUser = localAdminUser();
      const token = jwt.sign({ sub: devUser.id, role: devUser.role }, JWT_SECRET, { expiresIn: '7d' });
      return res.json({ token, user: toFrontendUser(devUser) });
    }
    const user = await prisma.user.findFirst({
      where: { OR: [{ email }, { email: email.toLowerCase() }] },
    });
    if (!user || !user.passwordHash) return res.status(401).json({ error: 'Hibás email vagy jelszó' });
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Hibás email vagy jelszó' });
    const token = jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: toFrontendUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Hiba történt a bejelentkezés során' });
  }
});

app.get('/api/auth/me', authenticate, (req, res) => {
  res.json(frontendUserWithSwitch(req.user, req.impersonator));
});

app.get('/api/translations', async (req, res) => {
  try {
    const locale = String(req.query.locale || 'hu').toLowerCase();
    if (!['hu', 'en'].includes(locale)) {
      return res.status(400).json({ error: 'locale must be hu or en' });
    }
    const rows = await prisma.translation.findMany({
      where: { locale },
      select: { key: true, value: true },
    });
    const map = {};
    for (const row of rows) map[row.key] = row.value;
    res.json(map);
  } catch (err) {
    console.error('Get translations error:', err);
    res.status(500).json({ error: 'Hiba történt a fordítások lekérésekor' });
  }
});

const JERSEY_STYLES = new Set(['rainbow', 'azure', 'teal', 'solid', 'stripes', 'dots', 'split']);
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function parseAvatarLook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const jerseyStyle = String(raw.jerseyStyle || '');
  const helmet = String(raw.helmet || '');
  const bike = String(raw.bike || '');
  const shorts = String(raw.shorts || '');
  const jersey = String(raw.jersey || '');
  if (!JERSEY_STYLES.has(jerseyStyle)) return null;
  if (![helmet, bike, shorts, jersey].every((color) => HEX_COLOR.test(color))) return null;
  return { jerseyStyle, helmet, bike, shorts, jersey };
}

app.get('/api/me/avatar', authenticate, async (req, res) => {
  try {
    if (req.user.id === 'dev-admin') return res.json({ look: null });
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { avatarLook: true, rider: { select: { avatarLook: true } } },
    });
    res.json({ look: user?.avatarLook || user?.rider?.avatarLook || null });
  } catch (err) {
    res.status(500).json({ error: 'Az avatar nem tölthető be.' });
  }
});

app.patch('/api/me/avatar', authenticate, async (req, res) => {
  const look = parseAvatarLook(req.body);
  if (!look) return res.status(400).json({ error: 'Érvénytelen avatar.' });
  try {
    if (req.user.id === 'dev-admin') return res.json({ look, saved: false });
    await prisma.user.update({ where: { id: req.user.id }, data: { avatarLook: look } });
    await prisma.groupKid.updateMany({ where: { userId: req.user.id }, data: { avatarLook: look } });
    res.json({ look, saved: true });
  } catch (err) {
    console.error('PATCH /api/me/avatar', err);
    res.status(500).json({ error: 'Az avatar nem menthető.' });
  }
});

app.patch('/api/me', authenticate, async (req, res) => {
  try {
    const locale = String(req.body?.locale || '').toLowerCase();
    if (!['hu', 'en'].includes(locale)) {
      return res.status(400).json({ error: 'locale must be hu or en' });
    }
    if (req.user.id === 'dev-admin') {
      return res.json({ ...toFrontendUser(req.user), locale });
    }
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { locale },
    });
    res.json(toFrontendUser(updated));
  } catch (err) {
    res.status(500).json({ error: 'Hiba történt a beállítás mentésekor' });
  }
});

app.post('/api/me/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Az új jelszó legalább 6 karakter legyen.' });
    }
    if (req.user.id === 'dev-admin') return res.json({ ok: true });
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user?.passwordHash || !(await bcrypt.compare(String(currentPassword || ''), user.passwordHash))) {
      return res.status(401).json({ error: 'A jelenlegi jelszó nem megfelelő.' });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(String(newPassword), 10) },
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'A jelszó nem módosítható.' });
  }
});

app.get('/api/dev/switch-users', authenticate, allowUserSwitch, async (_req, res) => {
  try {
    const admin = localAdminUser();
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });
    const dbAdmin = users.find((user) => user.role === 'ADMIN' && user.email === admin.email);
    res.json([
      dbAdmin
        ? { id: dbAdmin.id, name: dbAdmin.name || admin.name, email: dbAdmin.email, role: 'admin' }
        : { id: admin.id, name: admin.name, email: admin.email, role: 'admin' },
      ...users
        .filter((user) => user.id !== dbAdmin?.id)
        .map((user) => ({
          id: user.id,
          name: user.name || user.email,
          email: user.email,
          role: String(user.role || '').toLowerCase(),
        })),
    ]);
  } catch (err) {
    res.status(500).json({ error: 'A felhasználók nem tölthetők be.' });
  }
});

app.post('/api/dev/switch-user', authenticate, allowUserSwitch, async (req, res) => {
  const userId = String(req.body?.userId || '');
  if (!userId) return res.status(400).json({ error: 'Felhasználó szükséges.' });
  try {
    const user = userId === 'dev-admin' ? localAdminUser() : await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: 'Felhasználó nem található.' });
    const originAdminId = isAdminRole(req.user.role) ? String(req.user.id) : (req.impersonator || null);
    const impersonator = originAdminId && !isAdminRole(user.role) ? originAdminId : null;
    const token = signUserToken(user, impersonator);
    res.json({ token, user: frontendUserWithSwitch(user, impersonator) });
  } catch (err) {
    res.status(500).json({ error: 'A felhasználóváltás nem sikerült.' });
  }
});

async function ensureSelfRider(user) {
  const dbUser = user.id === 'dev-admin'
    ? null
    : await prisma.user.findUnique({ where: { id: user.id } });
  if (dbUser) {
    const existing = await prisma.groupKid.findFirst({
      where: { userId: dbUser.id },
      include: { user: { select: { avatarLook: true } } },
    });
    if (existing) return existing;
    return prisma.groupKid.create({
      data: {
        userId: dbUser.id,
        name: dbUser.name || 'Admin',
        ftp: 200,
        maxHr: 185,
        weightKg: 75,
        avatarLook: dbUser.avatarLook || null,
      },
      include: { user: { select: { avatarLook: true } } },
    });
  }
  const name = String(user.name || 'Admin');
  const existing = await prisma.groupKid.findFirst({
    where: { userId: null, name, coachId: null },
    include: { user: { select: { avatarLook: true } } },
  });
  if (existing) return existing;
  return prisma.groupKid.create({
    data: { name, ftp: 200, maxHr: 185, weightKg: 75 },
    include: { user: { select: { avatarLook: true } } },
  });
}

function serializeKid(kid) {
  const { user, ...rest } = kid;
  return { ...rest, avatarLook: kid.avatarLook || user?.avatarLook || null };
}

app.post('/api/group-kids/self', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (req, res) => {
  try {
    const kid = await ensureSelfRider(req.user);
    res.json(serializeKid(kid));
  } catch (err) {
    console.error('POST /api/group-kids/self', err);
    res.status(500).json({ error: 'A saját bringás profil nem hozható létre.' });
  }
});

app.patch('/api/group-kids/self', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (req, res) => {
  try {
    const kid = await ensureSelfRider(req.user);
    const body = req.body || {};
    const data = {};
    if (body.ftp !== undefined) {
      const ftp = boundedNumber(body.ftp, 50, 600);
      if (ftp === undefined || ftp == null) return res.status(400).json({ error: 'Az FTP 50 és 600 W között legyen.' });
      data.ftp = Math.round(ftp);
      data.powerZones = null;
    }
    if (body.weightKg !== undefined) {
      const weightKg = boundedNumber(body.weightKg, 20, 200);
      if (weightKg === undefined || weightKg == null) return res.status(400).json({ error: 'A súly 20 és 200 kg között legyen.' });
      data.weightKg = weightKg;
    }
    if (body.maxHr !== undefined) {
      const maxHr = boundedNumber(body.maxHr, 80, 230);
      if (maxHr === undefined || maxHr == null) return res.status(400).json({ error: 'A max pulzus 80 és 230 között legyen.' });
      data.maxHr = Math.round(maxHr);
      data.hrZones = null;
    }
    if (!Object.keys(data).length) return res.status(400).json({ error: 'Nincs menthető adat.' });
    const updated = await prisma.groupKid.update({
      where: { id: kid.id },
      data,
      include: { user: { select: { avatarLook: true } } },
    });
    res.json(serializeKid(updated));
  } catch (err) {
    console.error('PATCH /api/group-kids/self', err);
    res.status(500).json({ error: 'A saját adatok nem menthetők.' });
  }
});

app.get('/api/group-kids', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (req, res) => {
  try {
    const where = await riderWhere(prisma, req.user);
    let selfId = null;
    if (req.user.role !== 'ATHLETE') {
      const self = await ensureSelfRider(req.user).catch(() => null);
      selfId = self?.id || null;
    }
    const kids = await prisma.groupKid.findMany({
      where: req.user.role === 'ATHLETE'
        ? where
        : {
            AND: [
              where,
              { OR: [{ userId: null }, { user: { role: 'ATHLETE' } }] },
              ...(selfId ? [{ id: { not: selfId } }] : []),
            ],
          },
      orderBy: { name: 'asc' },
      include: { user: { select: { avatarLook: true, role: true } } },
    });
    res.json(kids.map((kid) => serializeKid(kid)));
  } catch (err) {
    console.error('GET /api/group-kids', err);
    res.status(500).json({ error: 'Hiba a résztvevők lekérésekor.' });
  }
});

app.post('/api/group-kids', authenticate, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    const b = req.body || {};
    const data = {
      name: String(b.name || '').trim(),
      weightKg: b.weightKg != null ? Number(b.weightKg) : null,
      heightCm: b.heightCm != null ? Number(b.heightCm) : null,
      test10minWatt: b.test10minWatt != null ? Math.round(Number(b.test10minWatt)) : null,
      test1minWatt: b.test1minWatt != null ? Math.round(Number(b.test1minWatt)) : null,
      thresholdHr: b.thresholdHr != null ? Math.round(Number(b.thresholdHr)) : null,
      maxHr: b.maxHr != null ? Math.round(Number(b.maxHr)) : null,
      ftp: b.ftp != null ? Math.round(Number(b.ftp)) : null,
      powerZones: b.powerZones ?? null,
      hrZones: b.hrZones ?? null,
      lastTestFileName: b.lastTestFileName ?? null,
      lastTestAt: b.lastTestAt ? new Date(b.lastTestAt) : null,
      tpAthleteId: b.tpAthleteId != null ? String(b.tpAthleteId).slice(0, 80) : null,
      syncStatus: b.syncStatus != null ? String(b.syncStatus).slice(0, 40) : 'none',
    };
    if (!data.name) return res.status(400).json({ error: 'Név kötelező.' });
    const coachUserId = await resolveCoachUserId(prisma, req.user);
    if (b.id) {
      const existing = await prisma.groupKid.findUnique({ where: { id: b.id } });
      if (!existing) return res.status(404).json({ error: 'A résztvevő nem található.' });
      let login = null;
      let userId = existing.userId;
      if (!userId) {
        login = await createAthleteLogin(prisma, { name: data.name, email: b.email, password: b.password });
        userId = login.user.id;
      } else if (existing.name !== data.name) {
        await prisma.user.update({ where: { id: userId }, data: { name: data.name } });
      }
      const kid = await prisma.groupKid.update({
        where: { id: b.id },
        data: { ...data, userId, coachId: existing.coachId || coachUserId },
      });
      if (userId) await linkAthleteToCoach(prisma, { athleteUserId: userId, riderId: kid.id, coachUserId });
      return res.json({
        ...serializeKid(kid),
        loginEmail: login?.email || null,
        loginPassword: login?.password || null,
      });
    }
    const login = await createAthleteLogin(prisma, { name: data.name, email: b.email, password: b.password });
    const kid = await prisma.groupKid.create({
      data: { ...data, userId: login.user.id, coachId: coachUserId },
    });
    await linkAthleteToCoach(prisma, { athleteUserId: login.user.id, riderId: kid.id, coachUserId });
    res.json({ ...serializeKid(kid), loginEmail: login.email, loginPassword: login.password });
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    console.error('POST /api/group-kids', err);
    res.status(500).json({ error: 'Hiba a résztvevő mentésekor.' });
  }
});

app.delete('/api/group-kids/:id', authenticate, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    await prisma.groupKid.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Hiba a résztvevő törlésekor.' });
  }
});

app.get('/api/group-workouts', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (req, res) => {
  try {
    const kidId = req.query.kidId ? String(req.query.kidId) : null;
    if (kidId && !(await canSeeRider(prisma, req.user, kidId))) {
      return res.status(403).json({ error: 'Nincs jog.' });
    }
    const visible = await riderWhere(prisma, req.user);
    const where = {
      ...(kidId ? { kidId } : visible.id ? { kidId: visible.id } : {}),
      OR: [{ eventId: null }, { NOT: { eventId: { startsWith: 'teszt_' } } }],
    };
    const rows = await prisma.groupWorkoutFile.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      take: 200,
      include: { kid: { select: { id: true, name: true } } },
    });
    res.json(rows.map((r) => ({
      id: r.id,
      kidId: r.kidId,
      kidName: r.kidName || r.kid?.name || '',
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      durationSec: r.durationSec,
      fileName: r.fileName,
      avgPower: r.avgPower,
      avgHr: r.avgHr,
      maxPower: r.maxPower,
      maxHrReached: r.maxHrReached,
      track: r.track,
      workoutPlan: r.workoutPlan,
      eventId: r.eventId,
      hasTcx: Boolean(r.tcxContent),
      createdAt: r.createdAt,
    })));
  } catch (err) {
    res.status(500).json({ error: 'Hiba az edzések lekérésekor.' });
  }
});

app.get('/api/group-workouts/:id/tcx', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (req, res) => {
  try {
    const row = await prisma.groupWorkoutFile.findUnique({
      where: { id: req.params.id },
      include: { kid: true },
    });
    if (!row) return res.status(404).json({ error: 'Edzés nem található.' });
    if (!(await canSeeRider(prisma, req.user, row.kidId))) {
      return res.status(403).json({ error: 'Nincs jog.' });
    }
    let tcx = row.tcxContent;
    if (!tcx) {
      tcx = buildGroupTcx({
        startedAt: row.startedAt.toISOString(),
        durationSec: row.durationSec,
        track: row.track || [],
        avgPower: row.avgPower,
        avgHr: row.avgHr,
        maxPower: row.maxPower,
        maxHrReached: row.maxHrReached,
        kidName: row.kidName || row.kid?.name,
      });
    }
    const name = row.fileName || `group_${row.kidId}_${row.startedAt.toISOString().slice(0, 10)}.tcx`;
    res.setHeader('Content-Type', 'application/vnd.garmin.tcx+xml');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.send(tcx);
  } catch (err) {
    res.status(500).json({ error: 'Hiba a TCX lekérésekor.' });
  }
});

app.delete('/api/group-workouts/:id', authenticate, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    await prisma.groupWorkoutFile.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Hiba az edzés törlésekor.' });
  }
});

app.post('/api/group-workouts', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (req, res) => {
  try {
    const w = req.body || {};
    if (!w.kidId) return res.status(400).json({ error: 'kidId kötelező.' });
    if (String(w.eventId || '').startsWith('teszt_')) {
      return res.status(400).json({ error: 'A tesztmenet nem menthető.' });
    }
    let kid = await prisma.groupKid.findFirst({ where: { id: w.kidId, ...(await riderWhere(prisma, req.user)) } });
    if (!kid && (await canSeeRider(prisma, req.user, w.kidId))) {
      kid = await prisma.groupKid.findFirst({ where: { id: w.kidId } });
    }
    if (!kid) return res.status(404).json({ error: 'Résztvevő nem található.' });
    const stamp = new Date(w.startedAt || Date.now()).toISOString().replace(/[:.]/g, '-');
    const safeName = String(w.kidName || kid.name || 'rider').replace(/[^\w\-]+/g, '_').slice(0, 40);
    const payload = {
      startedAt: w.startedAt || new Date().toISOString(),
      endedAt: w.endedAt,
      durationSec: Math.round(Number(w.durationSec) || 0),
      track: w.track || [],
      avgPower: w.avgPower,
      avgHr: w.avgHr,
      maxPower: w.maxPower,
      maxHrReached: w.maxHrReached,
      kidName: w.kidName || kid.name,
    };
    const row = await prisma.groupWorkoutFile.create({
      data: {
        kidId: kid.id,
        kidName: payload.kidName,
        startedAt: new Date(payload.startedAt),
        endedAt: new Date(w.endedAt || Date.now()),
        durationSec: payload.durationSec,
        fileName: `${safeName}_${stamp}.tcx`,
        tcxContent: buildGroupTcx(payload),
        avgPower: w.avgPower != null ? Math.round(Number(w.avgPower)) : null,
        avgHr: w.avgHr != null ? Math.round(Number(w.avgHr)) : null,
        maxPower: w.maxPower != null ? Math.round(Number(w.maxPower)) : null,
        maxHrReached: w.maxHrReached != null ? Math.round(Number(w.maxHrReached)) : null,
        track: w.track || null,
        workoutPlan: w.workoutPlan || null,
        eventId: w.eventId ? String(w.eventId) : null,
      },
    });
    if (w.eventId) {
      await prisma.calendarParticipant.updateMany({
        where: { eventId: String(w.eventId), riderId: kid.id },
        data: { status: 'completed' },
      });
      const left = await prisma.calendarParticipant.count({
        where: { eventId: String(w.eventId), status: { not: 'completed' } },
      });
      if (left === 0) {
        await prisma.calendarEvent.update({ where: { id: String(w.eventId) }, data: { status: 'done' } });
      }
    }
    res.json(row);
  } catch (err) {
    console.error('POST /api/group-workouts', err);
    res.status(500).json({ error: 'Hiba az edzés mentésekor.' });
  }
});

app.get('/api/group-workout-library', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (_req, res) => {
  try {
    const rows = await prisma.groupWorkoutLibraryItem.findMany({ orderBy: { updatedAt: 'desc' }, take: 100 });
    res.json(rows.map((r) => ({
      id: r.id,
      name: r.name,
      savedAt: r.updatedAt.toISOString(),
      plan: r.plan,
      sourceFileName: r.sourceFileName,
      coachId: r.coachId,
    })));
  } catch (err) {
    res.status(500).json({ error: 'Hiba a könyvtár lekérésekor.' });
  }
});

app.post('/api/group-workout-library', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.plan || !b.name) return res.status(400).json({ error: 'name és plan kötelező.' });
    const data = {
      name: String(b.name).trim(),
      plan: b.plan,
      sourceFileName: b.sourceFileName || b.plan?.sourceFileName || null,
      coachId: req.user.id,
    };
    const row = b.id
      ? await prisma.groupWorkoutLibraryItem.upsert({ where: { id: b.id }, update: data, create: { id: b.id, ...data } })
      : await prisma.groupWorkoutLibraryItem.create({ data });
    res.json({ id: row.id, name: row.name, savedAt: row.updatedAt.toISOString(), plan: row.plan, sourceFileName: row.sourceFileName, coachId: row.coachId });
  } catch (err) {
    res.status(500).json({ error: 'Hiba a könyvtár mentésekor.' });
  }
});

app.get('/api/group-routes', authenticate, requireRole('ADMIN', 'ORGANIZER', 'ATHLETE'), async (_req, res) => {
  try {
    const rows = await prisma.routeLibraryItem.findMany({ orderBy: { updatedAt: 'desc' }, take: 100 });
    res.json(rows.map((row) => ({
      id: row.id,
      name: row.name,
      gpx: row.gpx,
      world: row.world || null,
      updatedAt: row.updatedAt.toISOString(),
    })));
  } catch (err) {
    console.error('GET /api/group-routes', err);
    res.status(500).json({ error: 'A pályák nem tölthetők be.' });
  }
});

app.post('/api/group-routes', authenticate, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const gpx = String(req.body?.gpx || '');
    const world = String(req.body?.world || '').trim() || null;
    if (!name || !gpx.includes('<')) return res.status(400).json({ error: 'Név és GPX kell.' });
    if (gpx.length > 4_000_000) return res.status(400).json({ error: 'A GPX túl nagy.' });
    const row = req.body?.id
      ? await prisma.routeLibraryItem.upsert({
        where: { id: String(req.body.id) },
        update: { name, gpx, world },
        create: { id: String(req.body.id), name, gpx, world },
      })
      : await prisma.routeLibraryItem.create({ data: { name, gpx, world } });
    res.json({ id: row.id, name: row.name, gpx: row.gpx, world: row.world || null, updatedAt: row.updatedAt.toISOString() });
  } catch (err) {
    console.error('POST /api/group-routes', err);
    res.status(500).json({ error: 'A pálya nem menthető.' });
  }
});

app.delete('/api/group-routes/:id', authenticate, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    await prisma.routeLibraryItem.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'A pálya nem törölhető.' });
  }
});

app.delete('/api/group-workout-library/:id', authenticate, requireRole('ADMIN', 'ORGANIZER'), async (req, res) => {
  try {
    await prisma.groupWorkoutLibraryItem.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Hiba a törléskor.' });
  }
});

if (hasFrontendBuild) {
  app.get(/.*/, (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(distPath, 'index.html'));
  });
}

mountTrainingApi(app, { prisma, authenticate, jwt, jwtSecret: JWT_SECRET });
mountCalendarApi(app, { prisma, authenticate });

const server = http.createServer(app);
attachTrainingLive(server, { prisma, jwt, jwtSecret: JWT_SECRET });
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Rideolizer API running on http://localhost:${PORT}`);
});
