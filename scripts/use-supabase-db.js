#!/usr/bin/env node
/**
 * Visszaállítja a Supabase PostgreSQL DATABASE_URL-t .env.local-ben.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const envLocalPath = path.join(root, '.env.local');
const backupPath = path.join(root, '.env.supabase.backup');

function main() {
  if (!fs.existsSync(backupPath)) {
    console.error('Nincs .env.supabase.backup – futtattad a db:use-rackhost parancsot?');
    process.exit(1);
  }
  const backup = fs.readFileSync(backupPath, 'utf8');
  const m = backup.match(/^DATABASE_URL=(.+)$/m);
  if (!m) {
    console.error('Érvénytelen backup fájl');
    process.exit(1);
  }
  const supabaseUrl = m[1].trim();

  let content = fs.existsSync(envLocalPath) ? fs.readFileSync(envLocalPath, 'utf8') : '';
  if (/^DATABASE_URL=/m.test(content)) {
    content = content.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${supabaseUrl}`);
  } else {
    content += `\nDATABASE_URL=${supabaseUrl}\n`;
  }
  fs.writeFileSync(envLocalPath, content);

  console.log('✓ .env.local → Supabase PostgreSQL');
  console.log('  Figyelem: prisma/schema.prisma jelenleg mysql – lokális Supabase-hez állítsd vissza postgresql-re, vagy használd csak Rackhostot.');

  execSync('npx prisma generate', { cwd: root, stdio: 'inherit', env: process.env });
}

main();
