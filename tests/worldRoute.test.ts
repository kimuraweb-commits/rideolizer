import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { inferRouteWorld, workoutWorldRoute, worldGradeFromPower, worldProfileRoute } from '../utils/worldRoute.ts';
import { STARTER_WORKOUTS } from '../utils/starterWorkouts.ts';
import { gradeAt, parseGpxRoute } from '../utils/parsers/gpxRouteParser.ts';

describe('world routes', () => {
  it('keeps the velodrome flat and the forest steeper than the coast', () => {
    const velodrome = worldProfileRoute('velodrome');
    const coast = worldProfileRoute('coast');
    const forest = worldProfileRoute('forest');
    assert.equal(gradeAt(velodrome, velodrome.distanceM / 2), 0);
    assert.equal(velodrome.distanceM, 8000);
    assert.ok(Math.abs(gradeAt(coast, 800)) < 3);
    assert.ok(forest.elevationGainM > coast.elevationGainM);
  });

  it('maps harder ERG steps to a steeper world grade, except velodrome', () => {
    assert.equal(worldGradeFromPower('velodrome', 1.2), 0);
    assert.ok(worldGradeFromPower('forest', 1.15) > worldGradeFromPower('forest', 0.55));
    const ftp = STARTER_WORKOUTS.find((item) => item.id === 'starter-ftp-ramp')!.plan;
    const route = workoutWorldRoute('tuscan', ftp);
    const easy = gradeAt(route, 7 * 60);
    const hard = gradeAt(route, 7 * (300 + 15 * 60));
    assert.ok(hard > easy);
  });

  it('puts the Mátra ride into the forest world', () => {
    const route = parseGpxRoute(`<?xml version="1.0"?><gpx><trk><name>Mátra kör</name><trkseg>
      <trkpt lat="47.0" lon="19.0"><ele>100</ele></trkpt>
      <trkpt lat="47.01" lon="19.0"><ele>180</ele></trkpt>
    </trkseg></trk></gpx>`, 'matra.gpx', 'builtin-matra-kozep');
    assert.equal(inferRouteWorld(route), 'forest');
  });

  it('puts a Strade ride into the Tuscan world', () => {
    const route = parseGpxRoute(`<?xml version="1.0"?><gpx><trk><name>Strade Medio</name><trkseg>
      <trkpt lat="43.3" lon="11.3"><ele>200</ele></trkpt>
      <trkpt lat="43.31" lon="11.3"><ele>260</ele></trkpt>
    </trkseg></trk></gpx>`, 'strade.gpx', 'builtin-strade-medio');
    assert.equal(inferRouteWorld(route), 'tuscan');
  });

  it('puts a Flanders classics ride into the classics world', () => {
    const route = parseGpxRoute(`<?xml version="1.0"?><gpx><trk><name>Ronde van Vlaanderen kék kör</name><trkseg>
      <trkpt lat="50.84" lon="3.60"><ele>20</ele></trkpt>
      <trkpt lat="50.85" lon="3.61"><ele>80</ele></trkpt>
    </trkseg></trk></gpx>`, 'rvv-blue.gpx', 'builtin-rvv-blue');
    assert.equal(inferRouteWorld(route), 'classics');
    assert.ok(worldProfileRoute('classics').elevationGainM > worldProfileRoute('coast').elevationGainM);
  });
});
