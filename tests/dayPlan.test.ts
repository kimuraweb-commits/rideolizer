import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  dayPlanEndMs,
  dayPlanIsOpen,
  dayPlanIsPast,
  dayPlanStartIso,
  isDayPlan,
  localDayInputValue,
} from '../utils/dayPlan.ts';

describe('dayPlan', () => {
  it('treats only the day start mode as a day token', () => {
    assert.equal(isDayPlan('day'), true);
    assert.equal(isDayPlan('scheduled'), false);
  });

  it('opens for the whole local day and expires afterwards', () => {
    const start = dayPlanStartIso('2026-12-27');
    const startMs = new Date(start).getTime();
    assert.equal(localDayInputValue(new Date(startMs)).length, 10);
    assert.equal(dayPlanIsOpen(start, startMs + 3 * 60 * 60 * 1000), true);
    assert.equal(dayPlanIsOpen(start, startMs - 1000), false);
    assert.equal(dayPlanIsPast(start, dayPlanEndMs(start)), true);
    assert.equal(dayPlanIsPast(start, dayPlanEndMs(start) - 1), false);
  });
});
