import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROAD_BLEND_PX,
  mixHex,
  periodicSurfaceMix,
  sampledSurfaceMix,
  smoothstep,
} from '../utils/roadSurfaceBlend.ts';
import { cyclocrossSurfaceAt, CYCLOCROSS_SEGMENT } from '../components/groupTraining/themedCourses.ts';
import { roadTypeAt } from '../components/groupTraining/tuscanCourse.ts';

describe('road surface blend', () => {
  it('keeps cyclocross surfaces on the world, not on the camera', () => {
    assert.equal(cyclocrossSurfaceAt(10), 'mud');
    assert.equal(cyclocrossSurfaceAt(CYCLOCROSS_SEGMENT + 10), 'sand');
    assert.notEqual(cyclocrossSurfaceAt(100), cyclocrossSurfaceAt(100 + CYCLOCROSS_SEGMENT));
  });

  it('blends continuously across a segment boundary', () => {
    const typeAt = (seg: number) => (seg % 2 === 0 ? 'mud' : 'sand');
    const before = periodicSurfaceMix(640 - ROAD_BLEND_PX, 640, ROAD_BLEND_PX, typeAt);
    const mid = periodicSurfaceMix(640, 640, ROAD_BLEND_PX, typeAt);
    const after = periodicSurfaceMix(640 + ROAD_BLEND_PX, 640, ROAD_BLEND_PX, typeAt);
    assert.equal(before.from, 'mud');
    assert.equal(before.to, 'mud');
    assert.ok(mid.t > 0.45 && mid.t < 0.55);
    assert.equal(after.from, 'sand');
    assert.equal(after.to, 'sand');
    assert.ok(smoothstep(0.5) > 0.49 && smoothstep(0.5) < 0.51);
    assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  });

  it('blends a sampled paved to gravel edge instead of a hard cut', () => {
    const typeAt = (x: number) => (x < 400 ? 'asphalt' : 'gravel');
    const left = sampledSurfaceMix(400 - ROAD_BLEND_PX, ROAD_BLEND_PX, typeAt);
    const mid = sampledSurfaceMix(400, ROAD_BLEND_PX, typeAt);
    const right = sampledSurfaceMix(400 + ROAD_BLEND_PX, ROAD_BLEND_PX, typeAt);
    assert.equal(left.from, 'asphalt');
    assert.ok(mid.t > 0.2 && mid.t < 0.8);
    assert.equal(right.from, 'gravel');
    assert.equal(roadTypeAt(0), 'asphalt');
  });
});
