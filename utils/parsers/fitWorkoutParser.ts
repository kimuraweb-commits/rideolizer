/**
 * TrainingPeaks / Garmin FIT workout (.fit) → WorkoutPlan.
 * Az abszolút wattot százalékra váltjuk, hogy minden gyerek a saját FTP-jén kapja ugyanazt a lépést.
 */
import type { WorkoutPlan, WorkoutPlanStep } from './tpWorkoutParser';

type Field = { num: number; size: number; base: number };
type Definition = { global: number; fields: Field[]; littleEndian: boolean; devSizes: number[] };

const INVALID_U32 = 0xffffffff;

function u16(view: DataView, off: number, le: boolean): number {
  return view.getUint16(off, le);
}
function u32(view: DataView, off: number, le: boolean): number {
  return view.getUint32(off, le);
}

function readField(view: DataView, off: number, field: Field, le: boolean): number | string | null {
  if (off + field.size > view.byteLength) return null;
  if (field.base === 7 || field.size > 4) {
    const bytes = new Uint8Array(view.buffer, view.byteOffset + off, field.size);
    const end = bytes.indexOf(0);
    const slice = end >= 0 ? bytes.subarray(0, end) : bytes;
    return new TextDecoder().decode(slice).trim();
  }
  if (field.size === 1) {
    const v = view.getUint8(off);
    if (v === 0xff) return null;
    return field.base === 1 ? view.getInt8(off) : v;
  }
  if (field.size === 2) {
    const v = u16(view, off, le);
    if (v === 0xffff) return null;
    return field.base === 3 ? view.getInt16(off, le) : v;
  }
  if (field.size === 4) {
    const v = u32(view, off, le);
    if (v === INVALID_U32) return null;
    return field.base === 5 ? view.getInt32(off, le) : v;
  }
  return null;
}

type RawStep = {
  name: string;
  durationType: number | null;
  durationValue: number | null;
  targetType: number | null;
  targetValue: number | null;
  low: number | null;
  high: number | null;
  intensity: number | null;
  index: number;
};

function decodePowerTarget(low: number | null, high: number | null): { pct?: number; pctStart?: number; pctEnd?: number; watts?: number; wattsLow?: number; wattsHigh?: number } {
  if (low == null && high == null) return {};
  const a = low ?? high!;
  const b = high ?? low!;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  // TrainingPeaks: az abszolút watt 1000-rel eltolva érkezik (1151 → 151 W).
  if (lo >= 1000 || hi >= 1000) {
    const wLo = lo >= 1000 ? lo - 1000 : lo;
    const wHi = hi >= 1000 ? hi - 1000 : hi;
    return { wattsLow: wLo, wattsHigh: wHi, watts: Math.round((wLo + wHi) / 2) };
  }
  // 0–100, vagy 0–2: FTP százalék
  const scale = hi > 2 ? 100 : 1;
  const pLo = lo / scale;
  const pHi = hi / scale;
  if (Math.abs(pHi - pLo) > 0.005) {
    return { pctStart: pLo, pctEnd: pHi, pct: (pLo + pHi) / 2 };
  }
  return { pct: pLo };
}

function stepFromRaw(raw: RawStep, referenceFtp: number, seq: number): WorkoutPlanStep | null {
  // 0 = time (ezredmásodperc), 5 = open, 6 = repeat
  if (raw.durationType === 6) return null;
  let durationSec = 0;
  if (raw.durationType === 0 && raw.durationValue != null) {
    durationSec = Math.max(1, Math.round(raw.durationValue / 1000));
  } else if (raw.durationType === 5 || raw.durationType == null) {
    durationSec = 600;
  } else {
    return null;
  }

  const step: WorkoutPlanStep = {
    id: `fit-${seq}`,
    name: raw.name || (raw.intensity === 2 ? 'bemelegítés' : raw.intensity === 3 ? 'levezetés' : `lépés ${seq + 1}`),
    durationSec,
  };

  if (raw.targetType === 4 || raw.targetType === 7 || raw.targetType === 8) {
    const decoded = decodePowerTarget(raw.low, raw.high);
    if (decoded.pct != null) {
      step.powerPct = decoded.pct;
      if (decoded.pctStart != null) step.powerPctStart = decoded.pctStart;
      if (decoded.pctEnd != null) step.powerPctEnd = decoded.pctEnd;
    } else if (decoded.watts != null && referenceFtp > 0) {
      const lo = (decoded.wattsLow ?? decoded.watts) / referenceFtp;
      const hi = (decoded.wattsHigh ?? decoded.watts) / referenceFtp;
      step.powerPct = decoded.watts / referenceFtp;
      if (Math.abs(hi - lo) > 0.01) {
        step.powerPctStart = lo;
        step.powerPctEnd = hi;
      }
    }
  } else if (raw.targetType === 1 && raw.low != null) {
    const lo = raw.low > 1000 ? raw.low - 1000 : raw.low;
    const hi = raw.high != null ? (raw.high > 1000 ? raw.high - 1000 : raw.high) : lo;
    if (lo > 0 && lo < 40) {
      step.hrPct = ((lo + hi) / 2) / 100;
    } else if (lo >= 40) {
      step.targetHr = Math.round((lo + hi) / 2);
      if (hi !== lo) {
        step.targetHrStart = Math.round(lo);
        step.targetHrEnd = Math.round(hi);
      }
    }
  }

  if (raw.durationType === 5 && !step.name) step.name = 'levezetés';
  return step;
}

