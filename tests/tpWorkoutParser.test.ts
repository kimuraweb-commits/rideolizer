import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getPlanStepAt,
  nextPlanStepStart,
  interpolateStep,
  parseWorkoutText,
  resolveStepTargetHr,
  resolveStepTargetWatt,
} from '../utils/parsers/tpWorkoutParser.ts';

const ZWO = `<?xml version="1.0"?>
<workout_file>
  <name>Ramp teszt</name>
  <author>Velonizer</author>
  <workout>
    <Warmup Duration="100" PowerLow="0.4" PowerHigh="0.8" HeartRateLow="120" HeartRateHigh="140"/>
    <SteadyState Duration="60" Power="0.7" HeartRate="150"/>
    <Ramp Duration="100" PowerLow="0.5" PowerHigh="1.0"/>
    <IntervalsT Repeat="2" OnDuration="30" OffDuration="30" OnPower="1.2" OffPower="0.5"/>
    <Cooldown Duration="40" PowerLow="0.6" PowerHigh="0.3"/>
  </workout>
</workout_file>`;

describe('tpWorkoutParser', () => {
  it('parses ZWO steps including warmup/ramp ranges', () => {
    const plan = parseWorkoutText(ZWO, 'ramp.zwo');
    assert.equal(plan.name, 'Ramp teszt');
    assert.equal(plan.steps[0].name, 'warmup');
    assert.equal(plan.steps[0].powerPctStart, 0.4);
    assert.equal(plan.steps[0].powerPctEnd, 0.8);
    assert.equal(plan.steps[0].targetHrStart, 120);
    assert.equal(plan.steps[0].targetHrEnd, 140);
    assert.equal(plan.steps[1].powerPct, 0.7);
    assert.equal(plan.steps[1].targetHr, 150);
    assert.equal(plan.mode, 'both');
    const intervals = plan.steps.filter((s) => s.name.startsWith('interval-'));
    assert.equal(intervals.length, 4);
    assert.ok(plan.totalDurationSec > 200);
  });

  it('interpolates ramp instead of using only the midpoint', () => {
    const plan = parseWorkoutText(ZWO, 'ramp.zwo');
    const rampIndex = plan.steps.findIndex((s) => s.name === 'ramp');
    const rampStart = plan.steps.slice(0, rampIndex).reduce((a, s) => a + s.durationSec, 0);

    const atStart = getPlanStepAt(plan, rampStart);
    assert.ok(atStart);
    assert.equal(atStart!.step.powerPct, 0.5);

    const atMid = getPlanStepAt(plan, rampStart + 50);
    assert.ok(atMid);
    assert.ok(Math.abs((atMid!.step.powerPct || 0) - 0.75) < 0.001);

    const atEnd = getPlanStepAt(plan, rampStart + 99);
    assert.ok(atEnd);
    assert.ok((atEnd!.step.powerPct || 0) > 0.98);

    assert.equal(resolveStepTargetWatt(atStart!.step, 200), 100);
    assert.equal(resolveStepTargetWatt(atMid!.step, 200), 150);
  });

  it('interpolates warmup heart-rate ramp', () => {
    const plan = parseWorkoutText(ZWO, 'ramp.zwo');
    const at0 = getPlanStepAt(plan, 0);
    const at50 = getPlanStepAt(plan, 50);
    assert.equal(at0?.step.targetHr, 120);
    assert.equal(at50?.step.targetHr, 130);
    assert.equal(resolveStepTargetHr(at50!.step, 190), 130);
  });

  it('parses JSON native HR targets and optional ramps', () => {
    const plan = parseWorkoutText(JSON.stringify({
      name: 'HR blokk',
      steps: [
        { name: 'easy', durationSec: 60, targetHr: 140 },
        { name: 'hr-ramp', durationSec: 40, hrLow: 140, hrHigh: 160 },
        { name: 'power-ramp', durationSec: 20, powerPctStart: 0.6, powerPctEnd: 0.9 },
      ],
    }), 'hr.json');
    assert.equal(plan.mode, 'both');
    assert.equal(plan.steps[0].targetHr, 140);
    const mid = getPlanStepAt(plan, 80);
    assert.equal(mid?.step.targetHr, 150);
    const p = interpolateStep(plan.steps[2], 10);
    assert.ok(Math.abs((p.powerPct || 0) - 0.75) < 0.001);
  });

  it('returns null after the last step', () => {
    const plan = parseWorkoutText(ZWO, 'ramp.zwo');
    assert.equal(getPlanStepAt(plan, plan.totalDurationSec + 1), null);
  });

  it('jumps to the next step start when a section is skipped', () => {
    const plan = parseWorkoutText(ZWO, 'ramp.zwo');
    assert.equal(nextPlanStepStart(plan, 10), plan.steps[0].durationSec);
    const second = plan.steps[0].durationSec + 5;
    assert.equal(nextPlanStepStart(plan, second), plan.steps[0].durationSec + plan.steps[1].durationSec);
    assert.equal(nextPlanStepStart(plan, plan.totalDurationSec), plan.totalDurationSec);
  });
});
