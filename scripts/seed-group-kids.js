/**
 * Valós csoportos edzés gyerekadatok feltöltése (Excel/screenshot alapján).
 * Futtatás: node scripts/seed-group-kids.js
 */
const { prisma } = require('../server/prismaClient');

const KIDS = [
  {
    name: 'Bennett',
    heightCm: 156.3,
    weightKg: 40,
    ftp: 108,
    thresholdHr: 151,
    test1minWatt: 148,
    maxHr: 176,
    birthYear: 2015,
  },
  {
    name: 'Ágoston',
    heightCm: 157,
    weightKg: 42.6,
    ftp: 131,
    thresholdHr: 178,
    test1minWatt: 218,
    maxHr: 192,
    birthYear: 2015,
  },
  {
    name: 'Levi',
    heightCm: 138,
    weightKg: 37,
    ftp: 90,
    thresholdHr: 181,
    test1minWatt: 137,
    maxHr: 193,
    birthYear: 2015,
  },
  {
    name: 'Ákos',
    heightCm: 161.5,
    weightKg: 46.2,
    ftp: 126,
    thresholdHr: 184,
    test1minWatt: 196,
    maxHr: 200,
    birthYear: 2015,
  },
  {
    name: 'Barni',
    heightCm: 153,
    weightKg: 44.3,
    ftp: 97,
    thresholdHr: 165,
    test1minWatt: 177,
    maxHr: 195,
    birthYear: 2016,
  },
  {
    name: 'Dávid',
    heightCm: 163,
    weightKg: 50,
    ftp: 122,
    thresholdHr: 155,
    test1minWatt: 241,
    maxHr: 181,
    birthYear: 2014,
  },
];

async function main() {
  console.log('Csoportos gyerekek feltöltése…');

  const coach =
    (await prisma.user.findFirst({ where: { role: 'COACH' }, orderBy: { createdAt: 'asc' } })) ||
    (await prisma.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } }));
  if (coach) {
    console.log(`Hozzárendelés: ${coach.name || coach.email} (${coach.role})`);
  } else {
    console.log('Figyelem: nincs COACH/ADMIN user – coachId üresen marad.');
  }

  for (const k of KIDS) {
    // FTP a 10p-ből ~95% → visszafelé becsült 10p, ha nincs külön megadva
    const test10minWatt = Math.round(k.ftp / 0.95);
    const existing = await prisma.groupKid.findFirst({
      where: { name: { equals: k.name } },
    });

    const data = {
      name: k.name,
      heightCm: k.heightCm,
      weightKg: k.weightKg,
      ftp: k.ftp,
      thresholdHr: k.thresholdHr,
      test1minWatt: k.test1minWatt,
      test10minWatt,
      maxHr: k.maxHr,
      lastTestAt: new Date(),
      lastTestFileName: `manual-import-${k.birthYear}.xlsx`,
      powerZones: null,
      hrZones: null,
      coachId: coach?.id ?? null,
    };

    if (existing) {
      const updated = await prisma.groupKid.update({
        where: { id: existing.id },
        data,
      });
      console.log(`  ✓ frissítve: ${updated.name} (FTP ${updated.ftp}, maxHR ${updated.maxHr})`);
    } else {
      const created = await prisma.groupKid.create({ data });
      console.log(`  + létrehozva: ${created.name} (FTP ${created.ftp}, maxHR ${created.maxHr})`);
    }
  }

  const all = await prisma.groupKid.findMany({ orderBy: { name: 'asc' } });
  console.log(`\nKész. Összesen ${all.length} gyerek a GroupKid táblában.`);
}

main()
  .catch((err) => {
    console.error('Hiba:', err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
