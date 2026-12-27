import { VELODROME_LAP_M } from '../components/groupTraining/velodromeTrack';

export type VelodromeEventId = 'loop8' | 'tt1' | 'tt4' | 'sprint40' | 'crit20';

export type VelodromeEvent = {
  id: VelodromeEventId;
  routeId: string;
  name: string;
  distanceM: number;
  blurb: string;
  standingStart: boolean;
};

export const CRIT_POINTS = [5, 3, 1] as const;
export const SPRINT_EVERY_M = 2000;
export const CRIT_EVERY_M = 2000;

export const VELODROME_EVENTS: VelodromeEvent[] = [
  {
    id: 'loop8',
    routeId: 'world-velodrome',
    name: 'Velodrom kör',
    distanceM: 8000,
    blurb: '8 km szabad menet a velodromon.',
    standingStart: false,
  },
  {
    id: 'tt1',
    routeId: 'world-velodrome-tt1',
    name: '1 km állórajt',
    distanceM: 1000,
    blurb: 'Állórajtos egyéni maximum. Időmérés és 250 m-es részidők.',
    standingStart: true,
  },
  {
    id: 'tt4',
    routeId: 'world-velodrome-tt4',
    name: '4 km állórajt',
    distanceM: 4000,
    blurb: 'Állórajtos egyéni maximum. Időmérés, körönkénti és kilométeres részidő.',
    standingStart: true,
  },
  {
    id: 'sprint40',
    routeId: 'world-velodrome-sprint40',
    name: '40 km sprintkörök',
    distanceM: 40000,
    blurb: 'Minden 2. kilométer után egy 250 m-es gyors kör. A rendszer jelzi a sprintet.',
    standingStart: false,
  },
  {
    id: 'crit20',
    routeId: 'world-velodrome-crit20',
    name: '20 km kritérium',
    distanceM: 20000,
    blurb: 'Minden 2. kilométer cél. Az első három kap pontot, a végén eredménylista.',
    standingStart: false,
  },
];

export type TtSplit = { distanceM: number; timeSec: number; lap: boolean; km: boolean };

export type SprintLap = {
  index: number;
  startSec: number;
  timeSec: number | null;
};

export type CritCrossing = { checkpointM: number; ranking: string[] };

export type CritStanding = {
  id: string;
  name: string;
  points: number;
  wins: number;
  distanceM: number;
};

export type SprintCue = {
  active: boolean;
  sprintIndex: number;
  sprintCount: number;
  startM: number;
  endM: number;
  remainingM: number;
  nextStartM: number | null;
};

export function velodromeEventById(id: string | null | undefined): VelodromeEvent | null {
  return VELODROME_EVENTS.find((event) => event.id === id) || null;
}

export function velodromeEventFromRouteId(routeId: string | null | undefined): VelodromeEvent | null {
  if (!routeId) return null;
  return VELODROME_EVENTS.find((event) => event.routeId === routeId) || null;
}

