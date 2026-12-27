import { TrackPoint } from '../../types';
import { parseFitFile } from './fitParser';

export interface GroupTestMetrics {
  weightKg?: number;
  heightCm?: number;
  test10minWatt?: number;
  test1minWatt?: number;
  thresholdHr?: number;
  maxHr?: number;
  ftp?: number;
  durationSec?: number;
  fileName?: string;
}

function bestRollingAvg(values: number[], windowSec: number, times: number[]): { avg: number; startIdx: number; endIdx: number } | null {
  if (values.length < 2) return null;
  let best = 0;
  let bestStart = 0;
  let bestEnd = 0;
  let left = 0;
  let sum = 0;
  let count = 0;

  for (let right = 0; right < values.length; right++) {
    const v = values[right];
    if (v > 0) {
      sum += v;
      count += 1;
    }
    while (left < right && times[right] - times[left] > windowSec) {
      const old = values[left];
      if (old > 0) {
        sum -= old;
        count -= 1;
      }
      left += 1;
    }
    if (times[right] - times[left] >= windowSec * 0.9 && count > 0) {
      const avg = sum / count;
      if (avg > best) {
        best = avg;
        bestStart = left;
        bestEnd = right;
      }
    }
  }
  if (best <= 0) return null;
  return { avg: Math.round(best), startIdx: bestStart, endIdx: bestEnd };
}

function avgInRange(values: number[], start: number, end: number): number | undefined {
  const slice = values.slice(start, end + 1).filter((v) => v > 0);
  if (!slice.length) return undefined;
  return Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
}

/**
 * FIT aktivitásból kiolvassa a csoportos teszt metrikákat
 * (legjobb 10p / 1p watt, max HR, küszöb HR ≈ 10p ablak átlag HR).
 */
export async function extractGroupTestMetricsFromFit(
  buffer: ArrayBuffer,
  fileName?: string
): Promise<GroupTestMetrics> {
  const track: TrackPoint[] = await parseFitFile(buffer);
  if (!track.length) {
    throw new Error('A FIT fájlban nincs mérési pont.');
  }

  const times = track.map((p) => Number(p.time) || 0);
  const powers = track.map((p) => Number(p.power) || 0);
  const hrs = track.map((p) => Number(p.heartRate) || 0);

  const best10 = bestRollingAvg(powers, 600, times);
  const best1 = bestRollingAvg(powers, 60, times);
  const maxHr = hrs.reduce((m, v) => Math.max(m, v), 0) || undefined;
  const thresholdHr = best10 ? avgInRange(hrs, best10.startIdx, best10.endIdx) : undefined;
  const ftp = best10 ? Math.round(best10.avg * 0.95) : undefined;
  const durationSec = Math.max(0, Math.round((times[times.length - 1] || 0) - (times[0] || 0)));

  // Súly/magasság ritkán van a recordokban – kézi mezők maradnak a fő forrás
  return {
    test10minWatt: best10?.avg,
    test1minWatt: best1?.avg,
    thresholdHr: thresholdHr && thresholdHr > 0 ? thresholdHr : undefined,
    maxHr: maxHr && maxHr > 0 ? maxHr : undefined,
    ftp,
    durationSec,
    fileName,
  };
}
