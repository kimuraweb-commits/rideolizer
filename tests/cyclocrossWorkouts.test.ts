import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseErgWorkout } from '../utils/parsers/ergWorkoutParser.ts';
import { parseWorkoutText } from '../utils/parsers/tpWorkoutParser.ts';
import {
  parseFitActivityWorkout,
  parseFitFileAsWorkout,
  parseFitWorkout,
  readFitFileType,
} from '../utils/parsers/fitWorkoutParser.ts';
import { CYCLOCROSS_REFERENCE_FTP } from '../utils/cyclocrossWorkouts.ts';
import { workoutWorldRoute } from '../utils/worldRoute.ts';

const dir = dirname(fileURLToPath(import.meta.url));
const cxDir = join(dir, '../public/group-workouts/cyclocross');

function fitBuffer(fileName: string): ArrayBuffer {
  const buf = readFileSync(join(cxDir, fileName));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

describe('cyclocross workouts', () => {
  it('parses the 5x8 20/40 ERG into FTP percentages', () => {
    const text = readFileSync(join(cxDir, '2026-11-23_5x8p204040.erg'), 'utf8');
    const plan = parseWorkoutText(text, '2026-11-23_5x8p204040.erg');
    assert.equal(plan.name, '5x8p 20/40 400 wattal');
    assert.equal(plan.totalDurationSec, 100 * 60);
    assert.equal(plan.steps[0].durationSec, 600);
    assert.ok(Math.abs((plan.steps[0].powerPct || 0) - 139 / 290) < 0.001);
    const hard = plan.steps.filter((step) => (step.powerPct || 0) > 1.3);
    assert.equal(hard.length, 40);
    assert.equal(hard[0].durationSec, 20);
    const easy = plan.steps.filter((step) => step.durationSec === 40 && Math.abs((step.powerPct || 0) - 145 / 290) < 0.001);
    assert.equal(easy.length, 40);
    const route = workoutWorldRoute('cyclocross', plan);
    assert.equal(route.world, 'cyclocross');
    assert.ok(route.distanceM > 1000);
  });

  it('parses the 3x8 30/30 over-under ERG', () => {
    const text = readFileSync(join(cxDir, '2027-01-21_3x8p3030ov.erg'), 'utf8');
    const plan = parseErgWorkout(text, '2027-01-21_3x8p3030ov.erg');
    assert.equal(plan.name, '3x8p 30/30 overunder');
    assert.equal(plan.totalDurationSec, 90 * 60);
    assert.equal(plan.steps[0].durationSec, 20 * 60);
    const blocks = plan.steps.filter((step) => step.durationSec === 30 && (step.powerPct || 0) > 1.3);
    assert.equal(blocks.length, 24);
  });

  it('turns the recorded cyclocross FIT into a scalable ERG plan', () => {
    const ab = fitBuffer('2026-12-05-cyclocross.fit');
    assert.equal(readFitFileType(ab), 4);
    assert.throws(() => parseFitWorkout(ab, 'ride.fit', CYCLOCROSS_REFERENCE_FTP), /nem edzésterv/);
    const plan = parseFitFileAsWorkout(ab, '2026-12-05-cyclocross.fit', CYCLOCROSS_REFERENCE_FTP);
    assert.equal(plan.name, 'Cyclocross menet 2026-12-05');
    assert.ok(plan.totalDurationSec > 3600 && plan.totalDurationSec < 3800);
    assert.ok(plan.steps.length > 20);
    assert.ok(plan.steps.every((step) => step.powerPct != null && step.durationSec > 0));
    const half = parseFitActivityWorkout(ab, '2026-12-05-cyclocross.fit', CYCLOCROSS_REFERENCE_FTP / 2);
    assert.ok((half.steps[0].powerPct || 0) > (plan.steps[0].powerPct || 0) * 1.8);
  });
});
