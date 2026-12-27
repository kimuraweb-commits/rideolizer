/**
 * Toszkánhoz hasonló cel-shaded pályák: parallax dombok, tus kontúr, árnyékolt fák és utak.
 */

import { drawRaceSpectator, type CourseFrame } from './tuscanCourse';
import { coastPalm, drawCoastForeground, drawCoastShoreLife, drawCoastShoreRocks, drawCoastWaterLife } from './coastScenery';
import { drawCxBack, drawCxForeground, drawCxRoadside } from './cxScenery';
import { drawForestForeground, drawForestHills, drawForestRoadside } from './forestScenery';
import { courseAssetSet, drawCourseAsset, drawCourseAssetSpan, pickCourseAsset } from './courseAssets';
import { beginCoursePropLayer, coursePreviewForces, flushCoursePropLayer, layoutCanvasCap, layoutCappedScale, layoutHangFoot, layoutPick, layoutPickVariant, layoutPropFits, layoutScale, layoutSkip, markCourseProp, queueCourseProp, setCoursePaintLayer } from './courseLayout';
import {
  ROAD_BLEND_PX,
  mixHex,
  mixWeight,
  periodicSurfaceMix,
  type SurfaceMix,
} from '../../utils/roadSurfaceBlend';
import {
  velodromeLap,
  velodromeMarksNear,
} from './velodromeTrack';

export type ThemedDesign = 'forest' | 'coast' | 'velodrome' | 'cyclocross' | 'classics';

export type Palette = {
  ink: string;
  inkSoft: string;
  skyTop: string;
  skyMid: string;
  skyLow: string;
  sun: string;
  cloud: string;
  cloudShade: string;
  far: string;
  farFields: string[];
  mid: string;
  midFields: string[];
  near: string;
  nearFields: string[];
  trunk: string;
  leaf: string;
  leafShade: string;
  wall: string;
  wallShade: string;
  roof: string;
  roofShade: string;
  verge: string;
  vergeDark: string;
  road: string;
  roadDark: string;
  dash: string;
};

export const PALETTES: Record<ThemedDesign, Palette> = {
  forest: {
    ink: '#2a1d14',
    inkSoft: 'rgba(42,29,20,0.45)',
    skyTop: '#8aa392',
    skyMid: '#c5c9a4',
    skyLow: '#e4d7a6',
    sun: '#f3e2ae',
    cloud: '#efe3c2',
    cloudShade: '#d9caa0',
    far: '#7f9478',
    farFields: ['#8ea084', '#73886e', '#97a888', '#6e8068'],
    mid: '#5f7a4e',
    midFields: ['#6d8a58', '#547046', '#7a9460', '#4c6840', '#88a066'],
    near: '#4d6840',
    nearFields: ['#5a7848', '#456038', '#6a8852', '#3f5834'],
    trunk: '#5a4030',
    leaf: '#3d5a32',
    leafShade: '#2c4326',
    wall: '#d8c59a',
    wallShade: '#bfa473',
    roof: '#6d5340',
    roofShade: '#534033',
    verge: '#5d6d3c',
    vergeDark: '#4a5830',
    road: '#8a6844',
    roadDark: '#6e5234',
    dash: '#d4b15a',
  },
  coast: {
    ink: '#2a1d14',
    inkSoft: 'rgba(42,29,20,0.45)',
    skyTop: '#8eaeae',
    skyMid: '#d5d2b0',
    skyLow: '#efe0b4',
    sun: '#f3e2ae',
    cloud: '#efe3c2',
    cloudShade: '#d9caa0',
    far: '#7f9aa0',
    farFields: ['#6f939c', '#88a8a4', '#5e848c', '#9bb0a4'],
    mid: '#c2b48a',
    midFields: ['#d0c29a', '#b7a67c', '#cbb888', '#a89870'],
    near: '#d4c49a',
    nearFields: ['#e0d0a8', '#c8b888', '#d8c8a0', '#bfae84'],
    trunk: '#5a4030',
    leaf: '#6f7b53',
    leafShade: '#566140',
    wall: '#efe4c4',
    wallShade: '#d8c59a',
    roof: '#b3573a',
    roofShade: '#8d4330',
    verge: '#cbb888',
    vergeDark: '#b7a67c',
    road: '#6a635a',
    roadDark: '#575148',
    dash: '#dfb648',
  },
  velodrome: {
    ink: '#2a1d14',
    inkSoft: 'rgba(42,29,20,0.45)',
    skyTop: '#9aa89c',
    skyMid: '#cfc8ae',
    skyLow: '#e6d7b4',
    sun: '#f3e2ae',
    cloud: '#efe3c2',
    cloudShade: '#d9caa0',
    far: '#b7a888',
    farFields: ['#c4b494', '#a89878', '#d0c2a0', '#9c8c70'],
    mid: '#8f9142',
    midFields: ['#a8a24e', '#7f8440', '#c2b060', '#6f7438'],
    near: '#8a8a45',
    nearFields: ['#9b9b50', '#76763a', '#a8a858'],
    trunk: '#5a4030',
    leaf: '#52603a',
    leafShade: '#3d4a2b',
    wall: '#e6d4aa',
    wallShade: '#bfa473',
    roof: '#8d4330',
    roofShade: '#6e3426',
    verge: '#d9c29a',
    vergeDark: '#c4aa7c',
    road: '#e2cc9f',
    roadDark: '#c9ae7c',
    dash: '#1c1c1c',
  },
  cyclocross: {
    ink: '#2a1d14',
    inkSoft: 'rgba(42,29,20,0.45)',
    skyTop: '#8e9a90',
    skyMid: '#c8c4a8',
    skyLow: '#e2d4ae',
    sun: '#f3e2ae',
    cloud: '#efe3c2',
    cloudShade: '#d9caa0',
    far: '#8d9478',
    farFields: ['#9aa084', '#7e866e', '#a8aa8c', '#737a64'],
    mid: '#7d8448',
    midFields: ['#8d9452', '#6c743c', '#9a9a58', '#5e6636'],
    near: '#6e7840',
    nearFields: ['#7d8848', '#5c6634', '#8a7a42', '#6a5834'],
    trunk: '#5a4030',
    leaf: '#4d5c34',
    leafShade: '#384428',
    wall: '#e6d4aa',
    wallShade: '#bfa473',
    roof: '#b3573a',
    roofShade: '#8d4330',
    verge: '#6a6238',
    vergeDark: '#544e2c',
    road: '#7a5a3c',
    roadDark: '#5e442c',
    dash: '#d4b15a',
  },
  classics: {
    ink: '#2a1d14',
    inkSoft: 'rgba(42,29,20,0.45)',
    skyTop: '#8d97a0',
    skyMid: '#c5c2b0',
    skyLow: '#e4d7b4',
    sun: '#f3e2ae',
    cloud: '#efe6cf',
    cloudShade: '#d5c8a8',
    far: '#8d9474',
    farFields: ['#9aa07c', '#7d8668', '#a8aa84', '#717a60'],
    mid: '#7a8448',
    midFields: ['#8c9452', '#6c763c', '#9a9654', '#5e6836'],
    near: '#6e7840',
    nearFields: ['#7d8648', '#5c6634', '#8a7a42', '#6a5834'],
    trunk: '#5a4030',
    leaf: '#4a5a32',
    leafShade: '#354226',
    wall: '#c46a4a',
    wallShade: '#9a4e36',
    roof: '#6d5340',
    roofShade: '#534033',
    verge: '#6a6238',
    vergeDark: '#544e2c',
    road: '#9a8e7a',
    roadDark: '#7b7161',
    dash: '#e6d7b4',
  },
};

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function forTiles(scroll: number, f: number, tile: number, w: number, margin: number, cb: (i: number, sx: number) => void) {
  const off = scroll * f;
  const first = Math.floor((off - margin) / tile);
  const last = Math.floor((off + w + margin) / tile);
  for (let i = first; i <= last; i++) cb(i, i * tile - off);
}

