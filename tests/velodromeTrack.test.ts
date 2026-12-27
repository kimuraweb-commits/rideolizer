import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  VELODROME_LAP_M,
  VELODROME_MARK_M,
  VELODROME_SESSION_M,
  velodromeLap,
  velodromeLapDistance,
  velodromeMarksNear,
} from '../components/groupTraining/velodromeTrack.ts';
import { worldProfileRoute } from '../utils/worldRoute.ts';

describe('velodrome track', () => {
  it('uses 250 m laps and 50 m markers', () => {
    assert.equal(VELODROME_LAP_M, 250);
    assert.equal(VELODROME_MARK_M, 50);
    assert.equal(VELODROME_SESSION_M % VELODROME_LAP_M, 0);
    assert.equal(worldProfileRoute('velodrome').distanceM, VELODROME_SESSION_M);
  });

  it('counts laps from ridden distance', () => {
    assert.equal(velodromeLap(0), 1);
    assert.equal(velodromeLap(249.9), 1);
    assert.equal(velodromeLap(250), 2);
    assert.equal(velodromeLapDistance(310), 60);
  });

  it('places a finish every lap and meter boards every 50 m', () => {
    const marks = velodromeMarksNear(0, 0, 250);
    assert.deepEqual(marks.map((mark) => mark.label), ['CÉL', '50', '100', '150', '200', 'CÉL']);
    assert.equal(marks[0]?.kind, 'finish');
    assert.equal(marks[1]?.kind, 'meter');
  });
});
