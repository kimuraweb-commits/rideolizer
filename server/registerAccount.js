const bcrypt = require('bcryptjs');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = new Set(['ATHLETE', 'ORGANIZER']);

function parseRegisterInput(body) {
  const name = String(body?.name || '').trim();
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');
  const roleRaw = String(body?.role || 'ATHLETE').trim().toUpperCase();
  const role = roleRaw === 'ORGANIZER' || roleRaw === 'COACH' ? 'ORGANIZER' : roleRaw;

  if (name.length < 2) {
    const err = new Error('A név legalább 2 karakter legyen.');
    err.status = 400;
    throw err;
  }
  if (!EMAIL_RE.test(email)) {
    const err = new Error('Adj meg egy érvényes e-mail címet.');
    err.status = 400;
    throw err;
  }
  if (password.length < 6) {
    const err = new Error('A jelszó legalább 6 karakter legyen.');
    err.status = 400;
    throw err;
  }
  if (!ALLOWED_ROLES.has(role)) {
    const err = new Error('Sportolóként vagy szervezőként lehet regisztrálni.');
    err.status = 400;
    throw err;
  }
  return { name, email, password, role };
}

async function registerAccount(prisma, body) {
  const input = parseRegisterInput(body);
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    const err = new Error('Ez az e-mail már foglalt.');
    err.status = 409;
    throw err;
  }
  const passwordHash = await bcrypt.hash(input.password, 10);
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          name: input.name,
          role: input.role,
          passwordHash,
        },
      });
      if (input.role === 'ATHLETE') {
        await tx.groupKid.create({
          data: {
            userId: user.id,
            name: input.name,
          },
        });
      }
      return user;
    });
  } catch (err) {
    if (err && err.code === 'P2002') {
      const conflict = new Error('Ez az e-mail már foglalt.');
      conflict.status = 409;
      throw conflict;
    }
    throw err;
  }
}

module.exports = {
  parseRegisterInput,
  registerAccount,
};
