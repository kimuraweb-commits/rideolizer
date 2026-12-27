const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });
const { prisma } = require('../server/prismaClient');

async function main() {
  const huPath = path.join(__dirname, '..', 'locales', 'hu.json');
  const enPath = path.join(__dirname, '..', 'locales', 'en.json');
  const hu = JSON.parse(fs.readFileSync(huPath, 'utf8'));
  const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));

  const allKeys = new Set([...Object.keys(hu), ...Object.keys(en)]);
  for (const key of allKeys) {
    if (hu[key]) {
      await prisma.translation.upsert({
        where: { key_locale: { key, locale: 'hu' } },
        create: { key, locale: 'hu', value: hu[key] },
        update: { value: hu[key] },
      });
    }
    if (en[key]) {
      await prisma.translation.upsert({
        where: { key_locale: { key, locale: 'en' } },
        create: { key, locale: 'en', value: en[key] },
        update: { value: en[key] },
      });
    }
  }
  console.log(`Seeded ${allKeys.size} translation keys for hu and en.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
