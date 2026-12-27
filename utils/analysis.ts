import type { TrainingZone } from "../types";

const r = (num: number) => Math.round(num);

export const calculateTrainingZones = (ftp: number, maxHr: number, lthr?: number, weight: number = 70): TrainingZone[] => {
  let ftpHR: number;
  if (lthr && lthr > 0) {
    ftpHR = lthr;
  } else {
    ftpHR = Math.round(maxHr * 0.85);
  }

  let hrRest: number;
  if (lthr && lthr > 0) {
    hrRest = Math.round(lthr * 0.6);
  } else {
    hrRest = Math.round(maxHr * 0.5);
  }

  const hrRange = ftpHR - hrRest;

  const zones: { id: string, name: string, desc: string, pMin: number, pMax: number, hMin: number, hMax: number, color: string }[] = [
    {
      id: 'Z1', name: 'Z1 - Regeneráció', desc: 'Aktív pihenés, keringésfokozás',
      pMin: 0, pMax: 0.55,
      hMin: hrRest,
      hMax: Math.round(hrRest + hrRange * 0.2),
      color: 'bg-slate-500'
    },
    {
      id: 'Z2', name: 'Z2 - Aerob Extenzív', desc: 'Zsírégetés, alap állóképesség',
      pMin: 0.55, pMax: 0.75,
      hMin: Math.round(hrRest + hrRange * 0.2),
      hMax: Math.round(hrRest + hrRange * 0.4),
      color: 'bg-emerald-500'
    },
    {
      id: 'Z3', name: 'Z3 - Aerob Intenzív, Tempo', desc: 'Tempó, glikogén raktárak növelése',
      pMin: 0.75, pMax: 0.90,
      hMin: Math.round(hrRest + hrRange * 0.4),
      hMax: Math.round(hrRest + hrRange * 0.65),
      color: 'bg-blue-500'
    },
    {
      id: 'Z4', name: 'Z4 - Aerob-Anaerob átmenet Extenzív (EB)', desc: 'Laktátküszöb emelése',
      pMin: 0.90, pMax: 1.05,
      hMin: Math.round(hrRest + hrRange * 0.65),
      hMax: Math.round(hrRest + hrRange * 0.85),
      color: 'bg-yellow-500'
    },
    {
      id: 'Z5', name: 'Z5 - Aerob-Anaerob átmenet Intenzív (VO2Max)', desc: 'VO2max és anaerob kapacitás',
      pMin: 1.05, pMax: 1.50,
      hMin: Math.round(hrRest + hrRange * 0.85),
      hMax: maxHr,
      color: 'bg-rose-500'
    }
  ];

  return zones.map(z => {
    const pStart = r(ftp * z.pMin);
    const pEnd = r(ftp * z.pMax);
    return {
      id: z.id,
      name: z.name,
      description: z.desc,
      powerRange: [pStart, pEnd],
      hrRange: [z.hMin, z.hMax],
      wKgRange: [parseFloat((pStart / weight).toFixed(1)), parseFloat((pEnd / weight).toFixed(1))],
      colorClass: z.color
    };
  });
};