function expandRepeats(raw: RawStep[]): RawStep[] {
  const out: RawStep[] = [];
  for (const step of raw) {
    if (step.durationType !== 6) {
      out.push(step);
      continue;
    }
    const from = step.durationValue ?? 0;
    const reps = Math.max(1, Math.round(step.targetValue ?? 1));
    const block = raw.filter((s) => s.durationType !== 6 && s.index >= from && s.index < step.index);
    // Az első kör már bent van a listában; a maradék ismétlés következik.
    for (let r = 1; r < reps; r++) out.push(...block);
  }
  return out;
}

export function parseFitWorkout(buffer: ArrayBuffer, fileName: string, referenceFtp = 200): WorkoutPlan {
  const view = new DataView(buffer);
  if (view.byteLength < 14) throw new Error('A FIT fájl túl rövid.');
  const headerSize = view.getUint8(0);
  const magic = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (magic !== '.FIT') throw new Error('Ez nem FIT fájl.');
  const dataSize = view.getUint32(4, true);
  let off = headerSize;
  const end = Math.min(view.byteLength - 2, headerSize + dataSize);

  const defs = new Map<number, Definition>();
  const rawSteps: RawStep[] = [];
  let workoutName = '';
  let fileType: number | null = null;

  while (off < end) {
    const rec = view.getUint8(off);
    off += 1;
    if (rec & 0x80) continue;
    const local = rec & 0x0f;
    if (rec & 0x40) {
      const arch = view.getUint8(off + 1);
      const le = arch === 0;
      const global = u16(view, off + 2, le);
      const n = view.getUint8(off + 4);
      off += 5;
      const fields: Field[] = [];
      for (let i = 0; i < n; i++) {
        fields.push({ num: view.getUint8(off), size: view.getUint8(off + 1), base: view.getUint8(off + 2) });
        off += 3;
      }
      const devSizes: number[] = [];
      if (rec & 0x20) {
        const dn = view.getUint8(off);
        off += 1;
        for (let i = 0; i < dn; i++) {
          devSizes.push(view.getUint8(off + 1));
          off += 3;
        }
      }
      defs.set(local, { global, fields, littleEndian: le, devSizes });
      continue;
    }

    const def = defs.get(local);
    if (!def) throw new Error('Hibás FIT workout: hiányzó definíció.');
    const values = new Map<number, number | string | null>();
    for (const field of def.fields) {
      values.set(field.num, readField(view, off, field, def.littleEndian));
      off += field.size;
    }
    for (const size of def.devSizes) off += size;

    if (def.global === 0) {
      const t = values.get(0);
      if (typeof t === 'number') fileType = t;
    } else if (def.global === 26) {
      const name = values.get(8);
      if (typeof name === 'string' && name) workoutName = name;
    } else if (def.global === 27) {
      const num = (key: number) => {
        const v = values.get(key);
        return typeof v === 'number' ? v : null;
      };
      const name = values.get(0);
      rawSteps.push({
        name: typeof name === 'string' ? name : '',
        durationType: num(1),
        durationValue: num(2),
        targetType: num(3),
        targetValue: num(4),
        low: num(5),
        high: num(6),
        intensity: num(7),
        index: num(254) ?? rawSteps.length,
      });
    }
  }

  if (fileType != null && fileType !== 5) {
    throw new Error('Ez a FIT nem edzésterv. Tölts fel TrainingPeaks workout .fit fájlt.');
  }
  if (!rawSteps.length) throw new Error('A FIT workoutban nincs lépés.');

  const expanded = expandRepeats(rawSteps);
  const steps: WorkoutPlanStep[] = [];
  expanded.forEach((raw, i) => {
    const step = stepFromRaw(raw, referenceFtp, i);
    if (step) steps.push(step);
  });
  if (!steps.length) throw new Error('A FIT workout lépéseit nem sikerült értelmezni.');

  const hasPower = steps.some((s) => s.powerPct != null);
  const hasHr = steps.some((s) => s.targetHr != null || s.hrPct != null);
  return {
    name: workoutName || fileName.replace(/\.fit$/i, ''),
    description: referenceFtp > 0 ? `Százalékos cél, referencia FTP ${Math.round(referenceFtp)} W` : undefined,
    mode: hasPower && hasHr ? 'both' : hasHr ? 'hr' : 'power',
    steps,
    totalDurationSec: steps.reduce((sum, s) => sum + s.durationSec, 0),
    sourceFileName: fileName,
  };
}

