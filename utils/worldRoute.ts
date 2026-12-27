import type { CourseDesignId } from '../components/groupTraining/courseDesigns';
import { courseIsFlat, isCourseDesignId } from '../components/groupTraining/courseDesigns';
import { intensityToGrade, stepPowerPct } from './groupGameMetrics';
import { getPlanStepAt, type WorkoutPlan } from './parsers/tpWorkoutParser';
import { gradeAt, type GpxRoute, type GpxRoutePoint } from './parsers/gpxRouteParser';
import { VELODROME_SESSION_M } from '../components/groupTraining/velodromeTrack';
import { velodromeEventById, velodromeEventFromRouteId, type VelodromeEventId } from './velodromeEvents';

const STEP_M = 25;
export const ERG_SPEED_MS = 7;

export function workoutDistanceM(elapsedSec: number, routeDistanceM: number): number {
  return Math.min(Math.max(0, routeDistanceM), Math.max(0, elapsedSec) * ERG_SPEED_MS);
}

type GradeBand = { min: number; max: number };

const WORLD_GRADE: Record<CourseDesignId, GradeBand> = {
  tuscan: { min: -3.5, max: 6.5 },
  forest: { min: -6, max: 11 },
  coast: { min: -0.8, max: 2.6 },
  velodrome: { min: 0, max: 0 },
  cyclocross: { min: -3.2, max: 5.4 },
  classics: { min: -4.2, max: 9.5 },
};

export function worldGradeFromPower(design: CourseDesignId, powerPct: number | null | undefined): number {
  if (courseIsFlat(design)) return 0;
  const raw = intensityToGrade(powerPct);
  const band = WORLD_GRADE[design];
  const t = Math.max(0, Math.min(1, (raw + 4) / 16));
  return band.min + t * (band.max - band.min);
}

function clampGrade(design: CourseDesignId, grade: number): number {
  if (courseIsFlat(design)) return 0;
  const band = WORLD_GRADE[design];
  return Math.max(band.min, Math.min(band.max, grade));
}

function freerideGrade(design: CourseDesignId, distM: number): number {
  if (design === 'velodrome') return 0;
  if (design === 'coast') {
    return clampGrade(design, 0.7 + 1.4 * Math.sin(distM / 420) + 0.5 * Math.sin(distM / 160));
  }
  if (design === 'tuscan') {
    return clampGrade(design, 3.4 * Math.sin(distM / 280) + 1.6 * Math.sin(distM / 95));
  }
  if (design === 'forest') {
    return clampGrade(design, 5.8 * Math.sin(distM / 520) + 2.4 * Math.sin(distM / 140));
  }
  if (design === 'classics') {
    const berg = Math.max(0, Math.sin(distM / 380));
    return clampGrade(design, 1.1 * Math.sin(distM / 210) + berg * berg * 8.4);
  }
  return clampGrade(design, 3.6 * Math.sin(distM / 55) + 2.1 * Math.sin(distM / 23));
}

function buildRoute(
  id: string,
  name: string,
  world: CourseDesignId,
  distanceM: number,
  gradeAtDist: (distM: number) => number
): GpxRoute {
  const points: GpxRoutePoint[] = [];
  let eleM = 120;
  let gain = 0;
  let minEleM = eleM;
  let maxEleM = eleM;
  for (let dist = 0; dist <= distanceM; dist += STEP_M) {
    const grade = gradeAtDist(Math.min(dist, distanceM));
    if (dist > 0) {
      const rise = (grade / 100) * STEP_M;
      eleM += rise;
      if (rise > 0.4) gain += rise;
    }
    minEleM = Math.min(minEleM, eleM);
    maxEleM = Math.max(maxEleM, eleM);
    points.push({
      distM: Math.min(dist, distanceM),
      eleM,
      lat: 47 + dist / 111_000,
      lon: 19,
    });
  }
  if (points[points.length - 1]?.distM !== distanceM) {
    points.push({ distM: distanceM, eleM, lat: 47 + distanceM / 111_000, lon: 19 });
  }
  return {
    id,
    name,
    sourceFileName: `${id}.gpx`,
    distanceM,
    elevationGainM: gain,
    minEleM,
    maxEleM,
    points,
    world,
  };
}

