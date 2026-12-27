/**
 * TrainingPeaks / Zwift workout fájl parser (.zwo XML, egyszerű JSON, .erg).
 * Cél: élő vezényléshez lépéslista (idő + célwatt% vagy abszolút watt / HR).
 * Ramp / warmup / cooldown: PowerLow→PowerHigh (és HR) időarányos interpoláció.
 */
import { parseErgWorkout } from './ergWorkoutParser';

export type WorkoutTargetMode = 'power' | 'hr' | 'both';

export interface WorkoutPlanStep {
  id: string;
  name: string;
  durationSec: number;
  /** Abszolút watt, ha megvan */
  targetWatt?: number;
  /** FTP arány 0–1 (aktuális, interpolált ha ramp) */
  powerPct?: number;
  /** Ramp kezdete (FTP arány) */
  powerPctStart?: number;
  /** Ramp vége (FTP arány) */
  powerPctEnd?: number;
  /** Cél pulzus (bpm) */
  targetHr?: number;
  /** Max HR arány 0–1 */
  hrPct?: number;
  hrPctStart?: number;
  hrPctEnd?: number;
  targetHrStart?: number;
  targetHrEnd?: number;
}

export interface WorkoutPlan {
  name: string;
  author?: string;
  description?: string;
  mode: WorkoutTargetMode;
  steps: WorkoutPlanStep[];
  totalDurationSec: number;
  sourceFileName?: string;
}

function normalizePct(raw: number): number {
  return raw > 2 ? raw / 100 : raw;
}

function numAttr(attrs: Record<string, string>, ...keys: string[]): number | undefined {
  for (const k of keys) {
    const v = attrs[k] ?? attrs[k.toLowerCase()] ?? attrs[k.toUpperCase()];
    if (v != null && v !== '') {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

function parseAttrs(attrSource: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrSource))) {
    out[m[1]] = m[2] ?? m[3] ?? '';
  }
  return out;
}

function xmlInner(xml: string, tag: string): string | undefined {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const m = xml.match(re);
  return m?.[1]?.replace(/<[^>]+>/g, '').trim() || undefined;
}

function xmlWorkoutBody(xml: string): string {
  const m = xml.match(/<workout\b[^>]*>([\s\S]*?)<\/workout>/i);
  return m?.[1] ?? xml;
}

function pctFrom(raw: number | undefined): number | undefined {
  if (raw == null || !Number.isFinite(raw)) return undefined;
  return normalizePct(raw);
}

function applyPowerRange(step: WorkoutPlanStep, low?: number, high?: number, flat?: number): void {
  const lo = pctFrom(low);
  const hi = pctFrom(high);
  const mid = pctFrom(flat);
  if (lo != null && hi != null && lo !== hi) {
    step.powerPctStart = lo;
    step.powerPctEnd = hi;
    step.powerPct = (lo + hi) / 2;
  } else if (mid != null) {
    step.powerPct = mid;
  } else if (lo != null) {
    step.powerPct = lo;
  } else if (hi != null) {
    step.powerPct = hi;
  }
}

function applyHrRange(step: WorkoutPlanStep, low?: number, high?: number, flat?: number, hrPct?: number): void {
  if (low != null && high != null && low !== high) {
    step.targetHrStart = Math.round(low);
    step.targetHrEnd = Math.round(high);
    step.targetHr = Math.round((low + high) / 2);
  } else if (flat != null && flat > 0) {
    step.targetHr = Math.round(flat);
  } else if (low != null && low > 0) {
    step.targetHr = Math.round(low);
  }
  if (hrPct != null && Number.isFinite(hrPct)) {
    step.hrPct = normalizePct(hrPct);
  }
}

