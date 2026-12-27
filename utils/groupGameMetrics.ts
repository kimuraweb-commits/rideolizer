import type { TrainingZone } from '../types';
import type { GroupSessionSlot } from '../types/groupTraining';
import type { WorkoutPlanStep } from './parsers/tpWorkoutParser';
import { resolveStepTargetHr, resolveStepTargetWatt } from './parsers/tpWorkoutParser';
import { estimateSpeedKmh, median } from './routeRide';

export const ZONE_VALUE_COLORS = ['#94a3b8', '#34d399', '#60a5fa', '#fbbf24', '#f43f5e'];

/** Edzés intenzitás (FTP %) → emelkedő % a pályához */
export function intensityToGrade(powerPct: number | null | undefined): number {
  if (powerPct == null || !Number.isFinite(powerPct)) return 0;
  if (powerPct < 0.55) return -4; // alapozó alatt: lejtő
  if (powerPct < 0.75) return 0; // alap / Z2: egyenes
  if (powerPct < 0.90) return 3.5; // Z3
  if (powerPct < 1.05) return 7.5; // Z4
  return 12; // Z5+
}

/** A pálya rajzolt dőlése: meredekség % → képernyő-lejtés szorzó. */
export const ROAD_GRADE_DRAW = 2.2;

/**
 * Bringás dőlése radiánban.
 * Emelkedőn a rajzolt meredekség fele, lejtőn a teljes útdőlés, hogy a kerekek a lejtőn maradjanak.
 */
export function riderTiltRad(gradePct: number): number {
  if (!Number.isFinite(gradePct)) return 0;
  const roadAngle = Math.atan((gradePct * ROAD_GRADE_DRAW) / 100);
  const follow = gradePct < 0 ? 1 : 0.5;
  return -follow * roadAngle;
}

export function gradeLabel(grade: number): string {
  if (grade < -1) return 'Lejtő';
  if (grade < 1) return 'Sík';
  if (grade < 5) return `Emelkedő ${grade.toFixed(0)}%`;
  if (grade < 10) return `Hegy ${grade.toFixed(0)}%`;
  return `Hegyi ${grade.toFixed(0)}%`;
}

export function stepPowerPct(step: WorkoutPlanStep | null | undefined): number | null {
  if (!step) return null;
  if (step.powerPct != null) return step.powerPct;
  return null;
}

/** Watt cél → melyik power zóna index */
export function zoneIndexForWatt(zones: TrainingZone[], watt: number): number {
  const idx = zones.findIndex((z) => watt >= z.powerRange[0] && watt <= z.powerRange[1]);
  if (idx >= 0) return idx;
  if (!zones.length) return 0;
  if (watt < zones[0].powerRange[0]) return 0;
  return zones.length - 1;
}

export function zoneIndexForHr(zones: TrainingZone[], hr: number): number {
  const idx = zones.findIndex((z) => hr >= z.hrRange[0] && hr <= z.hrRange[1]);
  if (idx >= 0) return idx;
  if (!zones.length) return 0;
  if (hr < zones[0].hrRange[0]) return 0;
  return zones.length - 1;
}

/** Pulzus → a zónán belüli watt, a HR-zóna és a wattzóna ugyanazon a helyén. */
export function powerFromHeartRate(hr: number, zones: TrainingZone[]): number {
  if (!zones.length || !Number.isFinite(hr) || hr <= 0) return 0;
  const zi = zoneIndexForHr(zones, hr);
  const zone = zones[zi];
  const [hrLo, hrHi] = zone.hrRange;
  const [wLo, wHi] = zone.powerRange;
  const span = Math.max(1, hrHi - hrLo);
  const t = Math.min(1, Math.max(0, (hr - hrLo) / span));
  return Math.max(0, Math.round(wLo + (wHi - wLo) * t));
}

/**
 * Csak pulzus: a sebesség a pulzuszónából jön.
 * Ha van mezőny, a sebesség a többiek közelében marad, a zóna csak finoman húz.
 */
export function hrOnlySpeedKmh(input: {
  heartRate: number | null | undefined;
  zones: TrainingZone[];
  weightKg: number;
  gradePct: number;
  packSpeedKmh: number | null;
}): number {
  const zoneSpeed = input.heartRate != null && input.heartRate > 0
    ? estimateSpeedKmh(powerFromHeartRate(input.heartRate, input.zones), input.weightKg, input.gradePct)
    : null;
  const pack = input.packSpeedKmh;
  if (pack == null) return zoneSpeed ?? 0;
  if (pack <= 0.4) return 0;
  if (zoneSpeed == null) return pack;
  const mixed = pack * 0.68 + zoneSpeed * 0.32;
  return Math.min(pack * 1.12, Math.max(pack * 0.82, mixed));
}

