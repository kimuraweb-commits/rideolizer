/** Cycling Power Measurement (0x2A63): 16 bites zászló, a teljesítmény a 2. bájttól. */
export function parseCyclingPowerMeasurement(view: DataView): {
  power: number | null;
  crankRevs: number | null;
  crankEventTime: number | null;
} {
  if (view.byteLength < 4) return { power: null, crankRevs: null, crankEventTime: null };
  const flags = view.getUint16(0, true);
  const power = view.getInt16(2, true);
  let offset = 4;
  if (flags & 0x01) offset += 1; // pedal power balance
  if (flags & 0x04) offset += 2; // accumulated torque
  if (flags & 0x10) offset += 6; // wheel revolution
  let crankRevs: number | null = null;
  let crankEventTime: number | null = null;
  if ((flags & 0x20) && view.byteLength >= offset + 4) {
    crankRevs = view.getUint16(offset, true);
    crankEventTime = view.getUint16(offset + 2, true);
  }
  return {
    power: Number.isFinite(power) ? power : null,
    crankRevs,
    crankEventTime,
  };
}

/** CSC Measurement (0x2A5B) hajtókar-adata. */
export function parseCscCrank(view: DataView): { crankRevs: number; crankEventTime: number } | null {
  if (view.byteLength < 1) return null;
  const flags = view.getUint8(0);
  let offset = 1;
  if (flags & 0x01) offset += 6;
  if (!(flags & 0x02) || view.byteLength < offset + 4) return null;
  return {
    crankRevs: view.getUint16(offset, true),
    crankEventTime: view.getUint16(offset + 2, true),
  };
}

/** Kadencia az egymást követő hajtókar-mintákból. Az idő 1/1024 másodperc, 16 biten körbefordul. */
export function cadenceFromCrank(
  prev: { crankRevs: number; crankEventTime: number } | null,
  next: { crankRevs: number; crankEventTime: number }
): number | null {
  if (!prev) return null;
  let dRev = next.crankRevs - prev.crankRevs;
  let dTime = next.crankEventTime - prev.crankEventTime;
  if (dRev < 0) dRev += 65536;
  if (dTime < 0) dTime += 65536;
  if (dTime <= 0 || dRev <= 0) return null;
  const rpm = (dRev * 1024 * 60) / dTime;
  if (!Number.isFinite(rpm) || rpm < 0 || rpm > 220) return null;
  return Math.round(rpm);
}