function flattenZwoSteps(xml: string): WorkoutPlanStep[] {
  const steps: WorkoutPlanStep[] = [];
  const body = xmlWorkoutBody(xml);
  const tagRe = /<(Warmup|Cooldown|SteadyState|FreeRide|Ramp|IntervalsT)\b([^>]*)\/?>/gi;
  let idx = 0;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(body))) {
    const tag = match[1].toLowerCase();
    const attrs = parseAttrs(match[2] || '');
    const durationSec = Math.round(numAttr(attrs, 'Duration', 'duration') || 0) || 60;

    if (tag === 'warmup' || tag === 'cooldown' || tag === 'steadystate' || tag === 'freeride' || tag === 'ramp') {
      const step: WorkoutPlanStep = {
        id: `s${idx++}`,
        name: tag,
        durationSec,
      };
      applyPowerRange(
        step,
        numAttr(attrs, 'PowerLow', 'powerlow'),
        numAttr(attrs, 'PowerHigh', 'powerhigh'),
        numAttr(attrs, 'Power', 'power')
      );
      applyHrRange(
        step,
        numAttr(attrs, 'HeartRateLow', 'heartratelow', 'HrLow'),
        numAttr(attrs, 'HeartRateHigh', 'heartratehigh', 'HrHigh'),
        numAttr(attrs, 'HeartRate', 'heartrate', 'Hr', 'hr'),
        numAttr(attrs, 'HeartRatePercent', 'heartratepercent', 'HrPct')
      );
      steps.push(step);
    } else if (tag === 'intervalst') {
      const on = Number(numAttr(attrs, 'OnDuration', 'onduration') || 0);
      const off = Number(numAttr(attrs, 'OffDuration', 'offduration') || 0);
      const repeat = Number(numAttr(attrs, 'Repeat', 'repeat') || 1);
      const onPower = pctFrom(numAttr(attrs, 'OnPower', 'onpower') || 0);
      const offPower = pctFrom(numAttr(attrs, 'OffPower', 'offpower') || 0);
      const onHr = numAttr(attrs, 'OnHeartRate', 'onheartrate', 'OnHr');
      const offHr = numAttr(attrs, 'OffHeartRate', 'offheartrate', 'OffHr');
      for (let r = 0; r < repeat; r++) {
        if (on > 0) {
          steps.push({
            id: `s${idx++}`,
            name: `interval-on ${r + 1}`,
            durationSec: Math.round(on),
            powerPct: onPower || undefined,
            targetHr: onHr != null && onHr > 0 ? Math.round(onHr) : undefined,
          });
        }
        if (off > 0) {
          steps.push({
            id: `s${idx++}`,
            name: `interval-off ${r + 1}`,
            durationSec: Math.round(off),
            powerPct: offPower || undefined,
            targetHr: offHr != null && offHr > 0 ? Math.round(offHr) : undefined,
          });
        }
      }
    }
  }
  return steps;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Lépésen belüli cél interpolálása (ramp / warmup / cooldown). */
export function interpolateStep(step: WorkoutPlanStep, stepElapsed: number): WorkoutPlanStep {
  const dur = Math.max(1, step.durationSec);
  const t = Math.min(1, Math.max(0, stepElapsed / dur));
  const next: WorkoutPlanStep = { ...step };

  if (step.powerPctStart != null && step.powerPctEnd != null) {
    next.powerPct = lerp(step.powerPctStart, step.powerPctEnd, t);
  }
  if (step.hrPctStart != null && step.hrPctEnd != null) {
    next.hrPct = lerp(step.hrPctStart, step.hrPctEnd, t);
  }
  if (step.targetHrStart != null && step.targetHrEnd != null) {
    next.targetHr = Math.round(lerp(step.targetHrStart, step.targetHrEnd, t));
  }
  return next;
}

export function resolveStepTargetWatt(step: WorkoutPlanStep, ftp: number): number | null {
  if (step.targetWatt != null && step.targetWatt > 0) return Math.round(step.targetWatt);
  if (step.powerPct != null && ftp > 0) return Math.round(ftp * step.powerPct);
  return null;
}

export function resolveStepTargetHr(step: WorkoutPlanStep, maxHr: number): number | null {
  if (step.targetHr != null && step.targetHr > 0) return Math.round(step.targetHr);
  if (step.hrPct != null && maxHr > 0) return Math.round(maxHr * step.hrPct);
  return null;
}

function planMode(steps: WorkoutPlanStep[]): WorkoutTargetMode {
  const hasPower = steps.some((s) => s.targetWatt != null || s.powerPct != null || s.powerPctStart != null);
  const hasHr = steps.some((s) =>
    s.targetHr != null || s.hrPct != null || s.targetHrStart != null || s.hrPctStart != null
  );
  return hasPower && hasHr ? 'both' : hasHr ? 'hr' : 'power';
}

