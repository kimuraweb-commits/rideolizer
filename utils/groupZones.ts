import type { TrainingZone } from '../types';
import type { GroupKid, ManualZone } from '../types/groupTraining';
import { calculateTrainingZones } from './analysis';

export function resolveFtp(kid: Pick<GroupKid, 'ftp' | 'test10minWatt'>): number {
  if (kid.ftp && kid.ftp > 0) return kid.ftp;
  if (kid.test10minWatt && kid.test10minWatt > 0) return Math.round(kid.test10minWatt * 0.95);
  return 100;
}

export function resolveMaxHr(kid: Pick<GroupKid, 'maxHr' | 'thresholdHr'>): number {
  if (kid.maxHr && kid.maxHr > 0) return kid.maxHr;
  if (kid.thresholdHr && kid.thresholdHr > 0) return Math.round(kid.thresholdHr / 0.85);
  return 190;
}

export function buildZonesForKid(kid: GroupKid): TrainingZone[] {
  const ftp = resolveFtp(kid);
  const maxHr = resolveMaxHr(kid);
  const lthr = kid.thresholdHr && kid.thresholdHr > 0 ? kid.thresholdHr : undefined;
  const auto = calculateTrainingZones(ftp, maxHr, lthr, kid.weightKg || 50);

  if (!kid.powerZones && !kid.hrZones) return auto;

  return auto.map((z, i) => {
    const pz = kid.powerZones?.[i];
    const hz = kid.hrZones?.[i];
    return {
      ...z,
      powerRange: pz
        ? [pz.min, pz.max] as [number, number]
        : z.powerRange,
      hrRange: hz
        ? [hz.min, hz.max] as [number, number]
        : z.hrRange,
      wattRangeStr: pz ? `${pz.min}–${pz.max} W` : z.wattRangeStr,
      hrRangeStr: hz ? `${hz.min}–${hz.max} bpm` : z.hrRangeStr,
    };
  });
}

export function zonesToManual(zones: TrainingZone[]): { power: ManualZone[]; hr: ManualZone[] } {
  return {
    power: zones.map((z) => ({
      id: z.id,
      name: z.name,
      min: z.powerRange[0],
      max: z.powerRange[1],
    })),
    hr: zones.map((z) => ({
      id: z.id,
      name: z.name,
      min: z.hrRange[0],
      max: z.hrRange[1],
    })),
  };
}
