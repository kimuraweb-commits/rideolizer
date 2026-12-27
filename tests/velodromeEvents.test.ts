import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  criteriumStandings,
  formatRaceTime,
  recordCritCrossings,
  recordSprintLaps,
  recordTtSplits,
  sprintCueAt,
  sprintWindows,
  ttSplitMarks,
  velodromeEventFromRouteId,
} from '../utils/velodromeEvents.ts';
import { velodromeEventRoute, worldProfileRoute, worldRouteFromId } from '../utils/worldRoute.ts';

describe('velodrome events', () => {
  it('keeps the 8 km loop and builds the timed events', () => {
    assert.equal(worldProfileRoute('velodrome').distanceM, 8000);
    assert.equal(velodromeEventRoute('tt1').distanceM, 1000);
    assert.equal(velodromeEventRoute('tt4').distanceM, 4000);
    assert.equal(velodromeEventRoute('sprint40').distanceM, 40000);
    assert.equal(velodromeEventRoute('crit20').distanceM, 20000);
    assert.equal(worldRouteFromId('world-velodrome-tt4')?.name, '4 km állórajt');
    assert.equal(velodromeEventFromRouteId('world-velodrome')?.id, 'loop8');
  });

  it('records 250 m time-trial splits', () => {
    assert.deepEqual(ttSplitMarks(1000), [250, 500, 750, 1000]);
    const splits = recordTtSplits(240, 510, 20, 40, [], 1000);
    assert.deepEqual(splits.map((split) => split.distanceM), [250, 500]);
    assert.ok(splits[0].timeSec > 20 && splits[0].timeSec < 21);
    assert.equal(formatRaceTime(65.24), '1:05.2');
  });

  it('marks a 250 m sprint after every second kilometre', () => {
    const windows = sprintWindows(40000);
    assert.equal(windows.length, 19);
    assert.deepEqual(windows[0], { index: 1, startM: 2000, endM: 2250 });
    assert.equal(sprintCueAt(1800).active, false);
    assert.equal(sprintCueAt(1800).remainingM, 200);
    assert.equal(sprintCueAt(2100).active, true);
    assert.equal(sprintCueAt(2100).sprintIndex, 1);
    const started = recordSprintLaps(1990, 2010, 100, 102, [], 40000);
    assert.equal(started[0]?.index, 1);
    assert.equal(started[0]?.timeSec, null);
    const finished = recordSprintLaps(2240, 2260, 118, 120, started, 40000);
    assert.ok((finished[0]?.timeSec || 0) > 17 && (finished[0]?.timeSec || 0) < 19);
  });

  it('awards criterium points to the first three finishers', () => {
    const first = recordCritCrossings([], [
      { id: 'a', prevM: 1990, nextM: 2010 },
      { id: 'b', prevM: 1980, nextM: 2005 },
      { id: 'c', prevM: 1970, nextM: 2001 },
      { id: 'd', prevM: 1960, nextM: 1995 },
    ]);
    assert.deepEqual(first[0]?.ranking, ['a', 'b', 'c']);
    const table = criteriumStandings(
      [
        { id: 'a', name: 'Ági', distanceM: 2010 },
        { id: 'b', name: 'Bence', distanceM: 2005 },
        { id: 'c', name: 'Cili', distanceM: 2001 },
        { id: 'd', name: 'Dani', distanceM: 1995 },
      ],
      first
    );
    assert.deepEqual(table.map((row) => [row.name, row.points]), [
      ['Ági', 5],
      ['Bence', 3],
      ['Cili', 1],
      ['Dani', 0],
    ]);
  });
});
