/**
 * Admin jelszó felülírása az adatbázisban (bcrypt).
 *
 * Használat:
 *   node scripts/set-user-password.js <email> <új-jelszó>
 *
 * Példa:
 *   node scripts/set-user-password.js kimuraweb@gmail.com UjJelszo123
 */
const bcrypt = require('bcryptjs');
const { prisma } = require('../server/prismaClient');

const email = process.argv[2]?.trim().toLowerCase();
const newPassword = process.argv[3];

if (!email || !newPassword) {
  console.error('Használat: node scripts/set-user-password.js <email> <új-jelszó>');
  process.exit(1);
}

if (newPassword.length < 6) {
  console.error('A jelszó legalább 6 karakter legyen.');
  process.exit(1);
}

async function main() {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`Nincs ilyen felhasználó: ${email}`);
    console.error('Ellenőrizd a User táblát az adatbázisban.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { email },
    data: { passwordHash: hash },
  });

  console.log(`OK – jelszó frissítve: ${email} (szerepkör: ${user.role})`);
  console.log('Jelentkezz be ezzel az emaillel és jelszóval (API szerver: npm run api vagy hasonló).');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