function parseJsonPlan(text: string, fileName: string): WorkoutPlan {
  const raw = JSON.parse(text);
  const stepsRaw = raw.steps || raw.workout?.steps || [];
  const steps: WorkoutPlanStep[] = (stepsRaw as any[]).map((s, i) => {
    const durationSec = Math.round(Number(s.durationSec || s.duration || 60));
    const step: WorkoutPlanStep = {
      id: String(s.id || `s${i}`),
      name: String(s.name || `step ${i + 1}`),
      durationSec,
      targetWatt: s.targetWatt != null ? Number(s.targetWatt) : undefined,
      powerPct: s.powerPct != null ? Number(s.powerPct) : undefined,
      targetHr: s.targetHr != null ? Number(s.targetHr) : (s.hr != null ? Number(s.hr) : undefined),
      hrPct: s.hrPct != null ? Number(s.hrPct) : undefined,
    };
    const pStart = s.powerPctStart ?? s.powerLow;
    const pEnd = s.powerPctEnd ?? s.powerHigh;
    if (pStart != null && pEnd != null) {
      applyPowerRange(step, Number(pStart), Number(pEnd), step.powerPct);
    }
    const hrStart = s.targetHrStart ?? s.hrLow;
    const hrEnd = s.targetHrEnd ?? s.hrHigh;
    if (hrStart != null && hrEnd != null) {
      applyHrRange(step, Number(hrStart), Number(hrEnd), step.targetHr, step.hrPct);
    }
    return step;
  });
  if (!steps.length) throw new Error('A JSON workout üres.');
  return {
    name: String(raw.name || fileName),
    mode: planMode(steps),
    steps,
    totalDurationSec: steps.reduce((s, x) => s + x.durationSec, 0),
    sourceFileName: fileName,
  };
}

function parseZwoPlan(text: string, fileName: string): WorkoutPlan {
  const title = xmlInner(text, 'name') || fileName;
  const author = xmlInner(text, 'author');
  const description = xmlInner(text, 'description');
  const steps = flattenZwoSteps(text);
  if (!steps.length) throw new Error('A ZWO fájlban nem találtam lépéseket.');
  return {
    name: title,
    author,
    description,
    mode: planMode(steps),
    steps,
    totalDurationSec: steps.reduce((s, x) => s + x.durationSec, 0),
    sourceFileName: fileName,
  };
}

/** Szöveges workout (ZWO, JSON vagy ERG) – tesztekhez és fájl parse-hoz */
export function parseWorkoutText(text: string, fileName: string, referenceFtp = 200): WorkoutPlan {
  const nameLower = fileName.toLowerCase();
  if (nameLower.endsWith('.json')) return parseJsonPlan(text, fileName);
  if (nameLower.endsWith('.erg') || /\[COURSE DATA\]/i.test(text)) {
    return parseErgWorkout(text, fileName, referenceFtp);
  }
  if (nameLower.endsWith('.zwo') || text.trim().startsWith('<')) return parseZwoPlan(text, fileName);
  throw new Error('Nem támogatott workout formátum. Használj .erg, .zwo vagy .json fájlt (TP export).');
}

export async function parseTpWorkoutFile(file: File, referenceFtp = 200): Promise<WorkoutPlan> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.fit')) {
    const { parseFitFileAsWorkout } = await import('./fitWorkoutParser');
    return parseFitFileAsWorkout(await file.arrayBuffer(), file.name, referenceFtp);
  }
  const text = await file.text();
  return parseWorkoutText(text, file.name, referenceFtp);
}

/** A következő szakasz kezdete, vagy a terv vége, ha már az utolsó szakaszban vagyunk. */
export function nextPlanStepStart(plan: WorkoutPlan, elapsedSec: number): number {
  const at = getPlanStepAt(plan, elapsedSec);
  if (!at) return plan.totalDurationSec;
  return Math.min(plan.totalDurationSec, elapsedSec + at.stepRemaining);
}

/** Aktuális lépés az eltelt idő alapján (ramp interpolációval) */
export function getPlanStepAt(
  plan: WorkoutPlan,
  elapsedSec: number
): { step: WorkoutPlanStep; index: number; stepElapsed: number; stepRemaining: number } | null {
  let t = 0;
  for (let i = 0; i < plan.steps.length; i++) {
    const raw = plan.steps[i];
    if (elapsedSec < t + raw.durationSec) {
      const stepElapsed = elapsedSec - t;
      return {
        step: interpolateStep(raw, stepElapsed),
        index: i,
        stepElapsed,
        stepRemaining: Math.max(0, raw.durationSec - stepElapsed),
      };
    }
    t += raw.durationSec;
  }
  return null;
}