export function packSpeedKmh(speeds: number[]): number | null {
  const moving = speeds.filter((speed) => Number.isFinite(speed) && speed > 0.4);
  if (!moving.length) return null;
  return median(moving);
}

export function colorForZoneIndex(i: number): string {
  return ZONE_VALUE_COLORS[Math.max(0, Math.min(ZONE_VALUE_COLORS.length - 1, i))] || '#94a3b8';
}

/**
 * HR-only gyerek: power% / célwatt alapján a megfelelő HR zóna közepe.
 * Power-only: ha csak HR van a fájlban → power zóna közepe.
 */
export function resolveEffectiveTargets(
  step: WorkoutPlanStep | null | undefined,
  slot: Pick<GroupSessionSlot, 'ftp' | 'maxHr' | 'zones' | 'powerDeviceId' | 'hrDeviceId' | 'live'>
): { targetWatt: number | null; targetHr: number | null; guideMode: 'power' | 'hr' } {
  let targetWatt = step ? resolveStepTargetWatt(step, slot.ftp) : null;
  let targetHr = step ? resolveStepTargetHr(step, slot.maxHr) : null;

  const hasPowerSensor = Boolean(slot.powerDeviceId) || slot.live.power != null;
  const hasHrSensor = Boolean(slot.hrDeviceId) || slot.live.heartRate != null;

  // HR-only: power cél → HR zóna helyettesítés
  if (targetHr == null && targetWatt != null && slot.zones.length) {
    const zi = zoneIndexForWatt(slot.zones, targetWatt);
    const [lo, hi] = slot.zones[zi].hrRange;
    targetHr = Math.round((lo + hi) / 2);
  } else if (targetHr == null && step?.powerPct != null && slot.zones.length) {
    const watt = Math.round(slot.ftp * step.powerPct);
    const zi = zoneIndexForWatt(slot.zones, watt);
    const [lo, hi] = slot.zones[zi].hrRange;
    targetHr = Math.round((lo + hi) / 2);
    if (targetWatt == null) targetWatt = watt;
  }

  // Power-only: HR cél → power zóna helyettesítés
  if (targetWatt == null && targetHr != null && slot.zones.length) {
    const zi = zoneIndexForHr(slot.zones, targetHr);
    const [lo, hi] = slot.zones[zi].powerRange;
    targetWatt = Math.round((lo + hi) / 2);
  }

  const guideMode: 'power' | 'hr' =
    hasPowerSensor && !hasHrSensor ? 'power'
      : hasHrSensor && !hasPowerSensor ? 'hr'
        : hasPowerSensor ? 'power' : 'hr';

  return { targetWatt, targetHr, guideMode };
}

/** Ideiglenes ERG watteltolás. A cél 25 W alá és 800 W fölé nem megy. */
export function applyWattBias(watt: number | null | undefined, biasW: number): number | null {
  if (watt == null || !Number.isFinite(watt)) return null;
  const bias = Number.isFinite(biasW) ? Math.round(biasW) : 0;
  return Math.max(25, Math.min(800, Math.round(watt) + bias));
}

export type PaceBand = 'low' | 'ok' | 'high';

/** Célhoz képest: alacsony / jó / magas (tűrés ~8% vagy ±6 bpm) */
export function compareToTarget(
  actual: number | null | undefined,
  target: number | null | undefined,
  mode: 'power' | 'hr'
): PaceBand {
  if (actual == null || target == null || target <= 0) return 'ok';
  const tol = mode === 'power' ? Math.max(8, target * 0.08) : Math.max(5, target * 0.04);
  if (actual < target - tol) return 'low';
  if (actual > target + tol) return 'high';
  return 'ok';
}

/** 0 = bal (lassú), 0.5 = közép, 1 = jobb (gyors) */
export function bandToLaneX(band: PaceBand): number {
  if (band === 'low') return 0.18;
  if (band === 'high') return 0.82;
  return 0.5;
}

/** 3 másodperces mozgóátlag. A minták ideje ms. */
export function rollingAverage(
  samples: { t: number; v: number }[],
  now: number,
  windowMs = 3000
): number | null {
  let sum = 0;
  let n = 0;
  for (const s of samples) {
    if (now - s.t <= windowMs && Number.isFinite(s.v)) {
      sum += s.v;
      n += 1;
    }
  }
  return n ? sum / n : null;
}

/**
 * Célhoz viszonyított pályapozíció, 0–1.
 * A 8%-os sávhatár körül folyamatos, nem három fix sávra ugrik.
 */
export function laneXFromEffort(
  actual: number | null | undefined,
  target: number | null | undefined
): number {
  if (actual == null || target == null || target <= 0) return 0.5;
  const err = (actual - target) / target;
  const x = 0.5 + err * 2.15;
  return Math.min(0.88, Math.max(0.12, x));
}

