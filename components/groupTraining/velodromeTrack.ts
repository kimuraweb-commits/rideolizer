export const VELODROME_LAP_M = 250;
export const VELODROME_MARK_M = 50;
export const VELODROME_SESSION_M = 8000;

export type VelodromeMark = {
  distanceM: number;
  lapM: number;
  kind: 'finish' | 'meter';
  label: string;
};

export function velodromeLap(distanceM: number): number {
  return Math.floor(Math.max(0, distanceM) / VELODROME_LAP_M) + 1;
}

export function velodromeLapDistance(distanceM: number): number {
  const d = Math.max(0, distanceM);
  return d - Math.floor(d / VELODROME_LAP_M) * VELODROME_LAP_M;
}

export function velodromeRiderY(h: number): number {
  return h * 0.84;
}

export function velodromeMarksNear(distanceM: number, lookBehindM: number, lookAheadM: number): VelodromeMark[] {
  const from = Math.max(0, distanceM - lookBehindM);
  const to = distanceM + lookAheadM;
  const first = Math.floor(from / VELODROME_MARK_M) * VELODROME_MARK_M;
  const marks: VelodromeMark[] = [];
  for (let mark = first; mark <= to + 0.001; mark += VELODROME_MARK_M) {
    if (mark + 0.001 < from) continue;
    const lapM = ((mark % VELODROME_LAP_M) + VELODROME_LAP_M) % VELODROME_LAP_M;
    if (lapM === 0) {
      marks.push({ distanceM: mark, lapM, kind: 'finish', label: 'CÉL' });
    } else {
      marks.push({ distanceM: mark, lapM, kind: 'meter', label: String(lapM) });
    }
  }
  return marks;
}