export function formatRaceTime(sec: number): string {
  const t = Math.max(0, sec);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ttSplitMarks(distanceM: number): number[] {
  const marks: number[] = [];
  for (let mark = VELODROME_LAP_M; mark <= distanceM + 0.001; mark += VELODROME_LAP_M) {
    marks.push(mark);
  }
  if (marks[marks.length - 1] !== distanceM) marks.push(distanceM);
  return marks;
}

export function crossedMarks(prevM: number, nextM: number, marks: number[]): number[] {
  return marks.filter((mark) => prevM < mark && nextM >= mark);
}

export function sprintWindows(totalM = 40000): Array<{ index: number; startM: number; endM: number }> {
  const windows: Array<{ index: number; startM: number; endM: number }> = [];
  let index = 1;
  for (let start = SPRINT_EVERY_M; start < totalM; start += SPRINT_EVERY_M) {
    windows.push({ index, startM: start, endM: Math.min(totalM, start + VELODROME_LAP_M) });
    index += 1;
  }
  return windows;
}

export function sprintCueAt(distanceM: number, totalM = 40000): SprintCue {
  const windows = sprintWindows(totalM);
  const current = windows.find((window) => distanceM >= window.startM && distanceM < window.endM) || null;
  const next = windows.find((window) => distanceM < window.startM) || null;
  if (current) {
    return {
      active: true,
      sprintIndex: current.index,
      sprintCount: windows.length,
      startM: current.startM,
      endM: current.endM,
      remainingM: Math.max(0, current.endM - distanceM),
      nextStartM: next?.startM ?? null,
    };
  }
  return {
    active: false,
    sprintIndex: next?.index ?? windows.length,
    sprintCount: windows.length,
    startM: next?.startM ?? totalM,
    endM: next?.endM ?? totalM,
    remainingM: next ? Math.max(0, next.startM - distanceM) : 0,
    nextStartM: next?.startM ?? null,
  };
}

export function critCheckpoints(totalM = 20000): number[] {
  const marks: number[] = [];
  for (let mark = CRIT_EVERY_M; mark <= totalM + 0.001; mark += CRIT_EVERY_M) marks.push(mark);
  return marks;
}

export function nextCritCheckpoint(distanceM: number, totalM = 20000): number | null {
  return critCheckpoints(totalM).find((mark) => distanceM < mark) ?? null;
}

export function recordCritCrossings(
  crossings: CritCrossing[],
  riders: Array<{ id: string; prevM: number; nextM: number }>,
  totalM = 20000
): CritCrossing[] {
  const next = crossings.map((row) => ({ checkpointM: row.checkpointM, ranking: [...row.ranking] }));
  for (const checkpointM of critCheckpoints(totalM)) {
    const arrived = riders
      .filter((rider) => rider.prevM < checkpointM && rider.nextM >= checkpointM)
      .sort((a, b) => b.nextM - a.nextM || a.id.localeCompare(b.id));
    if (!arrived.length) continue;
    let row = next.find((item) => item.checkpointM === checkpointM);
    if (!row) {
      row = { checkpointM, ranking: [] };
      next.push(row);
    }
    for (const rider of arrived) {
      if (!row.ranking.includes(rider.id)) row.ranking.push(rider.id);
    }
  }
  return next.sort((a, b) => a.checkpointM - b.checkpointM);
}

export function criteriumStandings(
  riders: Array<{ id: string; name: string; distanceM: number }>,
  crossings: CritCrossing[]
): CritStanding[] {
  const points = new Map(riders.map((rider) => [rider.id, 0]));
  const wins = new Map(riders.map((rider) => [rider.id, 0]));
  for (const crossing of crossings) {
    crossing.ranking.slice(0, 3).forEach((id, index) => {
      points.set(id, (points.get(id) || 0) + CRIT_POINTS[index]);
      if (index === 0) wins.set(id, (wins.get(id) || 0) + 1);
    });
  }
  return riders
    .map((rider) => ({
      id: rider.id,
      name: rider.name,
      points: points.get(rider.id) || 0,
      wins: wins.get(rider.id) || 0,
      distanceM: rider.distanceM,
    }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || b.distanceM - a.distanceM || a.name.localeCompare(b.name));
}

function timeAtMark(mark: number, prevM: number, nextM: number, prevTimeSec: number, nextTimeSec: number): number {
  const span = Math.max(0.001, nextM - prevM);
  return prevTimeSec + ((mark - prevM) / span) * (nextTimeSec - prevTimeSec);
}

/** A 250 m-es gyors körök rajt- és célidejét rögzíti. */
export function recordSprintLaps(
  prevM: number,
  nextM: number,
  prevTimeSec: number,
  nextTimeSec: number,
  existing: SprintLap[],
  totalM = 40000
): SprintLap[] {
  const byIndex = new Map(existing.map((lap) => [lap.index, { ...lap }]));
  for (const window of sprintWindows(totalM)) {
    if (prevM < window.startM && nextM >= window.startM && !byIndex.has(window.index)) {
      byIndex.set(window.index, {
        index: window.index,
        startSec: timeAtMark(window.startM, prevM, nextM, prevTimeSec, nextTimeSec),
        timeSec: null,
      });
    }
    const lap = byIndex.get(window.index);
    if (lap && lap.timeSec == null && prevM < window.endM && nextM >= window.endM) {
      lap.timeSec = Math.max(0, timeAtMark(window.endM, prevM, nextM, prevTimeSec, nextTimeSec) - lap.startSec);
    }
  }
  return [...byIndex.values()].sort((a, b) => a.index - b.index);
}

export function recordTtSplits(
  prevM: number,
  nextM: number,
  prevTimeSec: number,
  nextTimeSec: number,
  existing: TtSplit[],
  totalM: number
): TtSplit[] {
  const have = new Set(existing.map((split) => split.distanceM));
  const added = [...existing];
  const span = Math.max(0.001, nextM - prevM);
  for (const mark of crossedMarks(prevM, nextM, ttSplitMarks(totalM))) {
    if (have.has(mark)) continue;
    const t = prevTimeSec + ((mark - prevM) / span) * (nextTimeSec - prevTimeSec);
    added.push({
      distanceM: mark,
      timeSec: t,
      lap: mark % VELODROME_LAP_M === 0,
      km: mark % 1000 === 0,
    });
  }
  return added.sort((a, b) => a.distanceM - b.distanceM);
}