export function worldProfileRoute(design: CourseDesignId): GpxRoute {
  const distanceM = design === 'velodrome' ? VELODROME_SESSION_M : design === 'coast' ? 12000 : design === 'forest' ? 18000 : design === 'classics' ? 16000 : 14000;
  const label = design === 'tuscan' ? 'Toszkán kör'
    : design === 'forest' ? 'Erdei hegy'
      : design === 'coast' ? 'Tengerparti út'
        : design === 'velodrome' ? 'Velodrom kör'
          : design === 'classics' ? 'Klasszikus kör'
            : 'Cyclocross kör';
  return buildRoute(`world-${design}`, label, design, distanceM, (distM) => freerideGrade(design, distM));
}

export function velodromeEventRoute(eventId: VelodromeEventId): GpxRoute {
  const event = velodromeEventById(eventId) || velodromeEventById('loop8')!;
  return buildRoute(event.routeId, event.name, 'velodrome', event.distanceM, () => 0);
}

export function worldRouteFromId(routeId: string | null | undefined): GpxRoute | null {
  const velodrome = velodromeEventFromRouteId(routeId);
  if (velodrome) return velodromeEventRoute(velodrome.id);
  if (routeId?.startsWith('world-')) {
    const world = routeId.slice('world-'.length);
    if (world === 'tuscan' || world === 'forest' || world === 'coast' || world === 'velodrome' || world === 'cyclocross' || world === 'classics') {
      return worldProfileRoute(world);
    }
  }
  return null;
}

export function workoutWorldRoute(design: CourseDesignId, plan: WorkoutPlan): GpxRoute {
  const distanceM = Math.max(STEP_M * 4, Math.round(plan.totalDurationSec * ERG_SPEED_MS));
  return buildRoute(
    `erg-${design}-${plan.sourceFileName || plan.name}`,
    `${plan.name} · ${design}`,
    design,
    distanceM,
    (distM) => {
      const elapsed = distM / ERG_SPEED_MS;
      const at = getPlanStepAt(plan, elapsed);
      return worldGradeFromPower(design, stepPowerPct(at?.step) ?? 0.55);
    }
  );
}

export function inferRouteWorld(route: GpxRoute): CourseDesignId {
  if (isCourseDesignId(route.world)) return route.world;
  if (route.id === 'builtin-matra-kozep' || /m[aá]tra/i.test(route.name)) return 'forest';
  if (route.id.startsWith('builtin-strade') || /strade/i.test(route.name)) return 'tuscan';
  if (
    route.id.startsWith('builtin-rvv')
    || route.id.startsWith('builtin-gw')
    || route.id.startsWith('builtin-eddy')
    || route.id.startsWith('builtin-prc')
    || /roubaix|vlaanderen|wevelgem|merckx|flander/i.test(route.name)
  ) return 'classics';
  const km = Math.max(0.1, route.distanceM / 1000);
  const gainPerKm = route.elevationGainM / km;
  let flips = 0;
  let prev = 0;
  for (let dist = 80; dist < route.distanceM; dist += 80) {
    const grade = gradeAt(route, dist);
    if (prev !== 0 && Math.sign(grade) !== Math.sign(prev) && Math.abs(grade) > 1.2) flips += 1;
    if (Math.abs(grade) > 0.8) prev = grade;
  }
  if (gainPerKm < 2 && route.maxEleM - route.minEleM < 25) return 'velodrome';
  if (flips >= Math.max(8, km * 1.4) && gainPerKm < 18) return 'cyclocross';
  if (gainPerKm < 8) return 'coast';
  if (gainPerKm < 16) return 'tuscan';
  return 'forest';
}

export function withRouteWorld(route: GpxRoute, world?: string | null): GpxRoute {
  const next = isCourseDesignId(world) ? world : inferRouteWorld(route);
  return { ...route, world: next };
}
