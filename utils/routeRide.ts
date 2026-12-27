import type { GpxRoute } from './parsers/gpxRouteParser';
import { gradeAt } from './parsers/gpxRouteParser';

const G = 9.81;
const CRR = 0.005;
const CDA = 0.32;
const RHO = 1.225;
const DRIVETRAIN = 0.97;

/** Teljesítmény + tömeg + meredekség → becsült sebesség km/h. */
export function estimateSpeedKmh(powerW: number, weightKg: number, gradePct: number): number {
  const mass = Math.max(28, weightKg || 45) + 8;
  const power = Math.max(0, powerW) * DRIVETRAIN;
  const grade = gradePct / 100;
  if (power < 8) {
    if (grade >= -0.005) return 0;
    // lejtőn gurulás
  }

  let lo = 0;
  let hi = 22;
  for (let i = 0; i < 18; i++) {
    const v = (lo + hi) / 2;
    const resist = CRR * mass * G + mass * G * grade + 0.5 * RHO * CDA * v * v;
    const need = resist * v;
    if (need > power) hi = v;
    else lo = v;
  }
  const ms = (lo + hi) / 2;
  return Math.max(0, ms * 3.6);
}

export function advanceDistanceM(
  distanceM: number,
  route: GpxRoute,
  powerW: number,
  weightKg: number,
  dtSec: number,
  gradePct = gradeAt(route, distanceM)
): { distanceM: number; speedKmh: number; gradePct: number } {
  const speedKmh = estimateSpeedKmh(powerW, weightKg, gradePct);
  return advanceBySpeed(distanceM, route, speedKmh, dtSec, gradePct);
}

export function advanceBySpeed(
  distanceM: number,
  route: GpxRoute,
  speedKmh: number,
  dtSec: number,
  gradePct = gradeAt(route, distanceM)
): { distanceM: number; speedKmh: number; gradePct: number } {
  const speed = Math.max(0, speedKmh);
  const next = Math.min(route.distanceM, distanceM + (speed / 3.6) * Math.max(0, dtSec));
  return { distanceM: next, speedKmh: speed, gradePct };
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
