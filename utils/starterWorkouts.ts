import type { WorkoutPlan, WorkoutPlanStep } from './parsers/tpWorkoutParser';

function step(id: string, name: string, durationSec: number, powerPct: number): WorkoutPlanStep {
  return { id, name, durationSec, powerPct };
}

function plan(name: string, description: string, steps: WorkoutPlanStep[]): WorkoutPlan {
  return {
    name,
    description,
    mode: 'power',
    steps,
    totalDurationSec: steps.reduce((sum, item) => sum + item.durationSec, 0),
    sourceFileName: `starter:${name}`,
  };
}

export const STARTER_WORKOUTS: Array<{ id: string; plan: WorkoutPlan }> = [
  {
    id: 'starter-recovery',
    plan: plan('Regeneráló 30 perc', 'Könnyű pörgetés, FTP 50% körül.', [
      step('r1', 'Bemelegítés', 300, 0.45),
      step('r2', 'Regenerálás', 1200, 0.55),
      step('r3', 'Levezetés', 300, 0.4),
    ]),
  },
  {
    id: 'starter-endurance',
    plan: plan('Állóképesség 3×10', 'Három tízperces blokk FTP 75%-on.', [
      step('e1', 'Bemelegítés', 600, 0.5),
      step('e2', 'Blokk 1', 600, 0.75),
      step('e3', 'Pihenő', 180, 0.5),
      step('e4', 'Blokk 2', 600, 0.75),
      step('e5', 'Pihenő', 180, 0.5),
      step('e6', 'Blokk 3', 600, 0.75),
      step('e7', 'Levezetés', 300, 0.4),
    ]),
  },
  {
    id: 'starter-sweetspot',
    plan: plan('Sweet spot 2×12', 'Két tizenkét perces blokk FTP 88%-on.', [
      step('s1', 'Bemelegítés', 600, 0.55),
      step('s2', 'Sweet spot 1', 720, 0.88),
      step('s3', 'Pihenő', 240, 0.5),
      step('s4', 'Sweet spot 2', 720, 0.88),
      step('s5', 'Levezetés', 300, 0.45),
    ]),
  },
  {
    id: 'starter-vo2',
    plan: plan('VO2 5×3', 'Öt háromperces blokk FTP 115%-on.', [
      step('v1', 'Bemelegítés', 600, 0.55),
      step('v2', 'VO2 1', 180, 1.15),
      step('v3', 'Pihenő', 180, 0.5),
      step('v4', 'VO2 2', 180, 1.15),
      step('v5', 'Pihenő', 180, 0.5),
      step('v6', 'VO2 3', 180, 1.15),
      step('v7', 'Pihenő', 180, 0.5),
      step('v8', 'VO2 4', 180, 1.15),
      step('v9', 'Pihenő', 180, 0.5),
      step('v10', 'VO2 5', 180, 1.15),
      step('v11', 'Levezetés', 300, 0.4),
    ]),
  },
  {
    id: 'starter-ftp-ramp',
    plan: plan(
      'FTP rámpateszt',
      'Egyperces lépcsők. A teszt után az FTP-t a profilban kézzel frissítsd: a legutolsó befejezett perc átlagának kb. 75%-a.',
      [
        step('f1', 'Bemelegítés', 300, 0.4),
        ...Array.from({ length: 16 }, (_, index) => {
          const pct = 0.5 + index * 0.05;
          return step(`f-ramp-${index + 1}`, `${Math.round(pct * 100)}%`, 60, pct);
        }),
        step('f-end', 'Levezetés', 300, 0.4),
      ]
    ),
  },
];

export function starterWorkoutById(id: string): WorkoutPlan | null {
  return STARTER_WORKOUTS.find((item) => item.id === id)?.plan || null;
}
