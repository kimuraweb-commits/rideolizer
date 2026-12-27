/**
 * CSV → MySQL INSERT SQL (phpMyAdmin import)
 * Kimenet: mentes/02-data.sql
 */
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');

const CSV_DIR = path.join(__dirname, '..', 'mentes');
const OUT = path.join(CSV_DIR, '02-data.sql');

function readCsv(filename) {
  const filePath = path.join(CSV_DIR, filename);
  if (!fs.existsSync(filePath)) return [];
  return parse(fs.readFileSync(filePath, 'utf-8'), {
    columns: true,
    skip_empty_lines: true,
    relax_quotes: true,
    relax_column_count: true,
  });
}

function sqlStr(v) {
  if (v === undefined || v === null || String(v).trim() === '') return 'NULL';
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

function sqlJson(v, fallback) {
  if (v === undefined || v === null || String(v).trim() === '') {
    return fallback !== undefined ? sqlStr(JSON.stringify(fallback)) : 'NULL';
  }
  return sqlStr(String(v).trim());
}

function sqlNum(v, def = 0) {
  if (v === undefined || v === null || String(v).trim() === '') return String(def);
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : String(def);
}

function sqlNumOpt(v) {
  if (v === undefined || v === null || String(v).trim() === '') return 'NULL';
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : 'NULL';
}

function sqlBool(v) {
  const s = String(v ?? '').toLowerCase();
  return s === 'true' || s === '1' ? '1' : '0';
}

function sqlBigInt(v) {
  if (v === undefined || v === null || String(v).trim() === '') return 'NULL';
  return String(v).trim();
}

const lines = [
  '-- Velonizer adatok Supabase CSV-ből',
  'SET FOREIGN_KEY_CHECKS = 0;',
  'TRUNCATE TABLE `AIEvaluation`;',
  'TRUNCATE TABLE `ComparisonAIEvaluation`;',
  'TRUNCATE TABLE `HrvStatsEvaluation`;',
  'TRUNCATE TABLE `BodyProfile`;',
  'TRUNCATE TABLE `TestSession`;',
  'TRUNCATE TABLE `MeasurementSession`;',
  'TRUNCATE TABLE `Translation`;',
  'TRUNCATE TABLE `Athlete`;',
  'TRUNCATE TABLE `User`;',
];

function addInserts(table, columns, rows, mapRow) {
  if (!rows.length) return;
  lines.push(`\n-- ${table} (${rows.length})`);
  const cols = columns.map((c) => '`' + c + '`').join(', ');
  for (const r of rows) {
    lines.push(`INSERT INTO \`${table}\` (${cols}) VALUES (${mapRow(r)});`);
  }
}

addInserts(
  'User',
  ['id', 'email', 'name', 'role', 'locale', 'passwordHash', 'coachId', 'createdAt', 'updatedAt'],
  readCsv('User_rows.csv'),
  (r) =>
    [sqlStr(r.id), sqlStr(r.email), sqlStr(r.name), sqlStr(r.role), sqlStr(r.locale || 'hu'), sqlStr(r.passwordHash), sqlStr(r.coachId), sqlStr(r.createdAt), sqlStr(r.updatedAt)].join(', ')
);

addInserts(
  'Athlete',
  ['id', 'name', 'gender', 'weight', 'dateOfBirth', 'currentFtp', 'maxHr', 'createdAt', 'history', 'coachId', 'userId', 'favorite', 'shareToken', 'shareTokenExpiry'],
  readCsv('Athlete_rows.csv'),
  (r) =>
    [
      sqlStr(r.id),
      sqlStr(r.name),
      sqlStr(r.gender || 'male'),
      sqlNum(r.weight),
      sqlStr(r.dateOfBirth),
      sqlNum(r.currentFtp),
      sqlNum(r.maxHr),
      sqlStr(r.createdAt),
      sqlJson(r.history, []),
      sqlStr(r.coachId),
      sqlStr(r.userId),
      sqlBool(r.favorite),
      sqlStr(r.shareToken),
      sqlBigInt(r.shareTokenExpiry),
    ].join(', ')
);

addInserts(
  'TestSession',
  ['id', 'athleteId', 'type', 'lactateType', 'date', 'ftpSetting', 'result', 'notes', 'trackPoints', 'attachedMeasurementIds', 'hrvMeasurement', 'testVitals'],
  readCsv('TestSession_rows.csv'),
  (r) =>
    [
      sqlStr(r.id),
      sqlStr(r.athleteId),
      sqlStr(r.type),
      sqlStr(r.lactateType),
      sqlStr(r.date),
      sqlNum(r.ftpSetting),
      sqlJson(r.result, {}),
      sqlStr(r.notes),
      sqlJson(r.trackPoints),
      sqlJson(r.attachedMeasurementIds),
      sqlJson(r.hrvMeasurement),
      sqlJson(r.testVitals),
    ].join(', ')
);

addInserts(
  'BodyProfile',
  ['id', 'athleteId', 'date', 'weightKg', 'bodyFatPct', 'visceralFat', 'skeletalMusclePct', 'bmi', 'bmr', 'spo2Before', 'spo2After', 'systolicBefore', 'diastolicBefore', 'systolicAfter', 'diastolicAfter', 'linkedTestSessionId', 'createdAt'],
  readCsv('BodyProfile_rows.csv'),
  (r) =>
    [
      sqlStr(r.id),
      sqlStr(r.athleteId),
      sqlStr(r.date),
      sqlNum(r.weightKg),
      sqlNumOpt(r.bodyFatPct),
      sqlNumOpt(r.visceralFat),
      sqlNumOpt(r.skeletalMusclePct),
      sqlNumOpt(r.bmi),
      sqlNumOpt(r.bmr),
      sqlNumOpt(r.spo2Before),
      sqlNumOpt(r.spo2After),
      sqlNumOpt(r.systolicBefore),
      sqlNumOpt(r.diastolicBefore),
      sqlNumOpt(r.systolicAfter),
      sqlNumOpt(r.diastolicAfter),
      sqlStr(r.linkedTestSessionId),
      sqlStr(r.createdAt),
    ].join(', ')
);

addInserts(
  'AIEvaluation',
  ['id', 'testSessionId', 'report', 'preNotes', 'isPublic', 'createdAt', 'updatedAt'],
  readCsv('AIEvaluation_rows.csv'),
  (r) =>
    [sqlStr(r.id), sqlStr(r.testSessionId), sqlStr(r.report), sqlStr(r.preNotes), sqlBool(r.isPublic), sqlStr(r.createdAt), sqlStr(r.updatedAt)].join(', ')
);

addInserts(
  'ComparisonAIEvaluation',
  ['id', 'athleteId', 'testType', 'testIds', 'testIdsHash', 'report', 'preNotes', 'isPublic', 'createdAt', 'updatedAt'],
  readCsv('ComparisonAIEvaluation_rows.csv'),
  (r) =>
    [
      sqlStr(r.id),
      sqlStr(r.athleteId),
      sqlStr(r.testType),
      sqlJson(r.testIds, []),
      sqlStr(r.testIdsHash),
      sqlStr(r.report),
      sqlStr(r.preNotes),
      sqlBool(r.isPublic),
      sqlStr(r.createdAt),
      sqlStr(r.updatedAt),
    ].join(', ')
);

addInserts(
  'HrvStatsEvaluation',
  ['id', 'athleteId', 'report', 'preNotes', 'isPublic', 'extremes', 'thresholds', 'createdAt', 'updatedAt'],
  readCsv('HrvStatsEvaluation_rows.csv'),
  (r) =>
    [
      sqlStr(r.id),
      sqlStr(r.athleteId),
      sqlStr(r.report),
      sqlStr(r.preNotes),
      sqlBool(r.isPublic),
      sqlJson(r.extremes),
      sqlJson(r.thresholds),
      sqlStr(r.createdAt),
      sqlStr(r.updatedAt),
    ].join(', ')
);

addInserts(
  'Translation',
  ['id', 'key', 'locale', 'value'],
  readCsv('Translation_rows.csv'),
  (r) => [sqlStr(r.id), sqlStr(r.key), sqlStr(r.locale), sqlStr(r.value)].join(', ')
);

addInserts(
  'MeasurementSession',
  ['id', 'date', 'durationSec', 'track'],
  readCsv('MeasurementSession_rows.csv'),
  (r) => [sqlStr(r.id), sqlStr(r.date), sqlNum(r.durationSec), sqlJson(r.track, [])].join(', ')
);

lines.push('SET FOREIGN_KEY_CHECKS = 1;');
fs.writeFileSync(OUT, lines.join('\n'), 'utf-8');
console.log('Írva:', OUT);
