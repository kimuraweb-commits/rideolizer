const bcrypt = require('bcryptjs');

function athleteLoginFromName(name) {
  const trimmed = String(name || '').trim();
  const slug = trimmed
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '') || 'sportolo';
  return {
    email: `${slug}@rideolizer.local`,
    password: `Ride4Life${trimmed}`,
  };
}

async function resolveCoachUserId(prisma, user) {
  if (!user || user.id !== 'dev-admin') return user?.id || null;
  const admin = await prisma.user.findFirst({
    where: { role: 'ADMIN', ...(user.email ? { email: user.email } : {}) },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  }) || await prisma.user.findFirst({
    where: { role: 'ADMIN' },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  return admin?.id || null;
}

async function createAthleteLogin(prisma, { name, email, password }) {
  const defaults = athleteLoginFromName(name);
  const loginEmail = String(email || defaults.email).trim().toLowerCase();
  const loginPassword = String(password || defaults.password);
  if (!loginEmail || !loginEmail.includes('@')) {
    const err = new Error('Az e-mail kötelező.');
    err.status = 400;
    throw err;
  }
  if (loginPassword.length < 6) {
    const err = new Error('A jelszó legalább 6 karakter legyen.');
    err.status = 400;
    throw err;
  }
  const existing = await prisma.user.findUnique({ where: { email: loginEmail } });
  if (existing) {
    const err = new Error('Ez az e-mail már foglalt.');
    err.status = 409;
    throw err;
  }
  const user = await prisma.user.create({
    data: {
      email: loginEmail,
      name,
      role: 'ATHLETE',
      passwordHash: await bcrypt.hash(loginPassword, 10),
    },
  });
  return { user, email: loginEmail, password: loginPassword };
}

async function linkAthleteToCoach(prisma, { athleteUserId, riderId, coachUserId }) {
  if (!coachUserId || !athleteUserId || !riderId) return;
  await prisma.coachLink.upsert({
    where: { athleteUserId_coachUserId: { athleteUserId, coachUserId } },
    update: { riderId, status: 'accepted', respondedAt: new Date() },
    create: {
      athleteUserId,
      riderId,
      coachUserId,
      status: 'accepted',
      requestedByUserId: coachUserId,
      respondedAt: new Date(),
    },
  });
}

module.exports = {
  athleteLoginFromName,
  resolveCoachUserId,
  createAthleteLogin,
  linkAthleteToCoach,
};
