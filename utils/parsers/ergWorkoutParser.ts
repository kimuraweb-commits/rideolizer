/**
 * TrainerRoad / GoldenCheetah ERG (.erg) → WorkoutPlan.
 * A fájl wattjait az FTP mező alapján százalékra váltjuk, hogy mindenki a saját FTP-jén kapja a lépést.
 */
import type { WorkoutPlan, WorkoutPlanStep } from './tpWorkoutParser';

function headerValue(text: string, key: string): string | null {
  const re = new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`, 'im');
  const match = text.match(re);
  return match?.[1]?.trim() || null;
}

function courseBody(text: string): string {
  const start = text.search(/\[COURSE DATA\]/i);
  if (start < 0) throw new Error('Az ERG fájlban nincs [COURSE DATA] blokk.');
  const from = text.indexOf('\n', start);
  const end = text.search(/\[END COURSE DATA\]/i);
  return text.slice(from < 0 ? start : from + 1, end < 0 ? text.length : end);
}

function parsePoints(body: string): Array<{ minute: number; value: number }> {
  const points: Array<{ minute: number; value: number }> = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/[\s,;]+/).filter(Boolean);
    if (parts.length < 2) continue;
    const minute = Number(parts[0]);
    const value = Number(parts[1]);
    if (!Number.isFinite(minute) || !Number.isFinite(value)) continue;
    points.push({ minute, value });
  }
  if (points.length < 2) throw new Error('Az ERG fájlban nincs elég teljesítménypont.');
  return points;
}

function usesPercent(text: string): boolean {
  return /MINUTES\s+PERCENT/i.test(text) && !/MINUTES\s+WATTS/i.test(text);
}

export function parseErgWorkout(text: string, fileName: string, referenceFtp = 200): WorkoutPlan {
  if (!/\[COURSE DATA\]/i.test(text)) throw new Error('Ez nem ERG edzésfájl.');
  const description = headerValue(text, 'DESCRIPTION');
  const fileFtp = Number(headerValue(text, 'FTP'));
  const ftp = Number.isFinite(fileFtp) && fileFtp > 0 ? fileFtp : referenceFtp;
  if (!(ftp > 0)) throw new Error('Az ERG fájlhoz FTP kell a százalékos célhoz.');

  const percent = usesPercent(text);
  const points = parsePoints(courseBody(text));
  const steps: WorkoutPlanStep[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const durationMin = points[i + 1].minute - points[i].minute;
    if (durationMin <= 0) continue;
    const durationSec = Math.max(1, Math.round(durationMin * 60));
    const raw = points[i].value;
    const powerPct = percent ? (raw > 2 ? raw / 100 : raw) : raw / ftp;
    const prev = steps[steps.length - 1];
    if (prev && Math.abs((prev.powerPct || 0) - powerPct) < 0.0005) {
      prev.durationSec += durationSec;
      continue;
    }
    steps.push({
      id: `erg-${steps.length}`,
      name: `${Math.round(powerPct * 100)}%`,
      durationSec,
      powerPct,
    });
  }
  if (!steps.length) throw new Error('Az ERG fájlból nem lett lépés.');

  return {
    name: description || fileName.replace(/\.erg$/i, ''),
    description: `Százalékos cél, referencia FTP ${Math.round(ftp)} W`,
    mode: 'power',
    steps,
    totalDurationSec: steps.reduce((sum, step) => sum + step.durationSec, 0),
    sourceFileName: fileName,
  };
}