/** Szabad menet: a vezető jobbra, a lemaradók balra, a mezőny a képen marad. */
export function laneXFromGap(gapM: number, maxGapM: number, rank: number): number {
  if (maxGapM < 18) return Math.max(0.16, 0.8 - rank * 0.07);
  const span = Math.max(80, maxGapM);
  const t = Math.min(1, Math.max(0, gapM / span));
  return 0.82 - t * 0.64;
}

/** A kirajzolt bringa külső kerekének távolsága a középponttól. */
export function riderWheelReachPx(scale: number): number {
  return 186 * Math.max(0.5, scale) * 0.42;
}

/** A kerék majdnem a pálya széléig érhet, egy kis belső margóval. */
export function laneBoundsForWheelEdge(width: number, scale: number): { min: number; max: number } {
  const w = Math.max(1, width);
  const inset = riderWheelReachPx(scale) + 6;
  return {
    min: Math.min(0.48, inset / w),
    max: Math.max(0.52, 1 - inset / w),
  };
}

/** Saját pozíció középen: az előrébb lévők jobbra, a hátrébb lévők balra. */
export function laneXFromRelativeGap(deltaM: number, spanM: number, minX = 0.08, maxX = 0.92): number {
  const span = Math.max(80, spanM);
  const t = Math.max(-1, Math.min(1, deltaM / span));
  if (t >= 0) return 0.5 + t * (maxX - 0.5);
  return 0.5 - (-t) * (0.5 - minX);
}

/** Közös ERG: a mezőny együtt marad, a zóna csak kis oldalirányt ad. */
export function laneXFromZone(band: 'low' | 'ok' | 'high', index: number, count: number): number {
  const zone = band === 'low' ? -0.07 : band === 'high' ? 0.07 : 0;
  const stagger = count <= 1 ? 0 : (index - (count - 1) / 2) * 0.03;
  return 0.5 + zone + stagger;
}

/**
 * A lassú bringás a piros sávcsík mellett marad, és onnan még 100 px-rel hátrébb mehet.
 */
export function visibleLaneBounds(width: number): { min: number; max: number } {
  const w = Math.max(1, width);
  const panelRight = Math.min(280, w * 0.46) + 24;
  const riderHalf = 86;
  const besideStripe = Math.min(0.46, Math.max(1 / 3 + 0.03, (panelRight + riderHalf) / w));
  const min = Math.max(0.08, besideStripe - 100 / w);
  return { min, max: 0.88 };
}

export function clampLaneX(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}

export function formatGapM(gapM: number): string {
  if (gapM < 8) return 'együtt';
  if (gapM < 1000) return `−${Math.round(gapM)} m`;
  return `−${(gapM / 1000).toFixed(2)} km`;
}

export type LaneMotion = { x: number; v: number };

/** Rugó-csillapítás: a bringás nem ugrik a célhelyre, hanem lendülettel ér oda. */
export function stepLaneMotion(motion: LaneMotion, targetX: number, dt: number): LaneMotion {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  const stiffness = 7.5;
  const damping = 5.4;
  const ax = (targetX - motion.x) * stiffness - motion.v * damping;
  let v = motion.v + ax * clampedDt;
  const maxV = 0.22;
  if (v > maxV) v = maxV;
  if (v < -maxV) v = -maxV;
  let x = motion.x + v * clampedDt;
  if (x < 0.01) { x = 0.01; v = 0; }
  if (x > 0.99) { x = 0.99; v = 0; }
  return { x, v };
}

export function coachBubble(kidName: string, band: PaceBand, mode: 'power' | 'hr'): string | null {
  if (band === 'ok') return null;
  if (band === 'low') {
    return mode === 'power'
      ? `${kidName}: nyomj rá! Emeld a wattot.`
      : `${kidName}: erőlködj! Emeld a pulzust.`;
  }
  return mode === 'power'
    ? `${kidName}: lassíts! Csökkentsd a wattot.`
    : `${kidName}: lassíts! Engedd lejjebb a pulzust.`;
}

export function formatMmSs(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatStartCountdown(remainMs: number): string {
  const total = Math.max(0, Math.ceil(remainMs / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function scheduledElapsedSec(scheduledAt: string | null | undefined, now = Date.now()): number {
  if (!scheduledAt) return 0;
  const start = new Date(scheduledAt).getTime();
  if (!Number.isFinite(start) || now <= start) return 0;
  return Math.floor((now - start) / 1000);
}

export function stepIntensityColor(powerPct: number | null | undefined): string {
  if (powerPct == null) return '#64748b';
  if (powerPct < 0.55) return '#64748b';
  if (powerPct < 0.75) return '#94a3b8';
  if (powerPct < 0.90) return '#eab308';
  if (powerPct < 1.05) return '#f97316';
  return '#ef4444';
}