export function readFitFileType(buffer: ArrayBuffer): number | null {
  const view = new DataView(buffer);
  if (view.byteLength < 14) return null;
  const headerSize = view.getUint8(0);
  const magic = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (magic !== '.FIT') return null;
  const dataSize = view.getUint32(4, true);
  let off = headerSize;
  const end = Math.min(view.byteLength - 2, headerSize + dataSize);
  const defs = new Map<number, Definition>();
  while (off < end) {
    const rec = view.getUint8(off);
    off += 1;
    if (rec & 0x80) continue;
    const local = rec & 0x0f;
    if (rec & 0x40) {
      const le = view.getUint8(off + 1) === 0;
      const global = view.getUint16(off + 2, le);
      const n = view.getUint8(off + 4);
      off += 5;
      const fields: Field[] = [];
      for (let i = 0; i < n; i++) {
        fields.push({ num: view.getUint8(off), size: view.getUint8(off + 1), base: view.getUint8(off + 2) });
        off += 3;
      }
      const devSizes: number[] = [];
      if (rec & 0x20) {
        const dn = view.getUint8(off);
        off += 1;
        for (let i = 0; i < dn; i++) {
          devSizes.push(view.getUint8(off + 1));
          off += 3;
        }
      }
      defs.set(local, { global, fields, littleEndian: le, devSizes });
      continue;
    }
    const def = defs.get(local);
    if (!def) return null;
    const values = new Map<number, number | string | null>();
    for (const field of def.fields) {
      values.set(field.num, readField(view, off, field, def.littleEndian));
      off += field.size;
    }
    for (const size of def.devSizes) off += size;
    if (def.global === 0) {
      const t = values.get(0);
      return typeof t === 'number' ? t : null;
    }
  }
  return null;
}

const ACTIVITY_BUCKET_SEC = 15;

/** Felvett FIT menetből ERG edzés: 15 mp-es átlagwatt, a referencia FTP-hez viszonyítva. */
export function parseFitActivityWorkout(buffer: ArrayBuffer, fileName: string, referenceFtp = 200): WorkoutPlan {
  const view = new DataView(buffer);
  if (view.byteLength < 14) throw new Error('A FIT fájl túl rövid.');
  const headerSize = view.getUint8(0);
  const magic = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (magic !== '.FIT') throw new Error('Ez nem FIT fájl.');
  const dataSize = view.getUint32(4, true);
  let off = headerSize;
  const end = Math.min(view.byteLength - 2, headerSize + dataSize);
  const defs = new Map<number, Definition>();
  const records: Array<{ t: number; watt: number }> = [];
  let fileType: number | null = null;
  let sessionName = '';

  while (off < end) {
    const rec = view.getUint8(off);
    off += 1;
    if (rec & 0x80) continue;
    const local = rec & 0x0f;
    if (rec & 0x40) {
      const le = view.getUint8(off + 1) === 0;
      const global = view.getUint16(off + 2, le);
      const n = view.getUint8(off + 4);
      off += 5;
      const fields: Field[] = [];
      for (let i = 0; i < n; i++) {
        fields.push({ num: view.getUint8(off), size: view.getUint8(off + 1), base: view.getUint8(off + 2) });
        off += 3;
      }
      const devSizes: number[] = [];
      if (rec & 0x20) {
        const dn = view.getUint8(off);
        off += 1;
        for (let i = 0; i < dn; i++) {
          devSizes.push(view.getUint8(off + 1));
          off += 3;
        }
      }
      defs.set(local, { global, fields, littleEndian: le, devSizes });
      continue;
    }
    const def = defs.get(local);
    if (!def) throw new Error('Hibás FIT: hiányzó definíció.');
    const values = new Map<number, number | string | null>();
    for (const field of def.fields) {
      values.set(field.num, readField(view, off, field, def.littleEndian));
      off += field.size;
    }
    for (const size of def.devSizes) off += size;

    if (def.global === 0) {
      const t = values.get(0);
      if (typeof t === 'number') fileType = t;
    } else if (def.global === 18) {
      const name = values.get(110);
      if (typeof name === 'string' && name) sessionName = name;
    } else if (def.global === 20) {
      const t = values.get(253);
      const watt = values.get(7);
      if (typeof t === 'number') {
        records.push({ t, watt: typeof watt === 'number' && watt > 0 ? watt : 0 });
      }
    }
  }

  if (fileType != null && fileType !== 4) {
    throw new Error('Ez a FIT nem felvett menet.');
  }
  if (records.length < 2) throw new Error('A FIT menetben nincs teljesítményadat.');
  if (!(referenceFtp > 0)) throw new Error('A felvett menethez referencia FTP kell.');

  const t0 = records[0].t;
  const durationSec = Math.max(ACTIVITY_BUCKET_SEC, records[records.length - 1].t - t0);
  const steps: WorkoutPlanStep[] = [];
  let lastWatt = records[0].watt;
  for (let start = 0; start < durationSec; start += ACTIVITY_BUCKET_SEC) {
    const slice = records.filter((row) => row.t - t0 >= start && row.t - t0 < start + ACTIVITY_BUCKET_SEC);
    const watt = slice.length
      ? Math.round(slice.reduce((sum, row) => sum + row.watt, 0) / slice.length)
      : lastWatt;
    lastWatt = watt;
    const duration = Math.min(ACTIVITY_BUCKET_SEC, durationSec - start);
    const powerPct = watt / referenceFtp;
    const prev = steps[steps.length - 1];
    if (prev && Math.abs((prev.powerPct || 0) - powerPct) < 0.0005) {
      prev.durationSec += duration;
      continue;
    }
    steps.push({
      id: `fit-act-${steps.length}`,
      name: `${Math.round(powerPct * 100)}%`,
      durationSec: duration,
      powerPct,
    });
  }

  const dateMatch = fileName.match(/(20\d{2}-\d{2}-\d{2})/);
  const name = dateMatch
    ? `Cyclocross menet ${dateMatch[1]}`
    : sessionName || fileName.replace(/\.fit$/i, '');

  return {
    name,
    description: `Felvett menetből készült edzés, referencia FTP ${Math.round(referenceFtp)} W`,
    mode: 'power',
    steps,
    totalDurationSec: steps.reduce((sum, step) => sum + step.durationSec, 0),
    sourceFileName: fileName,
  };
}

