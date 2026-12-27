import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultTestRideWorkoutId,
  normalizeTestRideWorkoutId,
  parseTestRideDesign,
  readTestRideFromLocation,
  readTestRideWorkoutFromLocation,
  testRideRouteId,
  testRideUrl,
  testRideWorkouts,
  isTestRideEventId,
} from '../utils/testRide.ts';

describe('test ride urls', () => {
  it('maps Hungarian and English course names', () => {
    assert.equal(parseTestRideDesign('velodrom'), 'velodrome');
    assert.equal(parseTestRideDesign('Velodrome'), 'velodrome');
    assert.equal(parseTestRideDesign('toszkan'), 'tuscan');
    assert.equal(parseTestRideDesign('erdő'), 'forest');
    assert.equal(parseTestRideDesign('tengerpart'), 'coast');
    assert.equal(parseTestRideDesign('klasszikusok'), 'classics');
    assert.equal(parseTestRideDesign('ismeretlen'), null);
  });

  it('reads query and path test ride urls', () => {
    assert.equal(readTestRideFromLocation({ search: '?teszt=velodrom', pathname: '/' }), 'velodrome');
    assert.equal(readTestRideFromLocation({ search: '', pathname: '/teszt/tengerpart' }), 'coast');
    assert.equal(testRideUrl('forest'), '/?teszt=erdo');
    assert.equal(testRideRouteId('tuscan'), 'builtin-strade-medio');
    assert.equal(testRideRouteId('velodrome'), null);
    assert.equal(testRideRouteId('classics'), 'builtin-rvv-blue');
    assert.equal(testRideUrl('classics'), '/?teszt=klasszikusok');
  });

  it('lists and encodes workout types for each world', () => {
    assert.equal(defaultTestRideWorkoutId('tuscan'), 'freeride');
    assert.equal(defaultTestRideWorkoutId('velodrome'), 'loop8');
    assert.equal(defaultTestRideWorkoutId('cyclocross'), 'cx-loop');
    assert.ok(testRideWorkouts('velodrome').some((item) => item.id === 'sprint40'));
    assert.ok(testRideWorkouts('cyclocross').some((item) => item.id === 'cx-5x8-2040'));
    assert.ok(testRideWorkouts('tuscan').some((item) => item.id === 'starter-vo2'));
    assert.equal(testRideUrl('velodrome', 'sprint40'), '/?teszt=velodrom&edzes=sprint40');
    assert.equal(testRideUrl('cyclocross', 'cx-5x8-2040'), '/?teszt=cyclocross&edzes=cx-5x8-2040');
    assert.equal(testRideUrl('tuscan', 'starter-vo2'), '/?teszt=toszkan&edzes=starter-vo2');
    assert.equal(testRideUrl('tuscan', 'freeride'), '/?teszt=toszkan');
    assert.equal(normalizeTestRideWorkoutId('velodrome', 'crit20'), 'crit20');
    assert.equal(normalizeTestRideWorkoutId('velodrome', 'ismeretlen'), 'loop8');
    assert.equal(
      readTestRideWorkoutFromLocation({ search: '?teszt=velodrom&edzes=tt4', pathname: '/' }),
      'tt4',
    );
    assert.equal(
      readTestRideWorkoutFromLocation({ search: '?teszt=tengerpart', pathname: '/' }),
      'freeride',
    );
  });

  it('recognizes saved test-ride event ids', () => {
    assert.equal(isTestRideEventId('teszt_abc'), true);
    assert.equal(isTestRideEventId('cmy36p8dm0001oblgxmfxhqxc'), false);
    assert.equal(isTestRideEventId(null), false);
  });
});
