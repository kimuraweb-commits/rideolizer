import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { lapDistanceM, parseIndoorBikeData } from '../utils/ftmsControl.ts';
import { buildGroupTcxXml } from '../utils/groupTcx.ts';
import { STARTER_WORKOUTS } from '../utils/starterWorkouts.ts';
import { gpxFromRoute } from '../utils/routeGpx.ts';
import { parseGpxRoute } from '../utils/parsers/gpxRouteParser.ts';

describe('ftms indoor bike data', () => {
  it('reads cadence and power when the speed field is present', () => {
    const buffer = new ArrayBuffer(8);
    const view = new DataView(buffer);
    view.setUint16(0, 0x44, true); // cadence + power, speed present because more-data bit is 0
    view.setUint16(2, 2500, true); // 25.00 km/h
    view.setUint16(4, 180, true); // 90 rpm
    view.setInt16(6, 210, true);
    const parsed = parseIndoorBikeData(view);
    assert.equal(parsed.speedKmh, 25);
    assert.equal(parsed.cadence, 90);
    assert.equal(parsed.power, 210);
  });
});

describe('group TCX distance', () => {
  it('writes the lap and trackpoint distance', () => {
    const xml = buildGroupTcxXml({
      startedAt: '2026-12-25T10:00:00.000Z',
      durationSec: 2,
      track: [
        { time: 1, power: 180, heartRate: 140, cadence: 88, distanceM: 12 },
        { time: 2, power: 190, heartRate: 142, cadence: 90, distanceM: 24 },
      ],
    });
    assert.match(xml, /<DistanceMeters>24<\/DistanceMeters>/);
    assert.equal(lapDistanceM([{ distanceM: 12 }, { distanceM: 24 }]), 24);
  });
});

describe('starter workouts', () => {
  it('includes an FTP ramp and keeps every plan timed', () => {
    const ftp = STARTER_WORKOUTS.find((item) => item.id === 'starter-ftp-ramp');
    assert.ok(ftp);
    assert.ok(ftp!.plan.steps.length > 10);
    for (const item of STARTER_WORKOUTS) {
      assert.equal(item.plan.totalDurationSec, item.plan.steps.reduce((sum, step) => sum + step.durationSec, 0));
    }
  });
});

describe('route gpx roundtrip', () => {
  it('rebuilds a stored route', () => {
    const route = parseGpxRoute(`<?xml version="1.0"?><gpx><trk><name>Kor</name><trkseg>
      <trkpt lat="47.0" lon="19.0"><ele>100</ele></trkpt>
      <trkpt lat="47.001" lon="19.0"><ele>110</ele></trkpt>
    </trkseg></trk></gpx>`, 'kor.gpx', 'kor');
    const again = parseGpxRoute(gpxFromRoute(route), 'kor.gpx', 'kor');
    assert.equal(again.name, 'Kor');
    assert.ok(again.distanceM > 50);
  });
});
