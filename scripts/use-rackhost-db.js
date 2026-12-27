#!/usr/bin/env node
/**
 * Átállítja a projektet Rackhost MySQL-re (.env.local + prisma generate).
 * Supabase URL mentése: .env.supabase.backup
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env.local'), override: true });

const root = path.join(__dirname, '..');
const envLocalPath = path.join(root, '.env.local');
const backupPath = path.join(root, '.env.supabase.backup');
const rackhostExample = path.join(root, '.env.rackhost.example');

// Mac fejlesztés: SSH tunnel (wh06.rackhost.hu). Szerveren: localhost:3306
const RACKHOST_DATABASE_URL = process.env.RACKHOST_DATABASE_URL || process.env.DATABASE_URL;
if (!RACKHOST_DATABASE_URL) {
  console.error('Hiányzik a DATABASE_URL vagy a RACKHOST_DATABASE_URL. Tedd a .env.local fájlba.');
  process.exit(1);
}

function parseEnvFile(content) {
  const lines = content.split('\n');
  const vars = {};
  const other = [];
  for (const line of lines) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) vars[m[1]] = m[2];
    else other.push(line);
  }
  return { vars, other, lines };
}

function serializeEnv(vars, originalLines) {
  const keys = new Set(Object.keys(vars));
  const out = [];
  const written = new Set();

  for (const line of originalLines) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=/);
    if (m && keys.has(m[1])) {
      out.push(`${m[1]}=${vars[m[1]]}`);
      written.add(m[1]);
    } else {
      out.push(line);
    }
  }
  for (const key of keys) {
    if (!written.has(key)) out.push(`${key}=${vars[key]}`);
  }
  return out.join('\n').replace(/\n?$/, '\n');
}

function main() {
  let content = '';
  if (fs.existsSync(envLocalPath)) {
    content = fs.readFileSync(envLocalPath, 'utf8');
    const { vars } = parseEnvFile(content);
    if (vars.DATABASE_URL && String(vars.DATABASE_URL).includes('postgresql')) {
      const backupBody = `# Mentve: ${new Date().toISOString()}\nDATABASE_URL=${vars.DATABASE_URL}\n`;
      fs.writeFileSync(backupPath, backupBody);
      console.log('✓ Supabase DATABASE_URL mentve:', backupPath);
    }
  } else if (fs.existsSync(rackhostExample)) {
    content = fs.readFileSync(rackhostExample, 'utf8');
  }

  const parsed = parseEnvFile(content || '');
  parsed.vars.DATABASE_URL = `"${RACKHOST_DATABASE_URL}"`;

  if (!parsed.vars.AUTH_JWT_SECRET) {
    parsed.vars.AUTH_JWT_SECRET = '"dev-secret-change-me-in-production"';
  }
  if (!parsed.vars.ADMIN_EMAIL) {
    parsed.vars.ADMIN_EMAIL = '"kimuraweb@gmail.com"';
  }
  if (!parsed.vars.ADMIN_PASSWORD) {
    parsed.vars.ADMIN_PASSWORD = '"YOUR_ADMIN_PASSWORD"';
  }

  const lines = content ? content.split('\n') : [];
  const header = [
    '# Rackhost MySQL – npm run db:use-rackhost',
    '# Mac-ről: állítsd be MYSQL_HOST=mysqlXX.rackhost.hu a panelben látható címmel',
    '',
  ];
  const body = serializeEnv(parsed.vars, lines.length ? lines : header);
  fs.writeFileSync(envLocalPath, body.startsWith('#') ? body : header.join('\n') + body);

  console.log('✓ .env.local → Rackhost MySQL (mysql.rackhost.hu:3306)');
  console.log('  prisma generate…');

  execSync('npx prisma generate', {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: RACKHOST_DATABASE_URL },
  });

  console.log('\nKész. Indítsd: npm run api');
  console.log('API a Rackhost szerveren: DATABASE_URL host → localhost');
}

main();
