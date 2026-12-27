import { parseErgWorkout } from './parsers/ergWorkoutParser';
import { parseFitActivityWorkout } from './parsers/fitWorkoutParser';
import type { WorkoutPlan } from './parsers/tpWorkoutParser';

/** A feltöltött ERG fájlok FTP-je; a felvett menet is ehhez skálázódik. */
export const CYCLOCROSS_REFERENCE_FTP = 290;

export type CyclocrossWorkout = {
  id: string;
  blurb: string;
  plan: WorkoutPlan;
};

export const CYCLOCROSS_LOOP_ID = 'cx-loop';

export type CyclocrossWorkoutChoice = {
  id: string;
  label: string;
  blurb: string;
};

const SOURCES: Array<{
  id: string;
  fileName: string;
  kind: 'erg' | 'fit-activity';
  label: string;
  blurb: string;
}> = [
  {
    id: 'cx-5x8-2040',
    fileName: '2026-11-23_5x8p204040.erg',
    kind: 'erg',
    label: '5×8 20/40',
    blurb: 'Öt 8 perces 20/40 blokk, 10 perc pihenővel.',
  },
  {
    id: 'cx-3x8-3030',
    fileName: '2027-01-21_3x8p3030ov.erg',
    kind: 'erg',
    label: '3×8 30/30',
    blurb: 'Három 8 perces 30/30 over-under blokk.',
  },
  {
    id: 'cx-ride-2026-12-05',
    fileName: '2026-12-05-cyclocross.fit',
    kind: 'fit-activity',
    label: 'Felvett cyclocross menet',
    blurb: 'Felvett cyclocross menet, a teljesítmény a saját FTP-re skálázódik.',
  },
];

export const CYCLOCROSS_WORKOUT_CHOICES: CyclocrossWorkoutChoice[] = [
  {
    id: CYCLOCROSS_LOOP_ID,
    label: 'Cyclocross kör',
    blurb: '14 km szabad menet, folyamatosan változó talaj.',
  },
  ...SOURCES.map((source) => ({
    id: source.id,
    label: source.label,
    blurb: source.blurb,
  })),
];

function publicUrl(fileName: string): string {
  return `/group-workouts/cyclocross/${fileName}`;
}

export async function loadCyclocrossWorkouts(referenceFtp = CYCLOCROSS_REFERENCE_FTP): Promise<CyclocrossWorkout[]> {
  const ftp = referenceFtp > 0 ? referenceFtp : CYCLOCROSS_REFERENCE_FTP;
  const items: CyclocrossWorkout[] = [];
  for (const source of SOURCES) {
    const res = await fetch(publicUrl(source.fileName));
    if (!res.ok) throw new Error(`A cyclocross edzés nem tölthető be: ${source.fileName}`);
    const plan = source.kind === 'erg'
      ? parseErgWorkout(await res.text(), source.fileName, ftp)
      : parseFitActivityWorkout(await res.arrayBuffer(), source.fileName, ftp);
    items.push({ id: source.id, blurb: source.blurb, plan });
  }
  return items;
}

export function cyclocrossWorkoutById(items: CyclocrossWorkout[], id: string | null): CyclocrossWorkout | null {
  if (!id) return null;
  return items.find((item) => item.id === id) || null;
}