function inkStroke(ctx: CanvasRenderingContext2D, width: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function ridge(worldX: number, base: number, amp: number, seed: number, steep: boolean): number {
  const freq = steep ? 1.8 : 1;
  const roll = 0.55 + 0.45 * Math.sin(worldX * 0.0009 * freq + seed);
  const n = 0.55 * Math.sin(worldX * 0.0031 * freq + seed)
    + 0.3 * Math.sin(worldX * 0.0077 * freq + seed * 2.3)
    + 0.15 * Math.sin(worldX * 0.019 * freq + seed * 4.1);
  return base - amp * roll * (0.6 + n);
}

type HillLayer = {
  f: number;
  base: number;
  amp: number;
  seed: number;
  fill: string;
  fields: string[];
  tile: number;
  band: number;
  steep: boolean;
};

function drawHillLayer(fr: CourseFrame, L: HillLayer, bottom: number, P: Palette, decorate: (sx: number, gy: number, i: number, at: (x: number) => number) => void) {
  const { ctx, w, scroll } = fr;
  const off = scroll * L.f;
  const at = (sx: number) => ridge(sx + off, L.base, L.amp, L.seed, L.steep);

  ctx.beginPath();
  ctx.moveTo(-10, bottom);
  for (let sx = -10; sx <= w + 10; sx += 6) ctx.lineTo(sx, at(sx));
  ctx.lineTo(w + 10, bottom);
  ctx.closePath();
  ctx.fillStyle = L.fill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  const first = Math.floor((off - L.tile) / L.tile);
  const last = Math.floor((off + w + L.tile) / L.tile);
  for (let i = first; i <= last; i++) {
    let depth = 4 + hash(i * 5.9 + L.seed) * L.band * 0.8;
    for (let k = 0; k < 4; k++) {
      const pick = hash(i * 7.3 + k * 1.9 + L.seed);
      const top = depth;
      const bot = top + L.band * (0.55 + hash(i * 2.9 + k * 4.3 + L.seed));
      depth = bot;
      if (pick < 0.18) continue;
      const x0 = i * L.tile - off;
      const x1 = (i + 1) * L.tile - off;
      ctx.beginPath();
      for (let sx = x0; sx <= x1; sx += 8) ctx.lineTo(sx, at(sx) + top);
      ctx.lineTo(x1, at(x1) + bot);
      for (let sx = x1; sx >= x0; sx -= 8) ctx.lineTo(sx, at(sx) + bot);
      ctx.closePath();
      ctx.fillStyle = L.fields[Math.floor(pick * L.fields.length) % L.fields.length];
      ctx.fill();
      ctx.strokeStyle = P.inkSoft;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.beginPath();
  for (let sx = -10; sx <= w + 10; sx += 6) {
    if (sx === -10) ctx.moveTo(sx, at(sx));
    else ctx.lineTo(sx, at(sx));
  }
  inkStroke(ctx, 2, P.ink);

  forTiles(scroll, L.f, L.tile, w, L.tile, (i, sx) => decorate(sx, at(sx), i, at));
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette) {
  const parts: Array<[number, number, number, number]> = [
    [x, y, 26 * s, 12 * s],
    [x + 22 * s, y + 2 * s, 20 * s, 10 * s],
    [x - 22 * s, y + 3 * s, 18 * s, 8 * s],
    [x + 6 * s, y - 8 * s, 16 * s, 11 * s],
  ];
  ctx.beginPath();
  for (const [cx, cy, rx, ry] of parts) {
    ctx.moveTo(cx + rx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
  inkStroke(ctx, 3.2, P.ink);
  ctx.beginPath();
  for (const [cx, cy, rx, ry] of parts) {
    ctx.moveTo(cx + rx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.fillStyle = P.cloud;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + 2 * s, y + 7 * s, 40 * s, 4 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cloudShade;
  ctx.fill();
}

function drawSky(fr: CourseFrame, horizon: number, k: number, P: Palette) {
  const { ctx, w, h, scroll } = fr;
  const g = ctx.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, P.skyTop);
  g.addColorStop(0.55, P.skyMid);
  g.addColorStop(1, P.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.beginPath();
  ctx.arc(w * 0.8, horizon * 0.3, 46 * k, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(243,226,174,0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w * 0.8, horizon * 0.3, 30 * k, 0, Math.PI * 2);
  ctx.fillStyle = P.sun;
  ctx.fill();
  inkStroke(ctx, 2, P.ink);

  forTiles(scroll, 0.04, 460 * k, w, 120 * k, (i, x) => {
    if (hash(i * 5.1) < 0.25) return;
    cloud(ctx, x + hash(i * 9.3) * 200 * k, horizon * (0.14 + hash(i * 2.7) * 0.28), (0.8 + hash(i * 4.4) * 0.5) * k, P);
  });
}

export function pine(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, line = 1.6) {
  if (drawCourseAsset(ctx, 'forest-regi-fenyo', x, y, s, 52)) return;
  ctx.fillStyle = P.trunk;
  ctx.fillRect(x - 1.6 * s, y - 8 * s, 3.2 * s, 8 * s);
  for (let i = 0; i < 3; i++) {
    const top = y - (52 - i * 13) * s;
    const half = (12 + i * 6) * s;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + half, top + 20 * s);
    ctx.lineTo(x - half, top + 20 * s);
    ctx.closePath();
    ctx.fillStyle = i === 1 ? P.leafShade : P.leaf;
    ctx.fill();
    inkStroke(ctx, line, P.ink);
  }
}

export function roundTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette) {
  if (drawCourseAsset(ctx, 'forest-regi-lombos-fa', x, y, s, 46)) return;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 2 * s, y - 16 * s, x + 1 * s, y - 28 * s);
  inkStroke(ctx, 3.2 * s, P.trunk);
  const crown: Array<[number, number, number, number]> = [
    [x, y - 34 * s, 16 * s, 12 * s],
    [x - 10 * s, y - 28 * s, 10 * s, 8 * s],
    [x + 11 * s, y - 29 * s, 10 * s, 8 * s],
  ];
  ctx.beginPath();
  for (const [cx, cy, rx, ry] of crown) {
    ctx.moveTo(cx + rx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
  inkStroke(ctx, 3, P.ink);
  ctx.fillStyle = P.leaf;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + 2 * s, y - 28 * s, 12 * s, 4 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.leafShade;
  ctx.fill();
}

function road(fr: CourseFrame, P: Palette, texture: 'asphalt' | 'dirt' | 'sand' | 'mud' | 'boards') {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const yAt = (x: number, t: number) => roadYAt(x) + (t - 0.5) * roadH;

  ctx.beginPath();
  ctx.moveTo(-2, top(-2));
  ctx.lineTo(w + 2, top(w + 2));
  ctx.lineTo(w + 2, bot(w + 2));
  ctx.lineTo(-2, bot(-2));
  ctx.closePath();
  ctx.fillStyle = P.road;
  ctx.fill();
  ctx.save();
  ctx.clip();

  if (texture === 'asphalt' || texture === 'boards') {
    ctx.fillStyle = P.roadDark;
    for (let i = Math.floor(scroll / 38); i <= Math.floor((scroll + w) / 38); i++) {
      const x = i * 38 - scroll;
      for (let n = 0; n < 4; n++) {
        const t = hash(i * 4.1 + n * 7.7);
        ctx.fillRect(x + hash(i + n * 3.3) * 34, yAt(x, t), texture === 'boards' ? 28 : 2.5, texture === 'boards' ? 1.4 : 1.6);
      }
    }
    ctx.strokeStyle = P.dash;
    ctx.lineWidth = texture === 'boards' ? 2.4 : 3.5;
    ctx.setLineDash(texture === 'boards' ? [] : [26, 20]);
    ctx.lineDashOffset = scroll;
    ctx.beginPath();
    if (texture === 'boards') {
      ctx.moveTo(0, yAt(0, 0.22));
      ctx.lineTo(w, yAt(w, 0.22));
      ctx.moveTo(0, yAt(0, 0.5));
      ctx.lineTo(w, yAt(w, 0.5));
      ctx.moveTo(0, yAt(0, 0.78));
      ctx.lineTo(w, yAt(w, 0.78));
    } else {
      ctx.moveTo(0, yAt(0, 0.5));
      ctx.lineTo(w, yAt(w, 0.5));
    }
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.fillStyle = P.roadDark;
    const step = 22;
    for (let i = Math.floor(scroll / step); i <= Math.floor((scroll + w) / step); i++) {
      for (let n = 0; n < 3; n++) {
        const x = i * step - scroll + hash(i * 3.7 + n) * step;
        const t = 0.08 + hash(i * 1.3 + n * 5.1) * 0.84;
        const r = texture === 'sand' ? 1.4 : 2.2;
        ctx.beginPath();
        ctx.ellipse(x, yAt(x, t), r * 1.5, r, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (texture === 'mud') {
      for (let i = Math.floor(scroll / 70); i <= Math.floor((scroll + w) / 70); i++) {
        const x = i * 70 - scroll + 18;
        ctx.beginPath();
        ctx.ellipse(x, yAt(x, 0.35 + hash(i) * 0.3), 16, 5, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(70, 90, 100, 0.28)';
        ctx.fill();
      }
    }
  }
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(0, top(0));
  ctx.lineTo(w, top(w));
  inkStroke(ctx, 3, P.ink);
  ctx.beginPath();
  ctx.moveTo(0, bot(0));
  ctx.lineTo(w, bot(w));
  inkStroke(ctx, 3, P.ink);
}

function verge(fr: CourseFrame, P: Palette) {
  const { ctx, w, h, scroll, roadYAt, roadH } = fr;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  ctx.beginPath();
  ctx.moveTo(-5, bot(-5) + 1.5);
  ctx.lineTo(w + 5, bot(w + 5) + 1.5);
  ctx.lineTo(w + 5, h + 5);
  ctx.lineTo(-5, h + 5);
  ctx.closePath();
  ctx.fillStyle = P.verge;
  ctx.fill();

  const stripe = 90;
  ctx.fillStyle = P.vergeDark;
  forTiles(scroll, 1.2, stripe * 2, w, stripe * 2, (_i, sx) => {
    ctx.beginPath();
    ctx.moveTo(sx, bot(sx) + 10);
    ctx.lineTo(sx + stripe, bot(sx + stripe) + 10);
    ctx.lineTo(sx + stripe - 60, h + 5);
    ctx.lineTo(sx - 60, h + 5);
    ctx.closePath();
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  ctx.beginPath();
  ctx.moveTo(-5, bot(-5) + 1.5);
  ctx.lineTo(w + 5, bot(w + 5) + 1.5);
  inkStroke(ctx, 3, P.ink);
}

function seagull(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, flap: number, P: Palette) {
  const wing = 10 * s;
  const lift = flap * 7 * s;
  ctx.beginPath();
  ctx.moveTo(x - wing, y + lift * 0.2);
  ctx.quadraticCurveTo(x - wing * 0.35, y - lift, x, y);
  ctx.quadraticCurveTo(x + wing * 0.35, y - lift, x + wing, y + lift * 0.2);
  inkStroke(ctx, 1.8 * s, P.ink);
  ctx.beginPath();
  ctx.moveTo(x - 2 * s, y);
  ctx.lineTo(x + 5 * s, y + 1.5 * s);
  inkStroke(ctx, 1.4 * s, P.ink);
}

function drawCoastSea(fr: CourseFrame, seaTop: number, shore: number, P: Palette) {
  const { ctx, w, scroll } = fr;
  const g = ctx.createLinearGradient(0, seaTop, 0, shore);
  g.addColorStop(0, '#7f9aa0');
  g.addColorStop(0.55, '#6a9096');
  g.addColorStop(1, '#5a8088');
  ctx.fillStyle = g;
  ctx.fillRect(0, seaTop, w, shore - seaTop);

  const rows = 5;
  for (let row = 0; row < rows; row++) {
    const y = seaTop + 14 + row * ((shore - seaTop - 22) / rows);
    const amp = 3.2 + row * 0.7;
    const phase = scroll * (0.08 + row * 0.015) + row * 1.7;
    ctx.beginPath();
    ctx.moveTo(-8, y);
    for (let sx = -8; sx <= w + 8; sx += 8) {
      ctx.lineTo(sx, y + Math.sin(sx * 0.035 + phase) * amp);
    }
    ctx.strokeStyle = row % 2 === 0 ? 'rgba(239,228,196,0.85)' : 'rgba(42,29,20,0.28)';
    ctx.lineWidth = row === rows - 1 ? 2.2 : 1.5;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(-8, shore);
  for (let sx = -8; sx <= w + 8; sx += 8) {
    ctx.lineTo(sx, shore + Math.sin(sx * 0.03 + scroll * 0.06) * 2.4);
  }
  inkStroke(ctx, 1.8, P.ink);
}

function sandBand(
  fr: CourseFrame,
  f: number,
  top: number,
  bottom: number,
  fill: string,
  shade: string,
  P: Palette,
  amp: number
) {
  const { ctx, w, scroll } = fr;
  const off = scroll * f;
  const edge = (sx: number) => top + Math.sin((sx + off) * 0.012) * amp + Math.sin((sx + off) * 0.031 + 1.4) * amp * 0.45;
  ctx.beginPath();
  ctx.moveTo(-8, bottom);
  for (let sx = -8; sx <= w + 8; sx += 8) ctx.lineTo(sx, edge(sx));
  ctx.lineTo(w + 8, bottom);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = shade;
  forTiles(scroll, f, 70, w, 40, (i, sx) => {
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(sx + 20, top + 18 + hash(i) * 16, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
  ctx.restore();

  ctx.beginPath();
  for (let sx = -8; sx <= w + 8; sx += 8) {
    if (sx === -8) ctx.moveTo(sx, edge(sx));
    else ctx.lineTo(sx, edge(sx));
  }
  inkStroke(ctx, 1.6, P.inkSoft);
}

function drawCoastBarrier(fr: CourseFrame, k: number, P: Palette) {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const wallH = 22 * k;

  ctx.beginPath();
  ctx.moveTo(-4, top(-4) - wallH);
  ctx.lineTo(w + 4, top(w + 4) - wallH);
  ctx.lineTo(w + 4, top(w + 4) + 2);
  ctx.lineTo(-4, top(-4) + 2);
  ctx.closePath();
  ctx.fillStyle = '#c9bba0';
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#b7a888';
  ctx.fillRect(0, top(0) - wallH * 0.28, w, wallH * 0.32);
  ctx.strokeStyle = 'rgba(42,29,20,0.35)';
  ctx.lineWidth = 1.2;
  forTiles(scroll, 1, 54 * k, w, 20, (_i, sx) => {
    ctx.beginPath();
    ctx.moveTo(sx, top(sx) - wallH + 2);
    ctx.lineTo(sx, top(sx) + 1);
    ctx.stroke();
  });
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-4, top(-4) - wallH);
  ctx.lineTo(w + 4, top(w + 4) - wallH);
  ctx.lineTo(w + 4, top(w + 4) - wallH + 5 * k);
  ctx.lineTo(-4, top(-4) - wallH + 5 * k);
  ctx.closePath();
  ctx.fillStyle = '#d8cbb0';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-4, top(-4) - wallH);
  ctx.lineTo(w + 4, top(w + 4) - wallH);
  inkStroke(ctx, 2.2, P.ink);
  ctx.beginPath();
  ctx.moveTo(-4, top(-4) + 1);
  ctx.lineTo(w + 4, top(w + 4) + 1);
  inkStroke(ctx, 2, P.ink);
}

function drawCoastScene(fr: CourseFrame, horizon: number, k: number, P: Palette) {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const roadTop = Math.min(roadYAt(0), roadYAt(w)) - roadH * 0.5;
  const seaTop = horizon * 0.34;
  const shore = horizon * 0.58;
  drawCoastSea(fr, seaTop, shore, P);

  drawCoastWaterLife(fr, seaTop, shore, k, P);

  sandBand(fr, 0.12, shore - 2, roadTop - 28 * k, '#d8c49a', '#cbb888', P, 3.5 * k);
  setCoursePaintLayer('farPalms');
  forTiles(scroll, 0.16, 340 * k, w, 80, (i, sx) => {
    if (layoutSkip('palm', hash(i * 2.4), 0.58)) return;
    coastPalm(ctx, sx + 30 * k, shore + 36 * k, (0.62 + hash(i) * 0.08) * k, P, i);
  });

  sandBand(fr, 0.34, shore + 28 * k, roadTop - 8 * k, '#e0d0a8', '#d0bc90', P, 5 * k);
  drawCoastShoreRocks(fr, shore, k);
  drawCoastShoreLife(fr, shore, k, P);

  const cycle = 1500;
  const phase = ((scroll % cycle) + cycle) % cycle;
  if (phase < 820) {
    const t = phase / 820;
    const x = w + 30 - t * (w + 80);
    const y = horizon * (0.18 + Math.sin(t * Math.PI) * 0.08);
    const flap = Math.sin(scroll * 0.18) > 0 ? 1 : -0.35;
    seagull(ctx, x, y, 1.7 * k, flap, P);
  }
}

function ovalLift(x: number, w: number, amp: number): number {
  const t = w <= 0 ? 0 : (x / w) * 2 - 1;
  return amp * t * t;
}

function drawWoodBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  scroll: number,
  k: number,
  outerAt: (x: number) => number,
  innerAt: (x: number) => number,
  stripeScale: number
) {
  ctx.beginPath();
  ctx.moveTo(-6, outerAt(-6));
  for (let x = -6; x <= w + 6; x += 8) ctx.lineTo(x, outerAt(x));
  for (let x = w + 6; x >= -6; x -= 8) ctx.lineTo(x, innerAt(x));
  ctx.closePath();
  const wood = ctx.createLinearGradient(0, outerAt(w * 0.5), 0, innerAt(w * 0.5));
  wood.addColorStop(0, '#d7bc8c');
  wood.addColorStop(0.45, '#ead7b0');
  wood.addColorStop(1, '#f0e0bc');
  ctx.fillStyle = wood;
  ctx.fill();

  ctx.save();
  ctx.clip();
  const seam = 16 * k;
  for (let i = Math.floor(scroll / seam) - 1; i <= Math.floor((scroll + w) / seam) + 1; i++) {
    const x = i * seam - (scroll % seam);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(138, 102, 58, 0.42)' : 'rgba(168, 132, 82, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, outerAt(x) - 2);
    ctx.lineTo(x + 7 * k, innerAt(x) + 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(150, 112, 64, 0.18)';
  ctx.lineWidth = 1;
  for (let n = 1; n < 7; n++) {
    const t = n / 7;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 10) {
      const y = outerAt(x) + (innerAt(x) - outerAt(x)) * t;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const stripe = (t: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let x = -4; x <= w + 4; x += 8) {
      const y = outerAt(x) + (innerAt(x) - outerAt(x)) * t;
      if (x <= -4) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  stripe(0.08, '#2f74c8', 11 * k * stripeScale);
  stripe(0.16, '#161616', 2.6 * k * stripeScale);
  stripe(0.26, '#c6282d', 3.4 * k * stripeScale);
  stripe(0.4, '#161616', 2.1 * k * stripeScale);
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-6, outerAt(-6));
  for (let x = -6; x <= w + 6; x += 8) ctx.lineTo(x, outerAt(x));
  inkStroke(ctx, 2.4, '#2a1d14');
  ctx.beginPath();
  ctx.moveTo(-6, innerAt(-6));
  for (let x = -6; x <= w + 6; x += 8) ctx.lineTo(x, innerAt(x));
  inkStroke(ctx, 2.4, '#2a1d14');
}

function drawVelodromeHall(fr: CourseFrame, k: number, P: Palette) {
  const { ctx, w, h, scroll } = fr;
  const distanceM = fr.distanceM ?? 0;
  const ceiling = h * 0.30;
  const standBot = h * 0.48;
  const bank = 16 * k;
  const farCurve = 10 * k;
  const nearCurve = 14 * k;

  const hall = ctx.createLinearGradient(0, 0, 0, ceiling);
  hall.addColorStop(0, '#f4f1ea');
  hall.addColorStop(1, '#e4ddd0');
  ctx.fillStyle = hall;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    const y = 10 * k + i * (ceiling / 10);
    ctx.strokeStyle = 'rgba(170, 162, 148, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(w * 0.5, y + 16 * k, w, y);
    ctx.stroke();
  }
  forTiles(scroll, 0.06, 180 * k, w, 40, (_i, sx) => {
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.ellipse(sx + 40 * k, ceiling * 0.42, 10 * k, 4 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#efe4cc';
  ctx.fillRect(0, ceiling, w, standBot - ceiling);
  ctx.fillStyle = '#d8cbb0';
  ctx.fillRect(0, standBot - 5 * k, w, 5 * k);
  ctx.beginPath();
  ctx.moveTo(0, standBot);
  ctx.lineTo(w, standBot);
  inkStroke(ctx, 2.2, P.ink);
  ctx.beginPath();
  ctx.moveTo(0, standBot - 5 * k);
  ctx.lineTo(w, standBot - 5 * k);
  inkStroke(ctx, 1.6, P.ink);

  const farOuter = (x: number) => standBot + 6 * k + ovalLift(x, w, farCurve) - bank * 0.35;
  const farInner = (x: number) => standBot + h * 0.145 + ovalLift(x, w, farCurve * 0.7);
  drawWoodBand(ctx, w, scroll * 0.72, k, farOuter, farInner, 0.72);

  const nearOuterEdge = (x: number) => h * 0.545 + ovalLift(x, w, nearCurve) - bank;
  ctx.beginPath();
  ctx.moveTo(-6, farInner(-6));
  for (let x = -6; x <= w + 6; x += 8) ctx.lineTo(x, farInner(x));
  for (let x = w + 6; x >= -6; x -= 8) ctx.lineTo(x, nearOuterEdge(x));
  ctx.closePath();
  ctx.fillStyle = '#c4533c';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  forTiles(scroll, 0.2, 90 * k, w, 40, (_i, sx) => {
    ctx.fillRect(sx, farInner(sx) + 8 * k, 36 * k, 3 * k);
  });

  const nearOuter = (x: number) => nearOuterEdge(x);
  const nearInner = (x: number) => h + 4 - ovalLift(x, w, nearCurve * 0.35);
  drawWoodBand(ctx, w, scroll, k, nearOuter, nearInner, 1);

  const pxPerM = Math.max(4.2, w / 150);
  const lookM = (w * 0.58) / pxPerM;
  for (const mark of velodromeMarksNear(distanceM, lookM, lookM)) {
    const x = w * 0.5 + (mark.distanceM - distanceM) * pxPerM;
    if (x < -50 || x > w + 50) continue;
    const meterTop = nearOuter(x) + (nearInner(x) - nearOuter(x)) * 0.62;
    const finishTop = nearOuter(x) + (nearInner(x) - nearOuter(x)) * 0.08;
    const top = mark.kind === 'finish' ? finishTop : meterTop;
    const bot = nearInner(x) - 10 * k;
    if (mark.kind === 'finish') {
      const stripeW = 7 * k;
      const gap = 5 * k;
      ctx.fillStyle = '#161616';
      ctx.fillRect(x - gap / 2 - stripeW, top, stripeW, bot - top);
      ctx.fillRect(x + gap / 2, top, stripeW, bot - top);
      ctx.strokeStyle = '#161616';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x - gap / 2 - stripeW, top, stripeW, bot - top);
      ctx.strokeRect(x + gap / 2, top, stripeW, bot - top);
      ctx.fillStyle = '#161616';
      ctx.font = `800 ${Math.round(13 * k)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('CÉL', x, top - 6 * k);
    } else {
      ctx.strokeStyle = '#161616';
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bot);
      ctx.stroke();
      ctx.fillStyle = '#fffdf6';
      ctx.fillRect(x - 16 * k, top + 4 * k, 32 * k, 18 * k);
      ctx.strokeStyle = '#161616';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 16 * k, top + 4 * k, 32 * k, 18 * k);
      ctx.fillStyle = '#161616';
      ctx.font = `800 ${Math.round(12 * k)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(mark.label, x, top + 17 * k);
    }
  }
  ctx.textAlign = 'left';

  const lap = velodromeLap(distanceM);
  ctx.fillStyle = '#fff8e8';
  ctx.fillRect(w * 0.78 - 58, h * 0.492, 116, 28);
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(w * 0.78 - 58, h * 0.492, 116, 28);
  ctx.fillStyle = P.ink;
  ctx.font = `800 ${Math.round(14 * k)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`KÖR ${lap}`, w * 0.78, h * 0.492 + 19);
  ctx.textAlign = 'left';
  drawVelodromeSpectators(fr, k, ceiling, standBot);
}

function drawVelodromeSpectators(fr: CourseFrame, k: number, ceiling: number, standBot: number) {
  const { ctx, w, h, scroll } = fr;
  const standH = standBot - ceiling;
  const trackBot = h * 0.92;
  for (let row = 0; row < 3; row++) {
    const foot = ceiling + standH * (0.42 + row * 0.28);
    const scale = (0.92 + row * 0.12) * k;
    const crowdGap = courseAssetSet() === 'v2' ? 92 * k : 22 * k;
    setCoursePaintLayer(`stand${row}`);
    forTiles(scroll, 0.1 + row * 0.03, crowdGap, w, 16, (i, sx) => {
      if (layoutSkip('spectator', hash(i * 1.7 + row * 4.2), 0.12)) return;
      const picked = layoutPickVariant('spectator', 6, i + row);
      if (!picked) return;
      const rowScale = layoutScale(picked, scale);
      const hangFoot = layoutHangFoot(foot, standBot, trackBot, rowScale / Math.max(0.01, scale));
      const spectatorNo = Number(picked.slice(9)) || 1;
      if (drawCourseAsset(ctx, `toscan-szurkolo-${spectatorNo}`, sx + 18 * k, hangFoot, rowScale, 40)) return;
      drawRaceSpectator(ctx, sx + 8 * k, hangFoot, rowScale, i * 5 + row * 11);
    });
  }
}

export const CYCLOCROSS_SEGMENT = 640;
const CYCLOCROSS_SURFACES: Array<'mud' | 'sand' | 'dirt'> = ['mud', 'sand', 'dirt', 'mud', 'sand'];

export function cyclocrossSurfaceAt(worldX: number): 'mud' | 'sand' | 'dirt' {
  const seg = Math.floor(worldX / CYCLOCROSS_SEGMENT);
  return CYCLOCROSS_SURFACES[((seg % CYCLOCROSS_SURFACES.length) + CYCLOCROSS_SURFACES.length) % CYCLOCROSS_SURFACES.length];
}

function cyclocrossMixAt(worldX: number): SurfaceMix<'mud' | 'sand' | 'dirt'> {
  return periodicSurfaceMix(worldX, CYCLOCROSS_SEGMENT, ROAD_BLEND_PX, (seg) => {
    return CYCLOCROSS_SURFACES[((seg % CYCLOCROSS_SURFACES.length) + CYCLOCROSS_SURFACES.length) % CYCLOCROSS_SURFACES.length];
  });
}

function cyclocrossRoadColors(surface: 'mud' | 'sand' | 'dirt', P: Palette): { road: string; roadDark: string } {
  if (surface === 'sand') return { road: '#e2d4aa', roadDark: '#c9b68a' };
  if (surface === 'mud') return { road: '#6b4a32', roadDark: '#543824' };
  return { road: P.road, roadDark: P.roadDark };
}

function drawCyclocrossRoad(fr: CourseFrame, P: Palette) {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const yAt = (x: number, t: number) => roadYAt(x) + (t - 0.5) * roadH;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-2, top(-2));
  ctx.lineTo(w + 2, top(w + 2));
  ctx.lineTo(w + 2, bot(w + 2));
  ctx.lineTo(-2, bot(-2));
  ctx.closePath();
  ctx.clip();

  const step = 8;
  for (let x = -2; x < w + 2; x += step) {
    const mix = cyclocrossMixAt(scroll + x + step * 0.5);
    const from = cyclocrossRoadColors(mix.from, P);
    const to = cyclocrossRoadColors(mix.to, P);
    const x1 = Math.min(w + 2, x + step);
    ctx.beginPath();
    ctx.moveTo(x, top(x));
    ctx.lineTo(x1, top(x1));
    ctx.lineTo(x1, bot(x1));
    ctx.lineTo(x, bot(x));
    ctx.closePath();
    ctx.fillStyle = mixHex(from.road, to.road, mix.t);
    ctx.fill();
  }

  const speckle = 22;
  for (let i = Math.floor(scroll / speckle) - 1; i <= Math.floor((scroll + w) / speckle) + 1; i++) {
    const mix = cyclocrossMixAt(i * speckle + speckle * 0.5);
    const from = cyclocrossRoadColors(mix.from, P);
    const to = cyclocrossRoadColors(mix.to, P);
    ctx.fillStyle = mixHex(from.roadDark, to.roadDark, mix.t);
    for (let n = 0; n < 3; n++) {
      const x = i * speckle - scroll + hash(i * 3.7 + n) * speckle;
      const t = 0.08 + hash(i * 1.3 + n * 5.1) * 0.84;
      const sand = mixWeight(mix, 'sand');
      const r = 1.4 + (1 - sand) * 0.8;
      ctx.beginPath();
      ctx.ellipse(x, yAt(x, t), r * 1.5, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let i = Math.floor(scroll / 70) - 1; i <= Math.floor((scroll + w) / 70) + 1; i++) {
    const mud = mixWeight(cyclocrossMixAt(i * 70 + 35), 'mud');
    if (mud < 0.04) continue;
    const x = i * 70 - scroll + 18;
    ctx.beginPath();
    ctx.ellipse(x, yAt(x, 0.35 + hash(i) * 0.3), 16, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(70, 90, 100, ${0.28 * mud})`;
    ctx.fill();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(0, top(0));
  ctx.lineTo(w, top(w));
  inkStroke(ctx, 3, P.ink);
  ctx.beginPath();
  ctx.moveTo(0, bot(0));
  ctx.lineTo(w, bot(w));
  inkStroke(ctx, 3, P.ink);
}

function classicsSurfaceAt(fr: CourseFrame, screenX: number): 'asphalt' | 'gravel' | 'cobble' {
  const sampled = fr.surfaceAtX?.(screenX);
  if (sampled === 'gravel' || sampled === 'cobble' || sampled === 'asphalt') return sampled;
  return 'cobble';
}

function drawClassicsRoad(fr: CourseFrame, P: Palette) {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const yAt = (x: number, t: number) => roadYAt(x) + (t - 0.5) * roadH;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-2, top(-2));
  ctx.lineTo(w + 2, top(w + 2));
  ctx.lineTo(w + 2, bot(w + 2));
  ctx.lineTo(-2, bot(-2));
  ctx.closePath();
  ctx.clip();

  const step = 10;
  for (let x = -2; x < w + 2; x += step) {
    const kind = classicsSurfaceAt(fr, x + step * 0.5);
    const x1 = Math.min(w + 2, x + step);
    ctx.beginPath();
    ctx.moveTo(x, top(x));
    ctx.lineTo(x1, top(x1));
    ctx.lineTo(x1, bot(x1));
    ctx.lineTo(x, bot(x));
    ctx.closePath();
    ctx.fillStyle = kind === 'asphalt' ? '#6a635a' : kind === 'gravel' ? '#c9b68a' : P.road;
    ctx.fill();
  }

  const cobbleStep = 16;
  for (let i = Math.floor(scroll / cobbleStep) - 1; i <= Math.floor((scroll + w) / cobbleStep) + 1; i++) {
    const x = i * cobbleStep - scroll;
    if (classicsSurfaceAt(fr, x + cobbleStep * 0.5) !== 'cobble') continue;
    ctx.strokeStyle = P.roadDark;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, top(x));
    ctx.lineTo(x, bot(x));
    ctx.stroke();
    for (let n = 0; n < 3; n++) {
      const t = 0.18 + n * 0.28;
      ctx.fillStyle = n % 2 === 0 ? P.roadDark : '#b7ab96';
      ctx.fillRect(x + 2, yAt(x, t) - 2.2, cobbleStep - 4, 4.2);
    }
  }

  for (let i = Math.floor(scroll / 22) - 1; i <= Math.floor((scroll + w) / 22) + 1; i++) {
    const x = i * 22 - scroll + 8;
    if (classicsSurfaceAt(fr, x) !== 'gravel') continue;
    ctx.fillStyle = '#a89268';
    ctx.beginPath();
    ctx.ellipse(x, yAt(x, 0.25 + hash(i) * 0.5), 2.4, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#e6d7b4';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 20]);
  ctx.lineDashOffset = scroll;
  ctx.beginPath();
  ctx.moveTo(0, yAt(0, 0.5));
  ctx.lineTo(w, yAt(w, 0.5));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(0, top(0));
  ctx.lineTo(w, top(w));
  inkStroke(ctx, 3, P.ink);
  ctx.beginPath();
  ctx.moveTo(0, bot(0));
  ctx.lineTo(w, bot(w));
  inkStroke(ctx, 3, P.ink);
}

function inkStrokeRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, line: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = line;
  ctx.lineJoin = 'round';
  ctx.strokeRect(x, y, w, h);
}

function classicsLion(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, ink: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = ink;

  ctx.beginPath();
  ctx.moveTo(1.8, 1.6);
  ctx.bezierCurveTo(4.8, 1.1, 6.4, -1.4, 5.6, -4.2);
  ctx.bezierCurveTo(5.1, -6.2, 6.6, -7.4, 5.4, -8.3);
  ctx.bezierCurveTo(7.4, -7.6, 7.2, -5.4, 6.2, -4.4);
  ctx.bezierCurveTo(7.3, -2.2, 5.4, 0.6, 2.6, 2.4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(5.5, -8.5, 1.15, 0.85, 0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-0.6, 2.8);
  ctx.lineTo(-1.5, 6.8);
  ctx.lineTo(-2.6, 6.8);
  ctx.lineTo(-2.4, 8.1);
  ctx.lineTo(0.4, 8.1);
  ctx.lineTo(0.8, 3.4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1.1, 3.1);
  ctx.lineTo(2.8, 6.2);
  ctx.lineTo(4.2, 6.1);
  ctx.lineTo(4.5, 7.4);
  ctx.lineTo(2.1, 7.5);
  ctx.lineTo(0.4, 3.8);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-1.5, 3.2);
  ctx.bezierCurveTo(-2.4, 0.2, -1.6, -2.6, 0.2, -3.4);
  ctx.bezierCurveTo(2.2, -3.2, 2.8, -0.4, 2.2, 2.6);
  ctx.bezierCurveTo(1.2, 4.2, -0.4, 4.4, -1.5, 3.2);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-0.8, -2.8);
  ctx.lineTo(-1.1, -5.1);
  ctx.lineTo(-2.6, -4.2);
  ctx.lineTo(-2.2, -6.6);
  ctx.lineTo(-3.6, -5.4);
  ctx.lineTo(-4.2, -7.2);
  ctx.lineTo(-4.8, -5.2);
  ctx.lineTo(-6.2, -5.6);
  ctx.lineTo(-5.2, -3.8);
  ctx.lineTo(-6.6, -3.2);
  ctx.lineTo(-4.8, -2.4);
  ctx.lineTo(-5.4, -1.2);
  ctx.lineTo(-3.2, -1.6);
  ctx.lineTo(-2.2, -0.4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-3.5, -4.3, 2.05, 1.7, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-5.1, -4.5);
  ctx.lineTo(-7.2, -4.05);
  ctx.lineTo(-7.05, -3.15);
  ctx.lineTo(-4.9, -3.25);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-1.8, -1.8);
  ctx.lineTo(-4.4, -2.6);
  ctx.lineTo(-5.3, -1.5);
  ctx.lineTo(-2.4, -0.5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1.6, 0.2);
  ctx.lineTo(-3.6, 1.5);
  ctx.lineTo(-3.9, 2.7);
  ctx.lineTo(-2.4, 2.5);
  ctx.lineTo(-0.6, 1.1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#c1272d';
  ctx.beginPath();
  ctx.moveTo(-7.05, -3.95);
  ctx.lineTo(-8.05, -3.45);
  ctx.lineTo(-6.95, -3.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-5.5, -1.85, 1.15, 0.5);
  ctx.fillRect(-4.15, 2.35, 1.15, 0.5);
  ctx.fillRect(-2.3, 7.75, 1.45, 0.5);
  ctx.fillRect(2.3, 7.05, 1.45, 0.5);
  ctx.restore();
}

export function classicsFlag(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, wave: number) {
  if (drawCourseAsset(ctx, pickCourseAsset(['classics-flamand-zaszlo', 'classics-flamand-zaszlo-2', 'classics-flamand-zaszlo-3', 'classics-flamand-zaszlo-4'], Math.round(wave * 3)), x + 8 * s, y, s, 52)) return;
  const pole = 52 * s;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - pole);
  inkStroke(ctx, 2.4 * s, P.ink);
  ctx.beginPath();
  ctx.arc(x, y - pole, 1.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = P.ink;
  ctx.fill();
  const flap = Math.sin(wave) * 4.2 * s;
  const top = y - pole + 3 * s;
  ctx.beginPath();
  ctx.moveTo(x + 1.4 * s, top);
  ctx.quadraticCurveTo(x + 16 * s, top - 4 * s + flap, x + 34 * s, top + 1 * s + flap);
  ctx.lineTo(x + 33 * s, top + 23 * s + flap * 0.7);
  ctx.quadraticCurveTo(x + 17 * s, top + 21 * s + flap * 0.2, x + 1.4 * s, top + 24 * s);
  ctx.closePath();
  ctx.fillStyle = '#f6c945';
  ctx.fill();
  inkStroke(ctx, 1.7 * s, P.ink);
  classicsLion(ctx, x + 17.5 * s, top + 11.2 * s + flap * 0.35, s * 1.05, P.ink);
}

function classicsStrokeLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  s: number,
  color: string,
  ink: string,
  width: number,
) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = ink;
  ctx.lineWidth = (width + 1.3) * s;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width * s;
  ctx.stroke();
}

function classicsHand(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, skin: string, ink: string) {
  ctx.beginPath();
  ctx.arc(x, y, 1.85 * s, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  inkStroke(ctx, 1.05 * s, ink);
}

export function classicsSpectator(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, seed: number) {
  void P;
  drawRaceSpectator(ctx, x, y, s, seed);
  return;
  const kid = hash(seed + 6.2) > 0.84;
  const sc = kid ? s * 0.76 : s;
  const shirts = ['#f6c945', '#e25b4c', '#3aa0a0', '#f4efe4', '#3d6ea8', '#2f6b45', '#e7a23a', '#d9789a', '#f3f0e6', '#7d8f4e'];
  const pantsList = ['#2f4a6e', '#3a322c', '#5c4638', '#6d7c8c', '#efe6cf', '#243044', '#8a3d3d'];
  const hairs = ['#3a2a22', '#1d1a18', '#c4a06a', '#8a4b2a', '#6d6258', '#d7c08a', '#4a3428'];
  const skins = ['#f0d2b0', '#e2b48a', '#c48a62', '#f6dcc4'];
  const shirt = shirts[Math.floor(hash(seed) * shirts.length) % shirts.length];
  const pants = pantsList[Math.floor(hash(seed + 4.1) * pantsList.length) % pantsList.length];
  const hair = hairs[Math.floor(hash(seed + 1.4) * hairs.length) % hairs.length];
  const skin = skins[Math.floor(hash(seed + 1.1) * skins.length) % skins.length];
  const skirt = !kid && hash(seed + 3.3) > 0.58;
  const longHair = skirt || hash(seed + 2.6) > 0.66;
  const cap = !longHair && hash(seed + 5.4) > 0.7;
  const pose = kid ? 1 : Math.floor(hash(seed + 2.2) * 5);

  ctx.fillStyle = 'rgba(42,29,20,0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 0.6 * sc, 7.2 * sc, 1.8 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2a2420';
  ctx.beginPath();
  ctx.ellipse(x - 2.7 * sc, y - 0.5 * sc, 2.7 * sc, 1.35 * sc, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 2.8 * sc, y - 0.5 * sc, 2.7 * sc, 1.35 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  if (skirt) {
    ctx.fillStyle = skin;
    ctx.fillRect(x - 3.2 * sc, y - 13 * sc, 2.3 * sc, 12 * sc);
    ctx.fillRect(x + 1 * sc, y - 13 * sc, 2.3 * sc, 12 * sc);
    ctx.fillStyle = pants;
    ctx.beginPath();
    ctx.moveTo(x - 6.8 * sc, y - 12 * sc);
    ctx.lineTo(x + 6.8 * sc, y - 12 * sc);
    ctx.lineTo(x + 4.8 * sc, y - 21 * sc);
    ctx.lineTo(x - 4.8 * sc, y - 21 * sc);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 1.25 * sc, P.ink);
  } else {
    ctx.fillStyle = pants;
    ctx.beginPath();
    ctx.moveTo(x - 4.4 * sc, y - 1.4 * sc);
    ctx.lineTo(x - 4.2 * sc, y - 15 * sc);
    ctx.lineTo(x - 0.7 * sc, y - 15 * sc);
    ctx.lineTo(x - 1.1 * sc, y - 1.4 * sc);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 1.15 * sc, P.ink);
    ctx.beginPath();
    ctx.moveTo(x + 1.1 * sc, y - 1.4 * sc);
    ctx.lineTo(x + 0.7 * sc, y - 15 * sc);
    ctx.lineTo(x + 4.2 * sc, y - 15 * sc);
    ctx.lineTo(x + 4.4 * sc, y - 1.4 * sc);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 1.15 * sc, P.ink);
  }

  const shoulderY = y - (skirt ? 31 : 29) * sc;
  const hipY = y - (skirt ? 20 : 15) * sc;
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.moveTo(x - 6.6 * sc, hipY);
  ctx.lineTo(x + 6.6 * sc, hipY);
  ctx.quadraticCurveTo(x + 7.2 * sc, shoulderY + 6 * sc, x + 5.2 * sc, shoulderY);
  ctx.lineTo(x - 5.2 * sc, shoulderY);
  ctx.quadraticCurveTo(x - 7.2 * sc, shoulderY + 6 * sc, x - 6.6 * sc, hipY);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.3 * sc, P.ink);
  ctx.beginPath();
  ctx.moveTo(x - 2.2 * sc, shoulderY);
  ctx.quadraticCurveTo(x, shoulderY + 2.4 * sc, x + 2.2 * sc, shoulderY);
  inkStroke(ctx, 1.1 * sc, P.ink);
  ctx.fillStyle = skin;
  ctx.fillRect(x - 1.4 * sc, shoulderY - 2.6 * sc, 2.8 * sc, 3.2 * sc);

  const armY = shoulderY + 1.6 * sc;
  const sleeve = (x1: number, y1: number, x2: number, y2: number) => {
    classicsStrokeLimb(ctx, x1, y1, x2, y2, sc, shirt, P.ink, 2.5);
  };
  const forearm = (x1: number, y1: number, x2: number, y2: number) => {
    classicsStrokeLimb(ctx, x1, y1, x2, y2, sc, skin, P.ink, 2.05);
  };

  if (pose === 0) {
    sleeve(x - 5.4 * sc, armY, x - 7.4 * sc, shoulderY + 6.5 * sc);
    sleeve(x + 5.4 * sc, armY, x + 7.4 * sc, shoulderY + 6.5 * sc);
    forearm(x - 7.4 * sc, shoulderY + 6.5 * sc, x - 2.4 * sc, shoulderY + 7.6 * sc);
    forearm(x + 7.4 * sc, shoulderY + 6.5 * sc, x + 2.4 * sc, shoulderY + 7.6 * sc);
    classicsHand(ctx, x - 2.2 * sc, shoulderY + 7.6 * sc, sc, skin, P.ink);
    classicsHand(ctx, x + 2.2 * sc, shoulderY + 7.6 * sc, sc, skin, P.ink);
  } else if (pose === 1) {
    sleeve(x - 5.2 * sc, armY, x - 7.4 * sc, shoulderY - 3 * sc);
    sleeve(x + 5.2 * sc, armY, x + 7.4 * sc, shoulderY - 3 * sc);
    forearm(x - 7.4 * sc, shoulderY - 3 * sc, x - 9.2 * sc, shoulderY - 11 * sc);
    forearm(x + 7.4 * sc, shoulderY - 3 * sc, x + 9.2 * sc, shoulderY - 11 * sc);
    classicsHand(ctx, x - 9.4 * sc, shoulderY - 12.2 * sc, sc, skin, P.ink);
    classicsHand(ctx, x + 9.4 * sc, shoulderY - 12.2 * sc, sc, skin, P.ink);
  } else if (pose === 2) {
    sleeve(x - 5.2 * sc, armY, x - 7.2 * sc, hipY - 1 * sc);
    forearm(x - 7.2 * sc, hipY - 1 * sc, x - 8.4 * sc, hipY + 3 * sc);
    classicsHand(ctx, x - 8.5 * sc, hipY + 3.4 * sc, sc, skin, P.ink);
    sleeve(x + 5.2 * sc, armY, x + 7.2 * sc, shoulderY - 2 * sc);
    forearm(x + 7.2 * sc, shoulderY - 2 * sc, x + 8.8 * sc, shoulderY - 10 * sc);
    classicsHand(ctx, x + 9 * sc, shoulderY - 11.2 * sc, sc, skin, P.ink);
  } else if (pose === 3) {
    sleeve(x - 5.2 * sc, armY, x - 6.6 * sc, shoulderY + 5 * sc);
    sleeve(x + 5.2 * sc, armY, x + 6.8 * sc, shoulderY - 3.5 * sc);
    forearm(x - 6.6 * sc, shoulderY + 5 * sc, x + 4.2 * sc, shoulderY - 8 * sc);
    forearm(x + 6.8 * sc, shoulderY - 3.5 * sc, x + 7.4 * sc, shoulderY - 9.2 * sc);
    ctx.fillStyle = '#2a3140';
    ctx.fillRect(x + 5.1 * sc, shoulderY - 15.2 * sc, 4.4 * sc, 6.8 * sc);
    inkStrokeRect(ctx, x + 5.1 * sc, shoulderY - 15.2 * sc, 4.4 * sc, 6.8 * sc, P.ink, 1.05 * sc);
    ctx.fillStyle = '#9fd0ea';
    ctx.fillRect(x + 5.8 * sc, shoulderY - 14.2 * sc, 3 * sc, 4.4 * sc);
    classicsHand(ctx, x + 4.4 * sc, shoulderY - 8.2 * sc, sc, skin, P.ink);
    classicsHand(ctx, x + 7.6 * sc, shoulderY - 9.4 * sc, sc, skin, P.ink);
  } else {
    sleeve(x - 5.2 * sc, armY, x - 7.2 * sc, hipY - 1 * sc);
    forearm(x - 7.2 * sc, hipY - 1 * sc, x - 8.2 * sc, hipY + 3 * sc);
    classicsHand(ctx, x - 8.3 * sc, hipY + 3.3 * sc, sc, skin, P.ink);
    sleeve(x + 5.2 * sc, armY, x + 7 * sc, shoulderY - 3 * sc);
    forearm(x + 7 * sc, shoulderY - 3 * sc, x + 7.6 * sc, shoulderY - 9 * sc);
    ctx.fillStyle = '#f0c14a';
    ctx.beginPath();
    ctx.moveTo(x + 5.4 * sc, shoulderY - 15.2 * sc);
    ctx.lineTo(x + 10.2 * sc, shoulderY - 15.2 * sc);
    ctx.lineTo(x + 9.6 * sc, shoulderY - 9.2 * sc);
    ctx.lineTo(x + 6 * sc, shoulderY - 9.2 * sc);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 1.1 * sc, P.ink);
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(x + 5.8 * sc, shoulderY - 16.2 * sc, 4 * sc, 1.6 * sc);
    ctx.beginPath();
    ctx.arc(x + 10.6 * sc, shoulderY - 12.2 * sc, 1.7 * sc, -1.1, 1.1);
    inkStroke(ctx, 1.15 * sc, P.ink);
  }

  const headY = shoulderY - 7.1 * sc;
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(x, headY - 0.4 * sc, 5.1 * sc, 5.5 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  if (longHair) {
    ctx.beginPath();
    ctx.ellipse(x - 4.1 * sc, headY + 2.4 * sc, 2.1 * sc, 4.6 * sc, 0.2, 0, Math.PI * 2);
    ctx.ellipse(x + 4.1 * sc, headY + 2.4 * sc, 2.1 * sc, 4.6 * sc, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, headY + 0.5 * sc, 4.25 * sc, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  inkStroke(ctx, 1.2 * sc, P.ink);
  if (!cap) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(x, headY - 1.7 * sc, 4.3 * sc, 2.5 * sc, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = hash(seed + 8) > 0.5 ? '#f6c945' : '#3d6ea8';
    ctx.beginPath();
    ctx.ellipse(x, headY - 2.2 * sc, 4.8 * sc, 2.5 * sc, 0, Math.PI, 0);
    ctx.fill();
    inkStroke(ctx, 1.05 * sc, P.ink);
    ctx.fillRect(x + 0.6 * sc, headY - 2.3 * sc, 4.6 * sc, 1.4 * sc);
  }
  if (sc >= 1.05) {
    ctx.fillStyle = P.ink;
    ctx.beginPath();
    ctx.arc(x - 1.45 * sc, headY + 0.3 * sc, 0.62 * sc, 0, Math.PI * 2);
    ctx.arc(x + 1.5 * sc, headY + 0.3 * sc, 0.62 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, headY + 1.7 * sc, 1.5 * sc, 0.15, Math.PI - 0.15);
    inkStroke(ctx, 0.9 * sc, P.ink);
  }
}

export function classicsBarrier(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, width: number) {
  if (drawCourseAssetSpan(ctx, 'classics-korlat', x, y, width, 16 * s)) return;
  const h = 12 * s;
  ctx.fillStyle = '#d9dde2';
  ctx.fillRect(x, y - h, width, 2.2 * s);
  ctx.fillRect(x, y - 7 * s, width, 2 * s);
  ctx.fillStyle = '#8d949c';
  for (let px = x + 3 * s; px < x + width - 2 * s; px += 7 * s) {
    ctx.fillRect(px, y - h, 1.5 * s, h);
  }
  ctx.fillStyle = '#6f767e';
  ctx.fillRect(x, y - h - 1 * s, 2.4 * s, h + 1 * s);
  ctx.fillRect(x + width - 2.4 * s, y - h - 1 * s, 2.4 * s, h + 1 * s);
  inkStrokeRect(ctx, x, y - h, width, h, P.ink, 1.15 * s);
}

export function classicsChurch(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, chapel: boolean) {
  if (drawCourseAsset(ctx, chapel ? 'classics-kapolna' : 'classics-templom', x, y, s, chapel ? 42 : 80)) return;
  ctx.fillStyle = 'rgba(42,29,20,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1.5 * s, (chapel ? 14 : 24) * s, 3.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (chapel) {
    ctx.fillStyle = '#f3ecdc';
    ctx.fillRect(x - 11 * s, y - 22 * s, 22 * s, 22 * s);
    inkStrokeRect(ctx, x - 11 * s, y - 22 * s, 22 * s, 22 * s, P.ink, 1.6 * s);
    ctx.fillStyle = '#6d5340';
    ctx.fillRect(x - 3.2 * s, y - 12 * s, 6.4 * s, 12 * s);
    ctx.beginPath();
    ctx.moveTo(x - 13 * s, y - 22 * s);
    ctx.lineTo(x, y - 34 * s);
    ctx.lineTo(x + 13 * s, y - 22 * s);
    ctx.closePath();
    ctx.fillStyle = P.roof;
    ctx.fill();
    inkStroke(ctx, 1.6 * s, P.ink);
    ctx.beginPath();
    ctx.moveTo(x, y - 40 * s);
    ctx.lineTo(x, y - 33 * s);
    ctx.moveTo(x - 2.6 * s, y - 37 * s);
    ctx.lineTo(x + 2.6 * s, y - 37 * s);
    inkStroke(ctx, 1.5 * s, P.ink);
    return;
  }
  ctx.fillStyle = '#c4654a';
  ctx.fillRect(x - 20 * s, y - 28 * s, 40 * s, 28 * s);
  inkStrokeRect(ctx, x - 20 * s, y - 28 * s, 40 * s, 28 * s, P.ink, 1.7 * s);
  ctx.fillStyle = '#5c4638';
  ctx.beginPath();
  ctx.moveTo(x - 5 * s, y);
  ctx.lineTo(x - 5 * s, y - 12 * s);
  ctx.arc(x, y - 12 * s, 5 * s, Math.PI, 0);
  ctx.lineTo(x + 5 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#efe4c8';
  ctx.fillRect(x - 14 * s, y - 20 * s, 5 * s, 7 * s);
  ctx.fillRect(x + 9 * s, y - 20 * s, 5 * s, 7 * s);
  ctx.beginPath();
  ctx.moveTo(x - 23 * s, y - 28 * s);
  ctx.lineTo(x, y - 42 * s);
  ctx.lineTo(x + 23 * s, y - 28 * s);
  ctx.closePath();
  ctx.fillStyle = '#6a5344';
  ctx.fill();
  inkStroke(ctx, 1.7 * s, P.ink);
  ctx.fillStyle = '#b85a42';
  ctx.fillRect(x - 7 * s, y - 62 * s, 14 * s, 22 * s);
  inkStrokeRect(ctx, x - 7 * s, y - 62 * s, 14 * s, 22 * s, P.ink, 1.5 * s);
  ctx.beginPath();
  ctx.arc(x, y - 52 * s, 2.4 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#efe4c8';
  ctx.fill();
  inkStroke(ctx, 1.1 * s, P.ink);
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y - 62 * s);
  ctx.lineTo(x, y - 80 * s);
  ctx.lineTo(x + 9 * s, y - 62 * s);
  ctx.closePath();
  ctx.fillStyle = '#4a5360';
  ctx.fill();
  inkStroke(ctx, 1.6 * s, P.ink);
  ctx.beginPath();
  ctx.moveTo(x, y - 88 * s);
  ctx.lineTo(x, y - 79 * s);
  ctx.moveTo(x - 3.2 * s, y - 84 * s);
  ctx.lineTo(x + 3.2 * s, y - 84 * s);
  inkStroke(ctx, 1.6 * s, P.ink);
}

export function classicsWindmill(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, angle: number) {
  if (drawCourseAsset(ctx, 'classics-szelmalom', x, y, s, 72)) return;
  ctx.fillStyle = 'rgba(42,29,20,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1.5 * s, 16 * s, 3.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a5536';
  ctx.beginPath();
  ctx.moveTo(x - 14 * s, y);
  ctx.lineTo(x - 9 * s, y - 36 * s);
  ctx.lineTo(x + 9 * s, y - 36 * s);
  ctx.lineTo(x + 14 * s, y);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.7 * s, P.ink);
  ctx.fillStyle = '#6d5340';
  ctx.fillRect(x - 4 * s, y - 14 * s, 8 * s, 14 * s);
  ctx.fillStyle = '#5a4030';
  ctx.beginPath();
  ctx.moveTo(x - 11 * s, y - 36 * s);
  ctx.quadraticCurveTo(x, y - 48 * s, x + 11 * s, y - 36 * s);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.5 * s, P.ink);
  ctx.save();
  ctx.translate(x, y - 38 * s);
  ctx.rotate(angle);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#f4efe4';
    ctx.fillRect(-3.2 * s, -34 * s, 6.4 * s, 30 * s);
    inkStrokeRect(ctx, -3.2 * s, -34 * s, 6.4 * s, 30 * s, P.ink, 1.3 * s);
    ctx.beginPath();
    ctx.moveTo(0, -32 * s);
    ctx.lineTo(0, -6 * s);
    ctx.moveTo(-3.2 * s, -24 * s);
    ctx.lineTo(3.2 * s, -24 * s);
    ctx.moveTo(-3.2 * s, -16 * s);
    ctx.lineTo(3.2 * s, -16 * s);
    inkStroke(ctx, 1.1 * s, P.ink);
  }
  ctx.beginPath();
  ctx.arc(0, 0, 3.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = P.ink;
  ctx.fill();
  ctx.restore();
}

export function classicsFence(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, span: number) {
  if (drawCourseAssetSpan(ctx, 'classics-kerites', x, y, span, 22 * s)) return;
  const postH = 18 * s;
  const postW = 3.4 * s;
  ctx.fillStyle = '#f4efe2';
  ctx.fillRect(x, y - 13 * s, span + postW, 2.6 * s);
  ctx.fillRect(x, y - 7 * s, span + postW, 2.6 * s);
  inkStrokeRect(ctx, x, y - 13 * s, span + postW, 2.6 * s, P.ink, 1.1 * s);
  inkStrokeRect(ctx, x, y - 7 * s, span + postW, 2.6 * s, P.ink, 1.1 * s);
  ctx.fillStyle = '#efe6cf';
  ctx.fillRect(x, y - postH, postW, postH);
  ctx.fillRect(x + span, y - postH, postW, postH);
  inkStrokeRect(ctx, x, y - postH, postW, postH, P.ink, 1.2 * s);
  inkStrokeRect(ctx, x + span, y - postH, postW, postH, P.ink, 1.2 * s);
}

const CLASSICS_BLOOMS = [
  { id: 'flower1', sprite: 'classics-napraforgo' },
  { id: 'flower3', sprite: 'classics-napraforgo-2' },
  { id: 'flower4', sprite: 'classics-napraforgo-3' },
];

export function classicsSunflower(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, bloomId = '', cap = Number.POSITIVE_INFINITY) {
  const bloom = bloomId || layoutPick(Math.abs(Math.sin(x * 0.17 + y * 0.31)) % 1, CLASSICS_BLOOMS.map((item) => ({ id: item.id, weight: 1 }))) || '';
  if (!bloom) return;
  s = Number.isFinite(cap) ? layoutCappedScale(bloom, s, cap) : layoutScale(bloom, s);
  const sprite = bloom === 'flower2' ? 'classics-napraforgo-2' : CLASSICS_BLOOMS.find((item) => item.id === bloom)?.sprite || 'classics-napraforgo';
  if (drawCourseAsset(ctx, sprite, x, y, s, 26)) return;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 0.6 * s, y - 18 * s);
  inkStroke(ctx, 1.8 * s, '#3f5834');
  ctx.fillStyle = '#4d7034';
  ctx.beginPath();
  ctx.ellipse(x - 5 * s, y - 9 * s, 5 * s, 2.2 * s, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + 4.5 * s, y - 12 * s, 4.2 * s, 1.8 * s, 0.5, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * 5.4 * s, y - 21 * s + Math.sin(a) * 5.4 * s, 3.1 * s, 1.8 * s, a, 0, Math.PI * 2);
    ctx.fillStyle = '#f6c945';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y - 21 * s, 3.3 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#6b4226';
  ctx.fill();
  inkStroke(ctx, 1.2 * s, P.ink);
}

function markSunflowerField(x: number, y: number, s: number, width: number) {
  markCourseProp(x, y - 18 * s, width, 18 * s);
}

export function classicsSunflowerField(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: Palette, width: number) {
  if (!layoutPropFits(x, y - 18 * s, width, 18 * s)) return;
  ctx.fillStyle = '#c9a43a';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 8 * s, y - 16 * s);
  ctx.lineTo(x + width - 6 * s, y - 14 * s);
  ctx.lineTo(x + width, y);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.3 * s, P.inkSoft);
  const step = 13 * s;
  const count = Math.max(3, Math.floor(width / step));
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < count; i++) {
      const px = x + 8 * s + i * step + (row % 2) * 5 * s;
      if (px > x + width - 6 * s) continue;
      classicsSunflower(ctx, px, y - row * 5 * s, s * (0.78 - row * 0.08), P);
    }
  }
  markSunflowerField(x, y, s, width);
}

function drawClassicsScenery(fr: CourseFrame, P: Palette, k: number, layer: 'back' | 'front' | 'backCrowd') {
  const { ctx, w, scroll, roadYAt, roadH, h } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;

  if (layer === 'back') {
    setCoursePaintLayer('fields');
    forTiles(scroll, 0.46, 360 * k, w, 80, (i, sx) => {
      if (layoutSkip('field', hash(i * 6.4), 0.38)) return;
      classicsSunflowerField(ctx, sx, top(sx) - 8 * k, layoutScale('field', 1.05 * k), P, 168 * k);
    });
    setCoursePaintLayer('backFence');
    forTiles(scroll, 0.96, 72 * k, w, 24, (i, sx) => {
      if (layoutSkip('fence', hash(i * 2.4), 0.18)) return;
      classicsFence(ctx, sx, top(sx) + 1, layoutScale('fence', 1.15 * k), P, 62 * k);
      if (!layoutSkip('flag', hash(i * 3.6), 0.72)) classicsFlag(ctx, sx + 18 * k, top(sx) - 1, layoutScale('flag', 1.05 * k), P, scroll * 0.05 + i);
    });
    return;
  }

  if (layer === 'backCrowd') {
    setCoursePaintLayer('backCrowd');
    forTiles(scroll, 0.94, 250 * k, w, 70, (i, sx) => {
      if (layoutSkip('crowd', hash(i * 5.1), 0.28)) return;
      const n = 3 + Math.floor(hash(i * 1.8) * 3);
      const base = top(sx) - 1;
      const roadBot = bot(sx);
      const picked = layoutPick(hash(i * 8.3), [
        { id: 'crowdKorlat', weight: 1 },
        { id: 'crowdCsengo', weight: 1 },
        { id: 'crowdUlo', weight: 1 },
        { id: 'crowdGyerek', weight: 1 },
        { id: 'spectator1', weight: 1 },
        { id: 'spectator2', weight: 1 },
      ]);
      if (!picked) return;
      const crowdS = layoutScale(picked, 1.22 * k);
      const hangBase = layoutHangFoot(base, top(sx), roadBot, crowdS / Math.max(0.01, 1.22 * k));
      const gap = 19 * k;
      const sprite = picked === 'crowdKorlat' ? 'classics-szurkolok-korlatnal'
        : picked === 'crowdCsengo' ? 'classics-szurkolok-csengovel'
        : picked === 'crowdUlo' ? 'classics-ulo-szurkolok'
        : picked === 'crowdGyerek' ? 'classics-ujjongo-gyerekek'
        : picked === 'spectator1' ? 'classics-szurkolo-1'
        : 'classics-szurkolo-2';
      if (drawCourseAsset(ctx, sprite, sx + 28 * k, hangBase, crowdS, 40, 'left')) {
        if (!layoutSkip('flag', hash(i * 7.7), 0.35)) classicsFlag(ctx, sx + 78 * k, hangBase, layoutScale('flag', 1.2 * k), P, scroll * 0.045 + i);
      } else {
        for (let p = 0; p < n; p++) classicsSpectator(ctx, sx + 12 * k + p * gap, hangBase, crowdS, P, i * 4 + p);
        classicsBarrier(ctx, sx + 6 * k, hangBase + 1, crowdS * 0.86, P, n * gap + 8 * k);
        if (!layoutSkip('flag', hash(i * 7.7), 0.35)) classicsFlag(ctx, sx + 12 * k + n * gap, hangBase, layoutScale('flag', 1.2 * k), P, scroll * 0.045 + i);
      }
    });
    setCoursePaintLayer('backFence');
    forTiles(scroll, 0.96, 72 * k, w, 24, (i, sx) => {
      if (layoutSkip('fence', hash(i * 2.4), 0.18)) return;
      classicsFence(ctx, sx, top(sx) + 1, layoutScale('fence', 1.15 * k), P, 62 * k);
      if (!layoutSkip('flag', hash(i * 3.6), 0.72)) classicsFlag(ctx, sx + 18 * k, top(sx) - 1, layoutScale('flag', 1.05 * k), P, scroll * 0.05 + i);
    });
    return;
  }

  const verge = Math.max(28, h - bot(w * 0.5));
  const crowdFit = Math.max(1.05 * k, (verge - 4) / 42);
  const nearS = Math.min(1.58 * 3 * k, Math.max(1.02 * 3 * k, ((verge - 10) / 60) * 3));
  const flagCap = layoutCanvasCap(Math.min(h - 4 * k, bot(w * 0.5) + verge - 4 * k), 52, 8 * k);
  setCoursePaintLayer('frontFence');
  forTiles(scroll, 1.22, 78 * k, w, 24, (i, sx) => {
    if (layoutSkip('fence', hash(i * 2.1), 0.16)) return;
    classicsFence(ctx, sx, Math.min(h - 4 * k, bot(sx) + 18 * k), layoutCappedScale('fence', 1.35 * k, layoutCanvasCap(Math.min(h - 4 * k, bot(sx) + 18 * k), 28, 8 * k)), P, 68 * k);
  });
  beginCoursePropLayer('frontCrowd');
  const flagS = layoutCappedScale('flag', Math.min(nearS, crowdFit) * 1.02, flagCap);
  forTiles(scroll, 1.32, 560 * k, w, 220, (i, sx) => {
    if (layoutSkip('crowd', hash(i * 5.5), 0.22)) return;
    const foot = Math.min(h - 4 * k, bot(sx) + verge - 4 * k);
    const crowdCap = Math.max(crowdFit, (foot - 8 * k) / 40);
    const n = 3 + Math.floor(hash(i * 1.7) * 3);
    queueCourseProp(40 * nearS, () => {
      setCoursePaintLayer('frontCrowd');
      const picked = layoutPick(hash(i * 8.7), [
        { id: 'crowdKorlat', weight: 1 },
        { id: 'crowdCsengo', weight: 1 },
        { id: 'spectator3', weight: 1 },
        { id: 'spectator4', weight: 1 },
        { id: 'crowdGyerek', weight: 1 },
      ]);
      if (!picked) return;
      const crowdS = layoutCappedScale(picked, nearS, crowdCap);
      const gap = 20 * crowdS;
      const sprite = picked === 'crowdKorlat' ? 'classics-szurkolok-korlatnal'
        : picked === 'crowdCsengo' ? 'classics-szurkolok-csengovel'
        : picked === 'spectator3' ? 'classics-szurkolo-3'
        : picked === 'spectator4' ? 'classics-szurkolo-4'
        : 'classics-ujjongo-gyerekek';
      if (drawCourseAsset(ctx, sprite, sx + 36 * crowdS, foot, crowdS, 40)) {
        if (!layoutSkip('flag', hash(i * 8.1), 0.32)) classicsFlag(ctx, sx + 72 * crowdS, foot, flagS, P, scroll * 0.055 + i);
      } else {
        for (let p = 0; p < n; p++) classicsSpectator(ctx, sx + p * gap, foot, crowdS, P, i * 3 + p);
        classicsBarrier(ctx, sx - 6 * crowdS, Math.min(h - 2 * k, foot + 1), crowdS * 0.92, P, n * gap + 4 * crowdS);
        if (!layoutSkip('flag', hash(i * 8.1), 0.32)) classicsFlag(ctx, sx + n * gap + 4 * k, foot, flagS, P, scroll * 0.055 + i);
      }
    });
  });
  setCoursePaintLayer('frontFlowers');
  forTiles(scroll, 1.45, 150 * k, w, 50, (i, sx) => {
    if (layoutSkip('flower', hash(i * 3.9), 0.42) && !coursePreviewForces('flower2')) return;
    const foot = Math.min(h + 2 * k, bot(sx) + Math.max(28 * k, verge * 0.88));
    queueCourseProp(26 * 1.25 * k, () => {
      setCoursePaintLayer('frontFlowers');
      classicsSunflower(ctx, sx + 16 * k, foot, 1.25 * k, P, '', layoutCanvasCap(foot, 26, 8 * k));
    });
    queueCourseProp(26 * 1.05 * k, () => {
      setCoursePaintLayer('frontFlowers');
      classicsSunflower(ctx, sx + 38 * k, foot + 2 * k, 1.05 * k, P, 'flower2', layoutCanvasCap(foot + 2 * k, 26, 8 * k));
    });
  });
  flushCoursePropLayer();
}

export function drawThemedBackground(fr: CourseFrame, design: ThemedDesign) {
  const P = PALETTES[design];
  const { ctx, w, h, roadYAt, roadH } = fr;
  const k = Math.max(0.75, Math.min(1.35, h / 760));
  const roadTopAt = (x: number) => roadYAt(x) - roadH * 0.5;
  const horizon = Math.min(roadTopAt(0), roadTopAt(w));
  const lowest = Math.max(roadTopAt(0), roadTopAt(w)) + 4;
  const steep = design === 'cyclocross' || design === 'classics';

  if (design === 'velodrome') {
    drawVelodromeHall(fr, k, P);
    return;
  }
  drawSky(fr, horizon, k, P);
  if (design === 'coast') {
    drawCoastScene(fr, horizon, k, P);
    road(fr, P, 'asphalt');
    drawCoastBarrier(fr, k, P);
    return;
  }

  drawHillLayer(fr, {
      f: 0.08, base: horizon * 0.58, amp: horizon * (steep ? 0.28 : 0.2), seed: 1.3,
      fill: P.far, fields: P.farFields, tile: 240 * k, band: 12 * k, steep,
    }, lowest, P, (sx, gy, i) => {
      if (design === 'forest') drawForestHills(ctx, sx, gy + 2, k, i, 'far');
    });

    drawHillLayer(fr, {
      f: 0.2, base: horizon * 0.76, amp: horizon * (steep ? 0.2 : 0.14), seed: 4.2,
      fill: P.mid, fields: P.midFields, tile: 210 * k, band: 16 * k, steep,
    }, lowest, P, (sx, gy, i) => {
      const r = hash(i * 2.11 + 0.5);
      if (design === 'forest') {
        drawForestHills(ctx, sx, gy + 3, k, i, 'mid');
      }
      else if (design === 'cyclocross') {
        setCoursePaintLayer('mid');
        if (!layoutSkip('pine', r, 0.72)) pine(ctx, sx + 60 * k, gy + 3, layoutScale('pine', 1.35 * k), P, 1.2);
      }
      else if (r > 0.82) roundTree(ctx, sx + 90 * k, gy + 2, 1.35 * k, P);
    });

    drawHillLayer(fr, {
      f: 0.4, base: horizon * 0.92, amp: horizon * (steep ? 0.14 : 0.09), seed: 7.7,
      fill: P.near, fields: P.nearFields, tile: 300 * k, band: 22 * k, steep,
    }, lowest, P, (sx, gy, i, at) => {
      const r = hash(i * 3.33 + 0.9);
      if (design === 'forest') {
        drawForestHills(ctx, sx, gy + 3, k, i, 'near');
      } else if (design === 'cyclocross') {
        setCoursePaintLayer('near');
        if (!layoutSkip('pine', r, 0.45)) pine(ctx, sx + 90 * k, gy + 3, layoutScale('pine', 1.15 * 1.5 * k), P);
      } else if (design !== 'classics' && r > 0.45) {
        pine(ctx, sx + 90 * k, gy + 3, 1.15 * 1.5 * k, P);
      } else if (design === 'classics') {
        setCoursePaintLayer('near');
        const pick = layoutPick(r, [
          { id: 'church', weight: 0.22 },
          { id: 'mill', weight: 0.2 },
          { id: 'tree', weight: 0.24 },
          { id: 'empty', weight: 0.34 },
        ]);
        if (pick === 'church') {
          const cx = sx + 86 * k;
          classicsChurch(ctx, cx, at(cx) + 4, layoutScale('church', 1.35 * k), P, hash(i * 1.4) > 0.62);
        } else if (pick === 'mill') {
          const wx = sx + 96 * k;
          classicsWindmill(ctx, wx, at(wx) + 5, layoutScale('mill', 1.4 * k), P, fr.scroll * 0.012 + i);
        } else if (pick === 'tree') roundTree(ctx, sx + 70 * k, gy + 2, layoutScale('tree', 0.95 * 1.5 * k), P);
      }
    });

  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  ctx.beginPath();
  ctx.moveTo(-5, top(-5) - 16 * k);
  ctx.lineTo(w + 5, top(w + 5) - 16 * k);
  ctx.lineTo(w + 5, top(w + 5) + 2);
  ctx.lineTo(-5, top(-5) + 2);
  ctx.closePath();
  ctx.fillStyle = P.verge;
  ctx.fill();

  if (design === 'cyclocross') drawCxBack(fr, k, P);

  if (design === 'classics') drawClassicsScenery(fr, P, k, 'back');

  if (design === 'cyclocross') {
    drawCyclocrossRoad(fr, P);
    drawCxRoadside(fr, k, P);
  }
  else if (design === 'classics') {
    drawClassicsRoad(fr, P);
    drawClassicsScenery(fr, P, k, 'backCrowd');
  }
  else road(fr, P, 'dirt');

  if (design === 'forest') drawForestRoadside(fr, k);
}

export function drawThemedForeground(fr: CourseFrame, design: ThemedDesign) {
  if (design === 'velodrome') return;
  const P = PALETTES[design];
  const { ctx, w, h, scroll } = fr;
  const k = Math.max(0.75, Math.min(1.35, h / 760));
  verge(fr, P);

  if (design === 'forest') {
    drawForestForeground(fr, k);
  } else if (design === 'cyclocross') {
    drawCxForeground(fr, k, P);
  } else if (design === 'coast') {
    drawCoastForeground(fr, k, P);
  } else if (design === 'classics') {
    drawClassicsScenery(fr, P, k, 'front');
  }

  const vg = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(90,60,30,0)');
  vg.addColorStop(1, 'rgba(90,60,30,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}