/** Workout FIT, vagy felvett menetből készített edzés. */
export function parseFitFileAsWorkout(buffer: ArrayBuffer, fileName: string, referenceFtp = 200): WorkoutPlan {
  const fileType = readFitFileType(buffer);
  if (fileType === 4) return parseFitActivityWorkout(buffer, fileName, referenceFtp);
  return parseFitWorkout(buffer, fileName, referenceFtp);
}

export function fitFileNeedsReferenceFtp(buffer: ArrayBuffer): boolean {
  return readFitFileType(buffer) === 4 || fitBufferHasAbsolutePower(buffer);
}

/** A FIT lépései között van-e 1000 fölötti, abszolút wattos TrainingPeaks cél. */
export function fitBufferHasAbsolutePower(buffer: ArrayBuffer): boolean {
  const view = new DataView(buffer);
  if (view.byteLength < 14) return false;
  const headerSize = view.getUint8(0);
  const dataSize = view.getUint32(4, true);
  let off = headerSize;
  const end = Math.min(view.byteLength - 2, headerSize + dataSize);
  const defs = new Map<number, Definition>();
  while (off < end) {
    const rec = view.getUint8(off);
    off += 1;
    if (rec & 0x80) continue;
    const local = rec & 0x0f;
    if (rec & 0x40) {
      const le = view.getUint8(off + 1) === 0;
      const global = view.getUint16(off + 2, le);
      const n = view.getUint8(off + 4);
      off += 5;
      const fields: Field[] = [];
      for (let i = 0; i < n; i++) {
        fields.push({ num: view.getUint8(off), size: view.getUint8(off + 1), base: view.getUint8(off + 2) });
        off += 3;
      }
      const devSizes: number[] = [];
      if (rec & 0x20) {
        const dn = view.getUint8(off);
        off += 1;
        for (let i = 0; i < dn; i++) {
          devSizes.push(view.getUint8(off + 1));
          off += 3;
        }
      }
      defs.set(local, { global, fields, littleEndian: le, devSizes });
      continue;
    }
    const def = defs.get(local);
    if (!def) return false;
    for (const field of def.fields) {
      if (def.global === 27 && (field.num === 5 || field.num === 6) && field.size === 4) {
        const v = view.getUint32(off, def.littleEndian);
        if (v !== 0xffffffff && v >= 1000) return true;
      }
      off += field.size;
    }
    for (const size of def.devSizes) off += size;
  }
  return false;
}
