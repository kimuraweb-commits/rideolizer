const path = require('path');
const dotenv = require('dotenv');
const { PrismaClient } = require('@prisma/client');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '.env.local'), override: !process.env.RENDER });

function resolveDatabaseUrl() {
  let dbUrl = (process.env.DATABASE_URL || '').trim();

  if (!dbUrl) {
    const user = process.env.MYSQL_USER?.trim();
    const pass = process.env.MYSQL_PASSWORD;
    const host = process.env.MYSQL_HOST?.trim() || '91.227.138.34';
    const database = process.env.MYSQL_DATABASE?.trim() || 'c6675velonizer';
    const port = process.env.MYSQL_PORT?.trim() || '3306';
    if (user && pass) {
      dbUrl = `mysql://${user}:${encodeURIComponent(pass)}@${host}:${port}/${database}`;
    }
  }

  const mysqlHost = process.env.MYSQL_HOST?.trim();
  if (mysqlHost && (dbUrl.includes('@localhost') || dbUrl.includes('@127.0.0.1'))) {
    dbUrl = dbUrl.replace(/@(localhost|127\.0\.0\.1)/, `@${mysqlHost}`);
  }

  if (process.env.RENDER && dbUrl.includes('mysql.rackhost.hu')) {
    console.error(
      'FIGYELEM: mysql.rackhost.hu a Renderen 127.0.0.1-re mutat – a start script SSH tunnelt használ, a DATABASE_URL legyen 127.0.0.1:3307.'
    );
  }
  if (process.env.RENDER && /@(91\.227\.138\.34|wh06\.rackhost\.hu)(:|\/)/.test(dbUrl)) {
    console.error(
      'FIGYELEM: a Rackhost MySQL publikus 3306-os portja zárva van. A Render start SSH tunnelt nyit, és a DATABASE_URL-t 127.0.0.1:3307-re írja.'
    );
  }
  return dbUrl;
}

const dbUrl = resolveDatabaseUrl();
const isMysql = dbUrl.startsWith('mysql://') || dbUrl.startsWith('mysqls://');

if (!dbUrl) {
  console.error('ERROR: DATABASE_URL environment variable is not set!');
  if (process.env.RENDER) {
    console.error('Render → velonizer → Environment → Add Variable:');
    console.error('  DATABASE_URL = mysql://c6675velonizer:JELSZO@127.0.0.1:3307/c6675velonizer');
    console.error('  SSH_PASSWORD, RACKHOST_SSH_USER, RACKHOST_SSH_HOST a tunnelhez');
  } else {
    console.error('Local: .env.local vagy npm run db:tunnel (Mac fejlesztéshez).');
  }
}

let prisma;

if (isMysql) {
  const { PrismaMariaDb } = require('@prisma/adapter-mariadb');
  const adapter = new PrismaMariaDb(dbUrl);
  prisma = new PrismaClient({ adapter });
  prisma.$connect()
    .then(() => console.log('✓ Prisma client connected to MySQL successfully'))
    .catch((err) => console.error('✗ Failed to connect Prisma client to MySQL:', err.message));
} else {
  const { Pool } = require('pg');
  const { PrismaPg } = require('@prisma/adapter-pg');
  try {
    const pool = new Pool({ connectionString: dbUrl });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });
    prisma.$connect()
      .then(() => console.log('✓ Prisma client connected to PostgreSQL successfully'))
      .catch((err) => console.error('✗ Failed to connect Prisma client to PostgreSQL:', err.message));
  } catch (error) {
    console.error('✗ Failed to initialize Prisma client:', error.message);
    prisma = new PrismaClient();
  }
}

module.exports = { prisma };
