/**
 * Wheel World-szerű, cel-shaded toszkán pálya ismétlődő elemekből, parallax rétegekkel.
 * Színvilág: a Belleville randevú fakó okker / olíva / terrakotta / szépia tónusai.
 */

import {
  ROAD_BLEND_PX,
  mixHex,
  mixWeight,
  periodicSurfaceMix,
  sampledSurfaceMix,
  type SurfaceMix,
} from '../../utils/roadSurfaceBlend';
import { drawCourseAsset, drawCourseAssetSpan, pickCourseAsset } from './courseAssets';
import { beginCoursePropLayer, flushCoursePropLayer, layoutAppearAbove, layoutCanvasCap, layoutCappedScale, layoutHangFoot, layoutPick, layoutPickVariant, layoutPropFits, layoutScale, layoutSkip, markCourseProp, queueCourseProp, setCoursePaintLayer } from './courseLayout';

export type RoadType = 'asphalt' | 'gravel' | 'cobble' | 'dirt';

export type CourseFrame = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  scroll: number;
  roadYAt: (x: number) => number;
  roadH: number;
  surfaceAtX?: (screenX: number) => RoadType;
  distanceM?: number;
};

const P = {
  ink: '#2a1d14',
  inkSoft: 'rgba(42,29,20,0.45)',
  skyTop: '#93ab9c',
  skyMid: '#cfcb9f',
  skyLow: '#ead6a0',
  sun: '#f3e2ae',
  cloud: '#efe3c2',
  cloudShade: '#d9caa0',
  far: '#a6b197',
  farFields: ['#b2b795', '#9faa8a', '#bcb88e', '#aab092'],
  mid: '#ad9f55',
  midFields: ['#c6a64b', '#a6a152', '#8d9047', '#d0b468', '#b88d4c', '#9c9a4e'],
  near: '#8f9142',
  nearFields: ['#a8a24e', '#c29f47', '#7f8440', '#cbb060', '#9b7f45'],
  cypress: '#3d4a2c',
  cypressShade: '#2e3821',
  pine: '#52603a',
  pineShade: '#3d4a2b',
  olive: '#8b976a',
  oliveShade: '#6f7b53',
  trunk: '#5a4030',
  walls: ['#f0d2a4', '#e7a07e', '#efd27a', '#e39a92', '#f3e2bc', '#d7b48a', '#c9d7b0'],
  wallShade: '#bfa473',
  roof: '#b3573a',
  roofShade: '#8d4330',
  window: '#3b2e24',
  shutter: '#6f7c5b',
  stone: '#b9a886',
  stoneShade: '#9a8a6c',
  verge: '#8a8a45',
  vergeDark: '#76763a',
  hay: '#d4b15a',
  poppy: '#b8402f',
  sunflower: '#e2b53c',
  asphalt: '#6a635a',
  asphaltDark: '#575148',
  gravel: '#e2d4aa',
  gravelDark: '#c9b68a',
  dirt: '#ad7f4e',
  dirtDark: '#8f663d',
  cobble: '#9a8e7a',
  cobbleDark: '#7b7161',
  cream: '#efe4c4',
  dash: '#dfb648',
};

const ROAD_SEGMENT = 1900;
const ROAD_SEQUENCE: RoadType[] = ['asphalt', 'gravel', 'asphalt', 'cobble', 'gravel', 'dirt', 'asphalt', 'gravel'];

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function mottled(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, dark: string, light: string) {
  const n = Math.max(10, Math.floor((w * h) / 22));
  for (let i = 0; i < n; i++) {
    const px = x + hash(seed + i * 1.73) * w;
    const py = y + hash(seed + i * 2.91 + 3.4) * h;
    ctx.fillStyle = hash(seed + i * 4.17) > 0.55 ? dark : light;
    ctx.globalAlpha = 0.28 + hash(seed + i * 5.3) * 0.16;
    ctx.beginPath();
    ctx.ellipse(px, py, 1.0 + hash(seed + i * 6.1) * 2.4, 0.7 + hash(seed + i * 7.4) * 1.7, hash(seed + i) * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function roadTypeAt(worldX: number): RoadType {
  const i = Math.floor(worldX / ROAD_SEGMENT);
  return ROAD_SEQUENCE[((i % ROAD_SEQUENCE.length) + ROAD_SEQUENCE.length) % ROAD_SEQUENCE.length];
}

export const ROAD_LABELS: Record<RoadType, string> = {
  asphalt: 'Aszfalt',
  gravel: 'Strade bianche',
  cobble: 'Macskakő',
  dirt: 'Földút',
};

function forTiles(scroll: number, f: number, tile: number, w: number, margin: number, cb: (i: number, sx: number) => void) {
  const off = scroll * f;
  const first = Math.floor((off - margin) / tile);
  const last = Math.floor((off + w + margin) / tile);
  for (let i = first; i <= last; i++) cb(i, i * tile - off);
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
  line: number;
  ink: string;
};

function ridge(L: HillLayer, worldX: number): number {
  const roll = 0.55 + 0.45 * Math.sin(worldX * 0.0009 + L.seed);
  const n = 0.55 * Math.sin(worldX * 0.0031 + L.seed)
    + 0.3 * Math.sin(worldX * 0.0077 + L.seed * 2.3)
    + 0.15 * Math.sin(worldX * 0.019 + L.seed * 4.1);
  return L.base - L.amp * roll * (0.6 + n);
}

function drawHillLayer(
  fr: CourseFrame,
  L: HillLayer,
  bottom: number,
  decorate: (worldX: number, sx: number, groundY: number, i: number) => void
) {
  const { ctx, w, scroll } = fr;
  const off = scroll * L.f;
  const at = (sx: number) => ridge(L, sx + off);

  ctx.beginPath();
  ctx.moveTo(-10, bottom);
  for (let sx = -10; sx <= w + 10; sx += 6) ctx.lineTo(sx, at(sx));
  ctx.lineTo(w + 10, bottom);
  ctx.closePath();
  ctx.fillStyle = L.fill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  const edge = (i: number) => i * L.tile + (hash(i * 3.1 + L.seed) - 0.5) * L.tile * 0.35;
  const first = Math.floor((off - L.tile) / L.tile);
  const last = Math.floor((off + w + L.tile) / L.tile);
  for (let i = first; i <= last; i++) {
    let depth = 4 + hash(i * 5.9 + L.seed) * L.band * 0.8;
    for (let k = 0; k < 5; k++) {
      const pick = hash(i * 7.3 + k * 1.9 + L.seed);
      const top = depth;
      const bot = top + L.band * (0.55 + hash(i * 2.9 + k * 4.3 + L.seed) * 1.1);
      depth = bot;
      if (pick < 0.16) continue;
      const color = L.fields[Math.floor(pick * L.fields.length) % L.fields.length];
      const slant = (hash(i * 1.7 + k * 0.7 + L.seed) - 0.5) * 1.1;
      const x0 = edge(i) - off;
      const x1 = edge(i + 1) - off;
      ctx.beginPath();
      for (let sx = x0 + slant * top; sx <= x1 + slant * top; sx += 8) ctx.lineTo(sx, at(sx) + top);
      ctx.lineTo(x1 + slant * top, at(x1 + slant * top) + top);
      ctx.lineTo(x1 + slant * bot, at(x1 + slant * bot) + bot);
      for (let sx = x1 + slant * bot; sx >= x0 + slant * bot; sx -= 8) ctx.lineTo(sx, at(sx) + bot);
      ctx.lineTo(x0 + slant * bot, at(x0 + slant * bot) + bot);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = P.inkSoft;
      ctx.lineWidth = 1;
      ctx.stroke();
      if (pick > 0.66 && L.f > 0.1) {
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(62,74,44,0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let sx = x0 - 20; sx < x1 + 20; sx += 7) {
          ctx.moveTo(sx, at(sx) + top);
          ctx.lineTo(sx + L.band * 0.5, at(sx) + bot + 2);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  ctx.restore();

  ctx.beginPath();
  for (let sx = -10; sx <= w + 10; sx += 6) {
    if (sx === -10) ctx.moveTo(sx, at(sx));
    else ctx.lineTo(sx, at(sx));
  }
  ctx.strokeStyle = L.ink;
  ctx.lineWidth = L.line;
  ctx.stroke();

  forTiles(scroll, L.f, L.tile, w, L.tile, (i, sx) => {
    decorate(i * L.tile, sx, at(sx), i);
  });
}

function inkStroke(ctx: CanvasRenderingContext2D, width: number, color = P.ink) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function cypress(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, line = 1.6) {
  if (drawCourseAsset(ctx, 'toscan-ciprus', x, y, s, 64)) return;
  const hgt = 64 * s;
  const wid = 11 * s;
  ctx.fillStyle = P.trunk;
  ctx.fillRect(x - 1.2 * s, y - 4 * s, 2.4 * s, 4 * s);
  ctx.beginPath();
  ctx.moveTo(x, y - 3 * s);
  ctx.bezierCurveTo(x - wid, y - hgt * 0.25, x - wid * 0.55, y - hgt * 0.78, x, y - hgt);
  ctx.bezierCurveTo(x + wid * 0.55, y - hgt * 0.78, x + wid, y - hgt * 0.25, x, y - 3 * s);
  ctx.closePath();
  ctx.fillStyle = P.cypress;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(x + wid * 0.1, y - hgt);
  ctx.quadraticCurveTo(x + wid * 0.2, y - hgt * 0.45, x + wid * 0.05, y);
  ctx.lineTo(x + wid * 1.2, y);
  ctx.lineTo(x + wid * 1.2, y - hgt);
  ctx.closePath();
  ctx.fillStyle = P.cypressShade;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(x, y - 3 * s);
  ctx.bezierCurveTo(x - wid, y - hgt * 0.25, x - wid * 0.55, y - hgt * 0.78, x, y - hgt);
  ctx.bezierCurveTo(x + wid * 0.55, y - hgt * 0.78, x + wid, y - hgt * 0.25, x, y - 3 * s);
  inkStroke(ctx, line);
}

function blobs(ctx: CanvasRenderingContext2D, list: [number, number, number, number][]) {
  ctx.beginPath();
  for (const [cx, cy, rx, ry] of list) {
    ctx.moveTo(cx + rx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
}

export function umbrellaPine(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, line = 1.6) {
  if (drawCourseAsset(ctx, 'toscan-ernyofenyo', x, y, s, 56)) return;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 2 * s, y - 22 * s, x + 5 * s, y - 40 * s);
  inkStroke(ctx, 4.2 * s + line);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 2 * s, y - 22 * s, x + 5 * s, y - 40 * s);
  inkStroke(ctx, 4.2 * s, P.trunk);
  const crown: [number, number, number, number][] = [
    [x + 5 * s, y - 44 * s, 26 * s, 9 * s],
    [x - 8 * s, y - 48 * s, 13 * s, 7 * s],
    [x + 16 * s, y - 49 * s, 14 * s, 7 * s],
  ];
  blobs(ctx, crown);
  inkStroke(ctx, line * 2);
  blobs(ctx, crown);
  ctx.fillStyle = P.pine;
  ctx.fill();
  blobs(ctx, [[x + 5 * s, y - 40 * s, 24 * s, 4.5 * s]]);
  ctx.fillStyle = P.pineShade;
  ctx.fill();
}

export function oliveTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, line = 1.4) {
  if (drawCourseAsset(ctx, 'toscan-olajfa', x, y, s, 28)) return;
  ctx.beginPath();
  ctx.moveTo(x - 1.5 * s, y);
  ctx.lineTo(x - 0.5 * s, y - 9 * s);
  ctx.lineTo(x + 2 * s, y - 13 * s);
  inkStroke(ctx, 3.4 * s, P.trunk);
  const crown: [number, number, number, number][] = [
    [x, y - 17 * s, 10 * s, 7 * s],
    [x - 8 * s, y - 14 * s, 7 * s, 5.5 * s],
    [x + 8 * s, y - 15 * s, 7 * s, 5.5 * s],
  ];
  blobs(ctx, crown);
  inkStroke(ctx, line * 2);
  blobs(ctx, crown);
  ctx.fillStyle = P.olive;
  ctx.fill();
  blobs(ctx, [[x + 2 * s, y - 13 * s, 9 * s, 3.5 * s]]);
  ctx.fillStyle = P.oliveShade;
  ctx.fill();
}

export function hayBale(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'toscan-szenabala', x, y, s, 12)) return;
  ctx.beginPath();
  ctx.arc(x, y - 5 * s, 5 * s, 0, Math.PI * 2);
  ctx.fillStyle = P.hay;
  ctx.fill();
  inkStroke(ctx, 1.2);
  ctx.beginPath();
  ctx.arc(x, y - 5 * s, 2.4 * s, 0.4, Math.PI * 1.6);
  inkStroke(ctx, 0.8, 'rgba(42,29,20,0.6)');
}

function shutterWindow(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, shutter: string, line: number) {
  ctx.fillStyle = shutter;
  ctx.fillRect(x - 4.4 * s, y, 1.6 * s, 6.2 * s);
  ctx.fillRect(x + 2.8 * s, y, 1.6 * s, 6.2 * s);
  ctx.fillStyle = '#f4ead2';
  ctx.fillRect(x - 2.6 * s, y, 5.2 * s, 6.2 * s);
  ctx.fillStyle = '#3a4c58';
  ctx.fillRect(x - 2.1 * s, y + 0.5 * s, 4.2 * s, 5.2 * s);
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = Math.max(0.7, line * 0.55);
  ctx.strokeRect(x - 2.6 * s, y, 5.2 * s, 6.2 * s);
  ctx.beginPath();
  ctx.moveTo(x, y + 0.5 * s);
  ctx.lineTo(x, y + 5.7 * s);
  ctx.moveTo(x - 2.1 * s, y + 3.1 * s);
  ctx.lineTo(x + 2.1 * s, y + 3.1 * s);
  ctx.stroke();
}

export function house(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, line = 1.6) {
  const picked = layoutPickVariant('house', 8, variant);
  if (!picked) return;
  const scaled = layoutScale(picked, s);
  const houseNo = Number(picked.slice(5)) || 1;
  if (drawCourseAsset(ctx, `toscan-haz-${houseNo}`, x, y, scaled, 52)) return;
  s = scaled;
  const kind = variant % 5;
  const bw = (kind === 0 ? 52 : kind === 2 ? 40 : 36 + (variant % 3) * 6) * s;
  const bh = (kind === 1 || kind === 2 ? 32 : 24) * s;
  const side = 8 * s;
  const wall = P.walls[variant % P.walls.length];
  const shutter = variant % 2 === 0 ? '#5d7348' : '#6d5344';
  const left = x - bw / 2;

  if (kind === 0) {
    const aw = 18 * s;
    const ah = 16 * s;
    ctx.fillStyle = P.walls[(variant + 2) % P.walls.length];
    ctx.beginPath();
    ctx.rect(left - aw + 2 * s, y - ah, aw, ah);
    ctx.fill();
    ctx.save();
    ctx.clip();
    mottled(ctx, left - aw + 2 * s, y - ah, aw, ah, variant * 3.1, 'rgba(90,60,40,0.55)', 'rgba(255,244,220,0.7)');
    ctx.restore();
    ctx.beginPath();
    ctx.rect(left - aw + 2 * s, y - ah, aw, ah);
    inkStroke(ctx, line);
    ctx.beginPath();
    ctx.moveTo(left - aw - 1 * s, y - ah + 1 * s);
    ctx.lineTo(left + 2 * s, y - ah + 1 * s);
    ctx.lineTo(left - 2 * s, y - ah - 7 * s);
    ctx.closePath();
    ctx.fillStyle = P.roof;
    ctx.fill();
    inkStroke(ctx, line);
    shutterWindow(ctx, left - aw * 0.45, y - ah + 5 * s, s * 0.85, shutter, line);
  }

  if (kind === 4) {
    const tw = 12 * s;
    const th = bh + 18 * s;
    ctx.fillStyle = wall;
    ctx.beginPath();
    ctx.rect(left + bw - tw - 2 * s, y - th, tw, th);
    ctx.fill();
    ctx.save();
    ctx.clip();
    mottled(ctx, left + bw - tw - 2 * s, y - th, tw, th, variant * 4.4, 'rgba(90,60,40,0.55)', 'rgba(255,244,220,0.7)');
    ctx.restore();
    ctx.beginPath();
    ctx.rect(left + bw - tw - 2 * s, y - th, tw, th);
    inkStroke(ctx, line);
    ctx.beginPath();
    ctx.moveTo(left + bw - tw - 4 * s, y - th);
    ctx.lineTo(left + bw - tw / 2 - 2 * s, y - th - 8 * s);
    ctx.lineTo(left + bw + 1 * s, y - th);
    ctx.closePath();
    ctx.fillStyle = P.roof;
    ctx.fill();
    inkStroke(ctx, line);
    ctx.fillStyle = '#3a4c58';
    ctx.fillRect(left + bw - tw / 2 - 4 * s, y - th + 5 * s, 4 * s, 6 * s);
  }

  ctx.beginPath();
  ctx.moveTo(left + bw, y);
  ctx.lineTo(left + bw + side, y - 3 * s);
  ctx.lineTo(left + bw + side, y - bh - 3 * s);
  ctx.lineTo(left + bw, y - bh);
  ctx.closePath();
  ctx.fillStyle = P.wallShade;
  ctx.fill();
  inkStroke(ctx, line);

  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.rect(left, y - bh, bw, bh);
  ctx.fill();
  ctx.save();
  ctx.clip();
  mottled(ctx, left, y - bh, bw, bh, variant * 2.7 + 1.2, 'rgba(90,58,36,0.5)', 'rgba(255,246,226,0.75)');
  ctx.restore();
  ctx.beginPath();
  ctx.rect(left, y - bh, bw, bh);
  inkStroke(ctx, line);
  ctx.fillStyle = 'rgba(90,60,30,0.12)';
  ctx.fillRect(left, y - 3 * s, bw, 3 * s);

  ctx.beginPath();
  ctx.moveTo(left - 4 * s, y - bh + 1 * s);
  ctx.lineTo(left + bw + side + 3 * s, y - bh - 2 * s);
  ctx.lineTo(left + bw + side - 5 * s, y - bh - 11 * s);
  ctx.lineTo(left + 5 * s, y - bh - 10 * s);
  ctx.closePath();
  ctx.fillStyle = P.roof;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(90,40,28,0.45)';
  ctx.lineWidth = Math.max(0.7, 0.8 * s);
  for (let row = 0; row < 4; row++) {
    const ry = y - bh - 1 * s - row * 2.2 * s;
    ctx.beginPath();
    ctx.moveTo(left - 6 * s, ry);
    ctx.lineTo(left + bw + side + 4 * s, ry - 1.4 * s);
    ctx.stroke();
  }
  mottled(ctx, left - 4 * s, y - bh - 11 * s, bw + side + 8 * s, 12 * s, variant * 5.2, 'rgba(90,36,24,0.45)', 'rgba(232,150,110,0.35)');
  ctx.fillStyle = P.roofShade;
  ctx.fillRect(left - 5 * s, y - bh - 1.5 * s, bw + side + 10 * s, 3.2 * s);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(left - 4 * s, y - bh + 1 * s);
  ctx.lineTo(left + bw + side + 3 * s, y - bh - 2 * s);
  ctx.lineTo(left + bw + side - 5 * s, y - bh - 11 * s);
  ctx.lineTo(left + 5 * s, y - bh - 10 * s);
  ctx.closePath();
  inkStroke(ctx, line);

  const floors = bh > 28 * s ? 2 : 1;
  const cols = Math.max(2, Math.floor(bw / (14 * s)));
  for (let f = 0; f < floors; f++) {
    for (let k = 0; k < cols; k++) {
      if (f === 0 && k === Math.floor(cols / 2)) continue;
      const wx = left + (bw / cols) * (k + 0.5);
      const wy = y - bh + (6 + f * 13) * s;
      shutterWindow(ctx, wx, wy, s, shutter, line);
    }
  }

  const dx = left + bw * 0.5;
  ctx.beginPath();
  ctx.moveTo(dx - 3.4 * s, y);
  ctx.lineTo(dx - 3.4 * s, y - 8 * s);
  ctx.arc(dx, y - 8 * s, 3.4 * s, Math.PI, 0);
  ctx.lineTo(dx + 3.4 * s, y);
  ctx.closePath();
  ctx.fillStyle = '#5b4232';
  ctx.fill();
  inkStroke(ctx, line * 0.8);
  ctx.fillStyle = '#d8c39a';
  ctx.beginPath();
  ctx.arc(dx + 1.6 * s, y - 4.2 * s, 0.6 * s, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 1 || kind === 2) {
    ctx.fillStyle = '#efe6cf';
    ctx.beginPath();
    ctx.rect(left + 5 * s, y - 18 * s, bw - 10 * s, 2.2 * s);
    ctx.fill();
    inkStroke(ctx, line * 0.7);
    for (let bx = left + 8 * s; bx < left + bw - 7 * s; bx += 6 * s) {
      ctx.fillStyle = '#cbb892';
      ctx.fillRect(bx, y - 18 * s, 1.3 * s, 5.2 * s);
    }
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = Math.max(0.7, line * 0.6);
    ctx.beginPath();
    ctx.moveTo(left + 5 * s, y - 13 * s);
    ctx.lineTo(left + bw - 5 * s, y - 13 * s);
    ctx.stroke();
    ctx.strokeStyle = '#8a6a45';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(left + bw + 1 * s, y);
    ctx.lineTo(left + bw + 8 * s, y - 14 * s);
    ctx.moveTo(left + bw + 4 * s, y);
    ctx.lineTo(left + bw + 11 * s, y - 14 * s);
    for (let step = 0; step < 4; step++) {
      const sy = y - step * 3.4 * s;
      ctx.moveTo(left + bw + 1 * s + step * 1.6 * s, sy);
      ctx.lineTo(left + bw + 4 * s + step * 1.6 * s, sy);
    }
    ctx.stroke();
  }

  ctx.fillStyle = P.roofShade;
  ctx.beginPath();
  ctx.rect(left + bw - 9 * s, y - bh - 16 * s, 4.2 * s, 8 * s);
  ctx.rect(left + bw - 10 * s, y - bh - 17.5 * s, 6.2 * s, 2 * s);
  ctx.fill();
  inkStroke(ctx, line * 0.75);
}

function inkRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, line: number) {
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = line;
  ctx.strokeRect(x, y, w, h);
}

function carWheel(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, r = 5.6) {
  ctx.beginPath();
  ctx.arc(x, y, r * s, 0, Math.PI * 2);
  ctx.fillStyle = '#2c2824';
  ctx.fill();
  inkStroke(ctx, 1.2 * s);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#ebe3d6';
  ctx.fill();
  inkStroke(ctx, 0.7 * s);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.16 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#6a645c';
  ctx.fill();
}

function roofBike(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, frame: string) {
  const wheel = (wx: number) => {
    ctx.beginPath();
    ctx.arc(wx, y, 4.6 * s, 0, Math.PI * 2);
    ctx.strokeStyle = P.ink;
    ctx.lineWidth = 1.15 * s;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(wx, y, 1.15 * s, 0, Math.PI * 2);
    ctx.stroke();
  };
  wheel(x - 7.4 * s);
  wheel(x + 7.6 * s);
  ctx.strokeStyle = frame;
  ctx.lineWidth = 1.45 * s;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 7.6 * s, y);
  ctx.lineTo(x + 1.4 * s, y - 7.2 * s);
  ctx.lineTo(x - 7.4 * s, y);
  ctx.moveTo(x + 1.4 * s, y - 7.2 * s);
  ctx.lineTo(x - 1.6 * s, y);
  ctx.lineTo(x + 7.6 * s, y);
  ctx.moveTo(x - 1.6 * s, y);
  ctx.lineTo(x + 1.4 * s, y - 7.2 * s);
  ctx.moveTo(x + 1.1 * s, y - 7.2 * s);
  ctx.lineTo(x - 0.2 * s, y - 9.4 * s);
  ctx.lineTo(x - 2.6 * s, y - 8.8 * s);
  ctx.moveTo(x - 6.2 * s, y - 2.2 * s);
  ctx.lineTo(x - 8.6 * s, y - 8.2 * s);
  ctx.moveTo(x - 10.2 * s, y - 7.6 * s);
  ctx.lineTo(x - 7.2 * s, y - 8.6 * s);
  ctx.stroke();
  ctx.fillStyle = '#3a2c24';
  ctx.fillRect(x - 3.6 * s, y - 10.1 * s, 3.6 * s, 1.15 * s);
}

function spareTire(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, 3.4 * s, 5.8 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#2c2824';
  ctx.fill();
  inkStroke(ctx, 1.05 * s);
  ctx.beginPath();
  ctx.ellipse(x, y, 1.4 * s, 2.5 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e4dccf';
  ctx.fill();
  inkStroke(ctx, 0.7 * s);
}

function roofRack(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, s: number) {
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.moveTo(x1 + 1.5 * s, y);
  ctx.lineTo(x1 + 1.5 * s, y + 2.6 * s);
  ctx.moveTo(x2 - 1.5 * s, y);
  ctx.lineTo(x2 - 1.5 * s, y + 2.6 * s);
  ctx.stroke();
}

function windowPane(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: number) {
  ctx.fillStyle = '#d7e6ee';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 0.9 * s;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(x + 0.8 * s, y + 0.7 * s, Math.max(1.2 * s, w * 0.28), h - 1.4 * s);
}

function carLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, s: number) {
  if (s < 0.8) return;
  ctx.fillStyle = '#2a1d14';
  ctx.font = `700 ${Math.max(5.5, 6.1 * s)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function inkStrokeRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, line: number) {
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = line;
  ctx.strokeRect(x, y, w, h);
}

function drawFiat(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(42,29,20,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1.1 * s, 23 * s, 2.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  carWheel(ctx, x - 10.5 * s, y - 4.8 * s, s, 5.2);
  carWheel(ctx, x + 11.5 * s, y - 4.8 * s, s, 5.2);

  ctx.fillStyle = '#6ea3c9';
  ctx.beginPath();
  ctx.moveTo(x - 18 * s, y - 6 * s);
  ctx.bezierCurveTo(x - 24 * s, y - 8 * s, x - 24 * s, y - 16 * s, x - 16 * s, y - 18.5 * s);
  ctx.bezierCurveTo(x - 12 * s, y - 26 * s, x + 8 * s, y - 26.5 * s, x + 14 * s, y - 19 * s);
  ctx.bezierCurveTo(x + 23 * s, y - 16 * s, x + 23 * s, y - 8 * s, x + 18 * s, y - 5.6 * s);
  ctx.lineTo(x + 16 * s, y - 3.6 * s);
  ctx.lineTo(x - 16 * s, y - 3.6 * s);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.45 * s);

  windowPane(ctx, x - 12.5 * s, y - 22.5 * s, 10 * s, 7.2 * s, s);
  windowPane(ctx, x + 0.5 * s, y - 22.2 * s, 10.5 * s, 7 * s, s);
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(x - 0.2 * s, y - 22 * s);
  ctx.lineTo(x - 0.2 * s, y - 8 * s);
  ctx.stroke();

  ctx.fillStyle = '#f4e2a8';
  ctx.beginPath();
  ctx.arc(x - 19.4 * s, y - 12.4 * s, 2.3 * s, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 0.85 * s);
  ctx.fillStyle = '#ddd4c6';
  ctx.beginPath();
  ctx.roundRect(x - 23.2 * s, y - 7.2 * s, 6.2 * s, 2.1 * s, 0.6 * s);
  ctx.fill();
  inkStroke(ctx, 0.7 * s);
  ctx.beginPath();
  ctx.roundRect(x + 17.2 * s, y - 7.2 * s, 5.6 * s, 2.1 * s, 0.6 * s);
  ctx.fill();
  inkStroke(ctx, 0.7 * s);

  roofRack(ctx, x - 11 * s, x + 12 * s, y - 27.2 * s, s);
  roofBike(ctx, x - 5.6 * s, y - 33.2 * s, s * 1.02, '#24527a');
  roofBike(ctx, x + 6.8 * s, y - 33.2 * s, s * 0.96, '#24527a');
}

function drawBoxSedan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  body: string,
  frame: string,
  label: string,
  wagon: boolean,
) {
  const nose = x - (wagon ? 34 : 32) * s;
  const tail = x + (wagon ? 36 : 32) * s;
  ctx.fillStyle = 'rgba(42,29,20,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1.1 * s, (wagon ? 34 : 31) * s, 2.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  carWheel(ctx, x - 18 * s, y - 4.8 * s, s, 5.4);
  carWheel(ctx, x + 18 * s, y - 4.8 * s, s, 5.4);

  const roofBack = wagon ? x + 28 * s : x + 16 * s;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(nose + 2 * s, y - 5.4 * s);
  ctx.lineTo(nose, y - 8 * s);
  ctx.lineTo(nose + 1 * s, y - 13.5 * s);
  ctx.lineTo(x - 16 * s, y - 14.2 * s);
  ctx.lineTo(x - 12 * s, y - 24.5 * s);
  ctx.lineTo(roofBack, y - 24.8 * s);
  ctx.lineTo(tail - 2 * s, y - (wagon ? 16 : 14) * s);
  ctx.lineTo(tail, y - 8 * s);
  ctx.lineTo(tail - 2 * s, y - 5.2 * s);
  ctx.lineTo(tail - 3 * s, y - 3.5 * s);
  ctx.lineTo(nose + 3 * s, y - 3.5 * s);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.45 * s);

  windowPane(ctx, x - 11 * s, y - 23 * s, 9.2 * s, 7.4 * s, s);
  windowPane(ctx, x + 0.4 * s, y - 23 * s, 9.2 * s, 7.4 * s, s);
  windowPane(ctx, x + 11.2 * s, y - 22.6 * s, (wagon ? 12 : 8.5) * s, 7 * s, s);

  ctx.strokeStyle = 'rgba(42,29,20,0.55)';
  ctx.lineWidth = 0.9 * s;
  ctx.beginPath();
  ctx.moveTo(x + 0.2 * s, y - 15 * s);
  ctx.lineTo(x + 0.2 * s, y - 7.2 * s);
  if (!wagon) {
    ctx.moveTo(x + 14 * s, y - 15 * s);
    ctx.lineTo(x + 14 * s, y - 7.2 * s);
  }
  ctx.stroke();
  ctx.fillStyle = '#f0e6d2';
  ctx.beginPath();
  ctx.arc(x + 3.4 * s, y - 11.2 * s, 0.7 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2f2a26';
  ctx.fillRect(nose + 1.2 * s, y - 12.6 * s, 6.2 * s, 4.2 * s);
  ctx.fillStyle = '#f4e2a8';
  ctx.beginPath();
  ctx.arc(nose + 2.4 * s, y - 10.4 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.arc(nose + 6.2 * s, y - 10.4 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c6534c';
  ctx.fillRect(tail - 2.4 * s, y - 12.4 * s, 2 * s, 2.6 * s);

  ctx.fillStyle = '#ddd4c6';
  ctx.fillRect(nose - 1.2 * s, y - 6.6 * s, 5.4 * s, 2 * s);
  ctx.fillRect(tail - 4.2 * s, y - 6.6 * s, 5.2 * s, 2 * s);
  inkStrokeRect(ctx, nose - 1.2 * s, y - 6.6 * s, 5.4 * s, 2 * s, 0.7 * s);
  inkStrokeRect(ctx, tail - 4.2 * s, y - 6.6 * s, 5.2 * s, 2 * s, 0.7 * s);

  if (label) carLabel(ctx, label, x + 2 * s, y - 10.4 * s, s);

  const rackY = y - 26.4 * s;
  roofRack(ctx, x - 12 * s, wagon ? x + 22 * s : x + 14 * s, rackY, s);
  if (wagon) spareTire(ctx, x + 26 * s, rackY - 5.6 * s, s);
  roofBike(ctx, x - 6.2 * s, rackY - 5.6 * s, s * 1.0, frame);
  roofBike(ctx, x + 7.4 * s, rackY - 5.6 * s, s * 0.94, frame);
}

function drawApe(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(42,29,20,0.16)';
  ctx.beginPath();
  ctx.ellipse(x + 1 * s, y + 1 * s, 26 * s, 2.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  carWheel(ctx, x - 17 * s, y - 4.4 * s, s, 4.5);
  carWheel(ctx, x + 13 * s, y - 4.8 * s, s, 5.1);

  ctx.fillStyle = '#f0e6d4';
  ctx.beginPath();
  ctx.moveTo(x - 23 * s, y - 6.2 * s);
  ctx.quadraticCurveTo(x - 25 * s, y - 14 * s, x - 20 * s, y - 18 * s);
  ctx.lineTo(x - 8 * s, y - 19.5 * s);
  ctx.lineTo(x - 6.5 * s, y - 8 * s);
  ctx.lineTo(x - 6.5 * s, y - 3.6 * s);
  ctx.lineTo(x - 21 * s, y - 3.6 * s);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.4 * s);
  windowPane(ctx, x - 18.5 * s, y - 17.6 * s, 9.2 * s, 6.4 * s, s);

  ctx.fillStyle = '#f4e2a8';
  ctx.beginPath();
  ctx.arc(x - 22.2 * s, y - 10.2 * s, 1.7 * s, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 0.8 * s);

  spareTire(ctx, x - 3.2 * s, y - 15.5 * s, s * 1.05);

  ctx.fillStyle = '#e6d3b4';
  ctx.fillRect(x - 5.5 * s, y - 9.2 * s, 28 * s, 5.4 * s);
  inkStrokeRect(ctx, x - 5.5 * s, y - 9.2 * s, 28 * s, 5.4 * s, 1.2 * s);
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.15 * s;
  ctx.beginPath();
  ctx.moveTo(x + 22.5 * s, y - 9.2 * s);
  ctx.lineTo(x + 22.5 * s, y - 15 * s);
  ctx.stroke();

  ctx.fillStyle = '#c9a36a';
  ctx.fillRect(x - 1 * s, y - 17.2 * s, 10 * s, 8 * s);
  ctx.fillRect(x + 10.2 * s, y - 16 * s, 9 * s, 6.8 * s);
  inkStrokeRect(ctx, x - 1 * s, y - 17.2 * s, 10 * s, 8 * s, 0.95 * s);
  inkStrokeRect(ctx, x + 10.2 * s, y - 16 * s, 9 * s, 6.8 * s, 0.95 * s);
  ctx.strokeStyle = 'rgba(42,29,20,0.45)';
  ctx.lineWidth = 0.75 * s;
  ctx.beginPath();
  ctx.moveTo(x - 1 * s, y - 13.2 * s);
  ctx.lineTo(x + 9 * s, y - 13.2 * s);
  ctx.moveTo(x + 4 * s, y - 17.2 * s);
  ctx.lineTo(x + 4 * s, y - 9.2 * s);
  ctx.moveTo(x + 10.2 * s, y - 12.6 * s);
  ctx.lineTo(x + 19.2 * s, y - 12.6 * s);
  ctx.stroke();
}

function drawTuscanSpectator(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, cap = Number.POSITIVE_INFINITY, hang?: { roadTop: number; roadBot: number }) {
  const picked = layoutPickVariant('spectator', 6, seed);
  if (!picked) return;
  const scaled = Number.isFinite(cap) ? layoutCappedScale(picked, s, cap) : layoutScale(picked, s);
  const foot = hang ? layoutHangFoot(y, hang.roadTop, hang.roadBot, scaled / Math.max(0.01, s)) : y;
  const spectatorNo = Number(picked.slice(9)) || 1;
  if (drawCourseAsset(ctx, `toscan-szurkolo-${spectatorNo}`, x, foot, scaled, 40)) return;
  drawRaceSpectator(ctx, x, foot, scaled, seed);
}

export function vintageCar(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, cap = Number.POSITIVE_INFINITY) {
  const picked = layoutPickVariant('car', 5, variant);
  if (!picked) return;
  const scaled = Number.isFinite(cap) ? layoutCappedScale(picked, s, cap) : layoutScale(picked, s);
  const carNo = Number(picked.slice(3)) || 1;
  if (drawCourseAsset(ctx, `toscan-auto-${carNo}`, x, y, scaled, 36)) return;
  s = scaled;
  const kind = (carNo - 1) % 5;
  if (kind === 0) drawFiat(ctx, x, y, s);
  else if (kind === 1) drawBoxSedan(ctx, x, y, s, '#9dccb6', '#2d6a52', 'Bianchi', false);
  else if (kind === 2) drawBoxSedan(ctx, x, y, s, '#e0be4e', '#b4532a', 'Mavic', true);
  else if (kind === 3) drawApe(ctx, x, y, s);
  else drawBoxSedan(ctx, x, y, s, '#c6534c', '#7a2e2a', '', false);
}

export function stoneBridge(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, s < 0.9 ? 'toscan-kohid-kicsi' : 'toscan-kohid', x, y + 12 * s, s, 36)) return;
  ctx.fillStyle = '#6f9e78';
  ctx.beginPath();
  ctx.ellipse(x - 30 * s, y + 6 * s, 12 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 32 * s, y + 7 * s, 12 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6eafc0';
  ctx.beginPath();
  ctx.moveTo(x - 34 * s, y + 1 * s);
  ctx.quadraticCurveTo(x - 8 * s, y + 8 * s, x + 6 * s, y + 3 * s);
  ctx.quadraticCurveTo(x + 22 * s, y - 1 * s, x + 36 * s, y + 4 * s);
  ctx.lineTo(x + 36 * s, y + 12 * s);
  ctx.quadraticCurveTo(x + 10 * s, y + 16 * s, x - 34 * s, y + 11 * s);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.15 * s, 'rgba(42,29,20,0.5)');
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(x - 22 * s, y + 5 * s);
  ctx.quadraticCurveTo(x - 6 * s, y + 9 * s, x + 10 * s, y + 5 * s);
  ctx.stroke();

  ctx.fillStyle = P.stone;
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, y + 2 * s);
  ctx.lineTo(x - 30 * s, y - 10 * s);
  ctx.quadraticCurveTo(x, y - 28 * s, x + 30 * s, y - 10 * s);
  ctx.lineTo(x + 30 * s, y + 2 * s);
  ctx.lineTo(x + 18 * s, y + 2 * s);
  ctx.quadraticCurveTo(x, y - 14 * s, x - 18 * s, y + 2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  mottled(ctx, x - 30 * s, y - 28 * s, 60 * s, 30 * s, x * 0.01 + y * 0.02, 'rgba(90,70,48,0.55)', 'rgba(236,226,200,0.7)');
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, y + 2 * s);
  ctx.lineTo(x - 30 * s, y - 10 * s);
  ctx.quadraticCurveTo(x, y - 28 * s, x + 30 * s, y - 10 * s);
  ctx.lineTo(x + 30 * s, y + 2 * s);
  ctx.lineTo(x + 18 * s, y + 2 * s);
  ctx.quadraticCurveTo(x, y - 14 * s, x - 18 * s, y + 2 * s);
  ctx.closePath();
  inkStroke(ctx, 1.45 * s);

  ctx.strokeStyle = 'rgba(42,29,20,0.38)';
  ctx.lineWidth = 0.9 * s;
  for (let i = -2; i <= 2; i++) {
    const a = -Math.PI / 2 + i * 0.32;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 12 * s, y - 8 * s + Math.sin(a) * 8 * s);
    ctx.lineTo(x + Math.cos(a) * 20 * s, y - 12 * s + Math.sin(a) * 12 * s);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x - 24 * s, y - 8 * s);
  ctx.lineTo(x - 24 * s, y);
  ctx.moveTo(x + 24 * s, y - 8 * s);
  ctx.lineTo(x + 24 * s, y);
  ctx.stroke();

  ctx.fillStyle = P.stoneShade;
  ctx.beginPath();
  ctx.moveTo(x - 32 * s, y - 10 * s);
  ctx.quadraticCurveTo(x, y - 30 * s, x + 32 * s, y - 10 * s);
  ctx.lineTo(x + 32 * s, y - 14 * s);
  ctx.quadraticCurveTo(x, y - 34 * s, x - 32 * s, y - 14 * s);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  mottled(ctx, x - 32 * s, y - 34 * s, 64 * s, 24 * s, x * 0.02 + 8, 'rgba(80,64,44,0.5)', 'rgba(230,220,196,0.65)');
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(x - 32 * s, y - 10 * s);
  ctx.quadraticCurveTo(x, y - 30 * s, x + 32 * s, y - 10 * s);
  ctx.lineTo(x + 32 * s, y - 14 * s);
  ctx.quadraticCurveTo(x, y - 34 * s, x - 32 * s, y - 14 * s);
  ctx.closePath();
  inkStroke(ctx, 1.25 * s);
}

export function smallStream(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, len: number) {
  if (drawCourseAssetSpan(ctx, 'toscan-kis-folyo', x, y + 14 * s, len, 18 * s)) return;
  ctx.fillStyle = '#7d9a55';
  ctx.beginPath();
  ctx.moveTo(x - 4 * s, y - 2 * s);
  ctx.quadraticCurveTo(x + len * 0.4, y + 6 * s, x + len + 4 * s, y + 1 * s);
  ctx.lineTo(x + len + 4 * s, y + 13 * s);
  ctx.quadraticCurveTo(x + len * 0.45, y + 16 * s, x - 4 * s, y + 9 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#6eafc0';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + len * 0.32, y + 8 * s, x + len * 0.62, y + 2 * s);
  ctx.quadraticCurveTo(x + len * 0.84, y - 2 * s, x + len, y + 3 * s);
  ctx.lineTo(x + len, y + 9 * s);
  ctx.quadraticCurveTo(x + len * 0.62, y + 13 * s, x + len * 0.3, y + 10 * s);
  ctx.quadraticCurveTo(x + len * 0.12, y + 8 * s, x, y + 7 * s);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.05 * s, 'rgba(42,29,20,0.42)');
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.15 * s;
  ctx.beginPath();
  ctx.moveTo(x + 8 * s, y + 3 * s);
  ctx.quadraticCurveTo(x + len * 0.38, y + 8 * s, x + len * 0.72, y + 4 * s);
  ctx.stroke();

  ctx.strokeStyle = '#5d7340';
  ctx.lineWidth = 1.1 * s;
  for (const rx of [0.08, 0.22, 0.78, 0.9]) {
    const px = x + len * rx;
    const py = y + (rx < 0.5 ? 8 : 10) * s;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px - 2 * s, py - 6 * s, px + 1 * s, py - 9 * s);
    ctx.moveTo(px + 2 * s, py);
    ctx.quadraticCurveTo(px + 4 * s, py - 5 * s, px + 2 * s, py - 8 * s);
    ctx.stroke();
  }
}

export function vineyard(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rows: number) {
  const vineId = pickCourseAsset(['toscan-szolo', 'toscan-szolo-2', 'toscan-szolosor'], rows);
  if (drawCourseAsset(ctx, vineId, x + 43 * s, y + rows * 11 * s, s, 18 + rows * 8, 'center')) return;
  for (let r = 0; r < rows; r++) {
    const yy = y + r * 11 * s;
    const span = 86 * s;
    ctx.fillStyle = r % 2 ? '#8f8a45' : '#9a9450';
    ctx.fillRect(x - 2 * s, yy - 1 * s, span + 4 * s, 3 * s);
    ctx.strokeStyle = '#6b4a32';
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(x, yy - 7 * s);
    ctx.lineTo(x + span, yy - 8.2 * s);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const px = x + 4 * s + i * 11 * s;
      ctx.fillStyle = '#6b4a32';
      ctx.fillRect(px, yy - 11 * s, 1.5 * s, 11 * s);
      ctx.fillStyle = i % 2 ? '#5f8a38' : '#78a046';
      ctx.beginPath();
      ctx.ellipse(px + 1 * s, yy - 12 * s, 6.2 * s, 3.6 * s, -0.15, 0, Math.PI * 2);
      ctx.ellipse(px + 4 * s, yy - 9.5 * s, 4.2 * s, 2.6 * s, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6a3480';
      ctx.beginPath();
      ctx.arc(px + 1.2 * s, yy - 8.4 * s, 1.15 * s, 0, Math.PI * 2);
      ctx.arc(px + 2.5 * s, yy - 7.6 * s, 1.05 * s, 0, Math.PI * 2);
      ctx.arc(px + 1.8 * s, yy - 6.6 * s, 1 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function tuscanBush(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, cap = Number.POSITIVE_INFINITY) {
  const picked = layoutPickVariant('bush', 8, variant);
  if (!picked) return;
  const bushKind = (Number(picked.slice(4)) || 1) - 1;
  const bushCap = Number.isFinite(cap) ? layoutCanvasCap(y, bushKind === 6 ? 36 : 18) : cap;
  const scaled = Number.isFinite(bushCap) ? layoutCappedScale(picked, s, bushCap) : layoutScale(picked, s);
  if (drawCourseAsset(ctx, `toscan-bokor-${bushKind + 1}`, x, y, scaled, bushKind === 6 ? 36 : 18)) return;
  s = scaled;
  const kind = variant % 8;
  if (kind === 6) {
    cypress(ctx, x - 4 * s, y, 0.48 * s, 1.3);
    cypress(ctx, x + 4 * s, y, 0.62 * s, 1.3);
    return;
  }
  if (kind === 0 || kind === 4) {
    ctx.strokeStyle = kind === 0 ? '#5d7340' : '#8a7a42';
    ctx.lineWidth = 1.25 * s;
    ctx.lineCap = 'round';
    const blades = kind === 0 ? 7 : 9;
    for (let i = 0; i < blades; i++) {
      const lean = (i - blades / 2) * 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + lean * 0.4, y - 6 * s, x + lean, y - (kind === 0 ? 11 : 14) * s);
      ctx.stroke();
    }
    return;
  }
  if (kind === 2) {
    ctx.fillStyle = P.trunk;
    ctx.beginPath();
    ctx.rect(x - 1.3 * s, y - 8 * s, 2.6 * s, 8 * s);
    ctx.fill();
    inkStroke(ctx, 0.9 * s);
    ctx.fillStyle = P.olive;
    ctx.beginPath();
    ctx.ellipse(x, y - 12 * s, 8 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 5 * s, y - 10 * s, 5 * s, 4 * s, -0.3, 0, Math.PI * 2);
    ctx.ellipse(x + 5 * s, y - 10 * s, 5 * s, 4 * s, 0.3, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 1.15 * s);
    ctx.fillStyle = P.oliveShade;
    ctx.beginPath();
    ctx.ellipse(x + 1 * s, y - 9 * s, 5 * s, 2.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const greens = ['#6f8a45', '#7d9a48', '#5f7a3c', '#6d8a40', '#87a04c', '#5c7840', '#3d4a2c', '#7f9448'];
  ctx.fillStyle = greens[kind];
  ctx.beginPath();
  if (kind === 1) {
    ctx.ellipse(x, y - 9 * s, 8 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 5 * s, y - 7 * s, 4.5 * s, 4 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 5 * s, y - 7 * s, 4.5 * s, 4 * s, 0, 0, Math.PI * 2);
  } else if (kind === 3) {
    ctx.ellipse(x, y - 8 * s, 10 * s, 6.5 * s, 0, 0, Math.PI * 2);
  } else if (kind === 5) {
    ctx.ellipse(x - 6 * s, y - 7 * s, 6 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 5 * s, y - 8 * s, 6.5 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x, y - 10 * s, 6 * s, 5 * s, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(x, y - 8 * s, 9 * s, 5.5 * s, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  inkStroke(ctx, 1.2 * s);
  ctx.fillStyle = 'rgba(42,29,20,0.12)';
  ctx.beginPath();
  ctx.ellipse(x + 1 * s, y - 5.5 * s, 6 * s, 2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (kind === 1 || kind === 7) {
    ctx.fillStyle = kind === 1 ? '#d9789a' : '#f0d36a';
    for (const [dx, dy] of [[-3, -10], [2, -12], [4, -7], [-5, -7], [0, -8]]) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, 1.25 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function limb(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, s: number, color: string, width: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = (width + 1.4) * s;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width * s;
  ctx.stroke();
}

export function drawRaceSpectator(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  const kid = hash(seed + 6.4) > 0.84;
  const sc = kid ? s * 0.7 : s;
  const shirts = ['#f4efe4', '#f0c14a', '#e07a62', '#6f9e78', '#6f8fb8', '#e7a0b4', '#f3efe6', '#d9844a', '#f2d36b'];
  const pantsList = ['#3d5c86', '#6d5344', '#efe6cf', '#3a342e', '#8a4540', '#4f6a58', '#2c3d52'];
  const hairs = ['#3a2a22', '#1c1916', '#c4a06a', '#8a4e2c', '#efe0b0', '#5c4638', '#6b3a28'];
  const skins = ['#f3d2b0', '#e4b48c', '#c98b64', '#f7dcc4', '#d7a07a'];
  const shoes = ['#3a2c24', '#f4efe4', '#2c3138', '#8a4540'];
  const shirt = shirts[Math.floor(hash(seed) * shirts.length) % shirts.length];
  const pants = pantsList[Math.floor(hash(seed + 3.7) * pantsList.length) % pantsList.length];
  const hair = hairs[Math.floor(hash(seed + 1.8) * hairs.length) % hairs.length];
  const skin = skins[Math.floor(hash(seed + 0.7) * skins.length) % skins.length];
  const shoe = shoes[Math.floor(hash(seed + 8.2) * shoes.length) % shoes.length];
  const skirt = !kid && hash(seed + 4.4) > 0.58;
  const longHair = skirt || hash(seed + 2.2) > 0.55;
  const cap = !longHair && hash(seed + 7.3) > 0.62;
  const hat = skirt && hash(seed + 9.4) > 0.7;
  const pose = kid ? (hash(seed + 1.1) > 0.5 ? 1 : 5) : Math.floor(hash(seed + 5.1) * 6);

  ctx.fillStyle = 'rgba(42,29,20,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + 0.7 * sc, 8.4 * sc, 2.1 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  const shoeAt = (sx: number) => {
    ctx.fillStyle = shoe;
    ctx.beginPath();
    ctx.ellipse(sx, y - 0.5 * sc, 3.3 * sc, 1.45 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 0.9 * sc);
    ctx.fillStyle = '#efe6cf';
    ctx.fillRect(sx - 2.2 * sc, y - 1.5 * sc, 4.2 * sc, 0.7 * sc);
  };
  shoeAt(x - 3.1 * sc);
  shoeAt(x + 3.2 * sc);

  if (skirt) {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(x - 3.6 * sc, y - 2 * sc);
    ctx.lineTo(x - 3.3 * sc, y - 14 * sc);
    ctx.lineTo(x - 1.2 * sc, y - 14 * sc);
    ctx.lineTo(x - 1.5 * sc, y - 2 * sc);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 0.9 * sc);
    ctx.beginPath();
    ctx.moveTo(x + 1.5 * sc, y - 2 * sc);
    ctx.lineTo(x + 1.2 * sc, y - 14 * sc);
    ctx.lineTo(x + 3.3 * sc, y - 14 * sc);
    ctx.lineTo(x + 3.6 * sc, y - 2 * sc);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 0.9 * sc);
    ctx.fillStyle = pants;
    ctx.beginPath();
    ctx.moveTo(x - 7.6 * sc, y - 12.5 * sc);
    ctx.quadraticCurveTo(x, y - 10.5 * sc, x + 7.6 * sc, y - 12.5 * sc);
    ctx.lineTo(x + 5.2 * sc, y - 23 * sc);
    ctx.lineTo(x - 5.2 * sc, y - 23 * sc);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 1.2 * sc);
    ctx.strokeStyle = 'rgba(42,29,20,0.35)';
    ctx.lineWidth = 0.8 * sc;
    ctx.beginPath();
    ctx.moveTo(x - 2 * sc, y - 22 * sc);
    ctx.lineTo(x - 3.4 * sc, y - 13 * sc);
    ctx.moveTo(x + 2 * sc, y - 22 * sc);
    ctx.lineTo(x + 3.6 * sc, y - 13 * sc);
    ctx.stroke();
  } else {
    const leg = (dir: number) => {
      ctx.fillStyle = pants;
      ctx.beginPath();
      ctx.moveTo(x + dir * 1.1 * sc, y - 2 * sc);
      ctx.lineTo(x + dir * 0.7 * sc, y - 16 * sc);
      ctx.lineTo(x + dir * 4.5 * sc, y - 16 * sc);
      ctx.lineTo(x + dir * 4.8 * sc, y - 2 * sc);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.1 * sc);
    };
    leg(-1);
    leg(1);
  }

  const shoulder = y - (skirt ? 34 : 32) * sc;
  const hip = y - (skirt ? 22 : 16) * sc;

  const hand = (hx: number, hy: number) => {
    ctx.beginPath();
    ctx.arc(hx, hy, 1.85 * sc, 0, Math.PI * 2);
    ctx.fillStyle = skin;
    ctx.fill();
    inkStroke(ctx, 0.95 * sc);
  };
  const arm = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    limb(ctx, x1, y1, x2, y2, sc, shirt, 4.1);
    limb(ctx, x2, y2, x3, y3, sc, skin, 2.9);
    hand(x3, y3);
  };

  if (pose === 0) {
    arm(x - 5.2 * sc, shoulder + 2 * sc, x - 8.6 * sc, hip - 1 * sc, x - 8.2 * sc, hip + 4 * sc);
  } else if (pose === 2) {
    arm(x - 5.2 * sc, shoulder + 2 * sc, x - 7.8 * sc, shoulder - 7 * sc, x - 8.4 * sc, shoulder - 14 * sc);
  } else if (pose === 1 || pose === 5) {
    arm(x - 5.2 * sc, shoulder + 2 * sc, x - 8.6 * sc, shoulder - 5 * sc, x - 10 * sc, shoulder - 13 * sc);
  } else if (pose === 4) {
    arm(x - 5.2 * sc, shoulder + 2 * sc, x - 8.4 * sc, hip - 2 * sc, x - 7.6 * sc, hip + 3 * sc);
  }

  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.moveTo(x - 6.4 * sc, hip + 1 * sc);
  ctx.quadraticCurveTo(x - 8.2 * sc, (shoulder + hip) / 2, x - 5.6 * sc, shoulder + 1 * sc);
  ctx.lineTo(x + 5.6 * sc, shoulder + 1 * sc);
  ctx.quadraticCurveTo(x + 8.2 * sc, (shoulder + hip) / 2, x + 6.4 * sc, hip + 1 * sc);
  ctx.quadraticCurveTo(x, hip + 3 * sc, x - 6.4 * sc, hip + 1 * sc);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 1.25 * sc);
  ctx.fillStyle = 'rgba(42,29,20,0.1)';
  ctx.beginPath();
  ctx.moveTo(x + 2 * sc, shoulder + 2 * sc);
  ctx.lineTo(x + 6.2 * sc, hip);
  ctx.lineTo(x + 3.2 * sc, hip);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1 * sc;
  ctx.beginPath();
  ctx.moveTo(x - 2.4 * sc, shoulder + 1.2 * sc);
  ctx.quadraticCurveTo(x, shoulder + 3.4 * sc, x + 2.4 * sc, shoulder + 1.2 * sc);
  ctx.stroke();
  if (!skirt && hash(seed + 11) > 0.5) {
    ctx.fillStyle = '#efe6cf';
    ctx.fillRect(x - 5.6 * sc, hip - 1.2 * sc, 11.2 * sc, 1.3 * sc);
  }

  ctx.fillStyle = skin;
  ctx.fillRect(x - 1.6 * sc, shoulder - 3.2 * sc, 3.2 * sc, 4 * sc);

  if (pose === 0) {
    arm(x + 5.2 * sc, shoulder + 2 * sc, x + 8.2 * sc, shoulder - 3 * sc, x + 9.4 * sc, shoulder - 12 * sc);
  } else if (pose === 1) {
    arm(x + 5.2 * sc, shoulder + 2 * sc, x + 8.6 * sc, shoulder - 5 * sc, x + 10 * sc, shoulder - 13 * sc);
  } else if (pose === 2) {
    ctx.strokeStyle = '#6b4a32';
    ctx.lineWidth = 1.35 * sc;
    ctx.beginPath();
    ctx.moveTo(x - 8.4 * sc, shoulder - 6 * sc);
    ctx.lineTo(x - 8.4 * sc, shoulder - 24 * sc);
    ctx.stroke();
    const italian = hash(seed + 9) > 0.45;
    const stripes = italian ? ['#3d8f4a', '#f4efe4', '#d4544a'] : ['#2f5f9a', '#f4efe4', '#d4544a'];
    stripes.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(x - 8.4 * sc + i * 3.7 * sc, shoulder - 24 * sc, 3.7 * sc, 7.2 * sc);
    });
    inkRect(ctx, x - 8.4 * sc, shoulder - 24 * sc, 11.1 * sc, 7.2 * sc, 1 * sc);
    hand(x - 8.4 * sc, shoulder - 14.2 * sc);
    arm(x + 5.2 * sc, shoulder + 2 * sc, x + 8.2 * sc, hip - 1 * sc, x + 8.6 * sc, hip + 3.5 * sc);
  } else if (pose === 3) {
    limb(ctx, x - 5.2 * sc, shoulder + 2 * sc, x - 1.5 * sc, shoulder - 6 * sc, sc, shirt, 3.1);
    limb(ctx, x - 1.5 * sc, shoulder - 6 * sc, x + 1.2 * sc, shoulder - 9 * sc, sc, skin, 2.4);
    limb(ctx, x + 5.2 * sc, shoulder + 2 * sc, x + 6.4 * sc, shoulder - 6 * sc, sc, shirt, 3.1);
    limb(ctx, x + 6.4 * sc, shoulder - 6 * sc, x + 7.2 * sc, shoulder - 9 * sc, sc, skin, 2.4);
    ctx.fillStyle = '#2c3138';
    ctx.fillRect(x - 0.4 * sc, shoulder - 15.4 * sc, 9.2 * sc, 6.4 * sc);
    inkRect(ctx, x - 0.4 * sc, shoulder - 15.4 * sc, 9.2 * sc, 6.4 * sc, 1 * sc);
    ctx.fillStyle = '#8ebfd4';
    ctx.beginPath();
    ctx.arc(x + 4.2 * sc, shoulder - 12.2 * sc, 2.2 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9dde2';
    ctx.fillRect(x + 6.2 * sc, shoulder - 16.6 * sc, 2 * sc, 1.4 * sc);
    hand(x + 0.8 * sc, shoulder - 9.2 * sc);
    hand(x + 7.4 * sc, shoulder - 9.4 * sc);
  } else if (pose === 4) {
    arm(x + 5.2 * sc, shoulder + 2 * sc, x + 7.4 * sc, shoulder - 8 * sc, x + 6.2 * sc, shoulder - 16 * sc);
    ctx.fillStyle = '#e7a0b4';
    ctx.beginPath();
    ctx.moveTo(x + 0.2 * sc, shoulder - 24 * sc);
    ctx.lineTo(x + 3.2 * sc, shoulder - 26 * sc);
    ctx.lineTo(x + 5.2 * sc, shoulder - 23.2 * sc);
    ctx.lineTo(x + 8.4 * sc, shoulder - 26 * sc);
    ctx.lineTo(x + 13.2 * sc, shoulder - 24 * sc);
    ctx.lineTo(x + 12.2 * sc, shoulder - 20 * sc);
    ctx.lineTo(x + 11.2 * sc, shoulder - 11 * sc);
    ctx.lineTo(x + 2.2 * sc, shoulder - 11 * sc);
    ctx.lineTo(x + 1.2 * sc, shoulder - 20 * sc);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 1.05 * sc);
    ctx.fillStyle = '#f4efe4';
    ctx.fillRect(x + 4.4 * sc, shoulder - 18.5 * sc, 5.2 * sc, 1.5 * sc);
    hand(x + 6.2 * sc, shoulder - 16.2 * sc);
  } else {
    arm(x + 5.2 * sc, shoulder + 2 * sc, x + 8.6 * sc, shoulder - 5 * sc, x + 10 * sc, shoulder - 13 * sc);
  }

  const headY = shoulder - 8 * sc;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(x - 4.3 * sc, headY + 0.4 * sc, 1.2 * sc, 1.6 * sc, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 4.3 * sc, headY + 0.4 * sc, 1.2 * sc, 1.6 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(x, headY - 0.8 * sc, 5.4 * sc, 5.7 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  if (longHair) {
    ctx.beginPath();
    ctx.ellipse(x - 4.5 * sc, headY + 3.2 * sc, 2.1 * sc, 5.2 * sc, 0.12, 0, Math.PI * 2);
    ctx.ellipse(x + 4.5 * sc, headY + 3.2 * sc, 2.1 * sc, 5.2 * sc, -0.12, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 0.9 * sc);
  }
  ctx.beginPath();
  ctx.ellipse(x, headY + 0.5 * sc, 4.3 * sc, 4.6 * sc, 0, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  inkStroke(ctx, 1.15 * sc);

  if (!cap && !hat) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(x, headY - 1.7 * sc, 4.4 * sc, 2.8 * sc, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    if (hash(seed + 12) > 0.5) {
      ctx.beginPath();
      ctx.moveTo(x - 3.6 * sc, headY - 1.2 * sc);
      ctx.quadraticCurveTo(x - 1 * sc, headY - 3.4 * sc, x + 1.5 * sc, headY - 1.4 * sc);
      ctx.fill();
    }
  } else if (cap) {
    ctx.fillStyle = hash(seed + 13) > 0.5 ? '#3d6ea8' : '#e07a62';
    ctx.beginPath();
    ctx.ellipse(x, headY - 2.4 * sc, 4.8 * sc, 2.6 * sc, 0, Math.PI, 0);
    ctx.fill();
    inkStroke(ctx, 1 * sc);
    ctx.beginPath();
    ctx.rect(x + 0.4 * sc, headY - 2.5 * sc, 5 * sc, 1.3 * sc);
    ctx.fill();
    inkStroke(ctx, 0.8 * sc);
  } else {
    ctx.fillStyle = '#efe0b0';
    ctx.beginPath();
    ctx.ellipse(x, headY - 1.6 * sc, 6.4 * sc, 1.7 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 0.95 * sc);
    ctx.fillStyle = '#e7a0b4';
    ctx.fillRect(x - 3.2 * sc, headY - 3.4 * sc, 6.4 * sc, 1.5 * sc);
  }

  if (sc >= 0.95) {
    ctx.fillStyle = '#f7f1e6';
    ctx.beginPath();
    ctx.ellipse(x - 1.55 * sc, headY + 0.15 * sc, 1.15 * sc, 1.25 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 1.6 * sc, headY + 0.15 * sc, 1.15 * sc, 1.25 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.ink;
    ctx.beginPath();
    ctx.arc(x - 1.4 * sc, headY + 0.25 * sc, 0.55 * sc, 0, Math.PI * 2);
    ctx.arc(x + 1.75 * sc, headY + 0.25 * sc, 0.55 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hair;
    ctx.lineWidth = 0.8 * sc;
    ctx.beginPath();
    ctx.moveTo(x - 2.5 * sc, headY - 1.3 * sc);
    ctx.lineTo(x - 0.6 * sc, headY - 1.5 * sc);
    ctx.moveTo(x + 0.7 * sc, headY - 1.5 * sc);
    ctx.lineTo(x + 2.6 * sc, headY - 1.3 * sc);
    ctx.stroke();
    ctx.fillStyle = 'rgba(196,110,96,0.45)';
    ctx.beginPath();
    ctx.ellipse(x - 2.6 * sc, headY + 1.7 * sc, 1.1 * sc, 0.6 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 2.6 * sc, headY + 1.7 * sc, 1.1 * sc, 0.6 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    if (pose === 1 || pose === 5) {
      ctx.fillStyle = '#8a3d3d';
      ctx.beginPath();
      ctx.ellipse(x, headY + 2.3 * sc, 1.3 * sc, 1 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, headY + 1.7 * sc, 1.7 * sc, 0.25, Math.PI - 0.25);
      inkStroke(ctx, 0.9 * sc);
    }
  }
}

function hillTown(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  const count = 4 + Math.floor(hash(seed) * 3);
  for (let k = 0; k < count; k++) {
    const hx = x + (k - count / 2) * 9 * s;
    const hy = y + Math.abs(k - count / 2) * 1.6 * s + 2 * s;
    house(ctx, hx, hy, s * 0.42, Math.floor(hash(seed + k) * 8), 1);
  }
  const tx = x + (hash(seed + 9) - 0.5) * 10 * s;
  ctx.beginPath();
  ctx.rect(tx - 2.6 * s, y - 24 * s, 5.2 * s, 26 * s);
  ctx.fillStyle = P.walls[1];
  ctx.fill();
  inkStroke(ctx, 1);
  ctx.beginPath();
  ctx.moveTo(tx - 3.4 * s, y - 24 * s);
  ctx.lineTo(tx, y - 29 * s);
  ctx.lineTo(tx + 3.4 * s, y - 24 * s);
  ctx.closePath();
  ctx.fillStyle = P.roof;
  ctx.fill();
  inkStroke(ctx, 1);
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const parts: [number, number, number, number][] = [
    [x, y, 26 * s, 12 * s],
    [x + 22 * s, y + 2 * s, 20 * s, 10 * s],
    [x - 22 * s, y + 3 * s, 18 * s, 8 * s],
    [x + 6 * s, y - 8 * s, 16 * s, 11 * s],
  ];
  blobs(ctx, parts);
  inkStroke(ctx, 3.2);
  blobs(ctx, parts);
  ctx.fillStyle = P.cloud;
  ctx.fill();
  blobs(ctx, [[x + 2 * s, y + 7 * s, 40 * s, 4 * s]]);
  ctx.fillStyle = P.cloudShade;
  ctx.fill();
}

function drawSky(fr: CourseFrame, horizon: number, k: number) {
  const { ctx, w, h, scroll } = fr;
  const g = ctx.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, P.skyTop);
  g.addColorStop(0.55, P.skyMid);
  g.addColorStop(1, P.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const sx = w * 0.8;
  const sy = horizon * 0.3;
  ctx.beginPath();
  ctx.arc(sx, sy, 46 * k, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(243,226,174,0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx, sy, 30 * k, 0, Math.PI * 2);
  ctx.fillStyle = P.sun;
  ctx.fill();
  inkStroke(ctx, 2);

  forTiles(scroll, 0.04, 460 * k, w, 120 * k, (i, x) => {
    if (hash(i * 5.1) < 0.25) return;
    const cy = horizon * (0.14 + hash(i * 2.7) * 0.28);
    cloud(ctx, x + hash(i * 9.3) * 200 * k, cy, (0.8 + hash(i * 4.4) * 0.5) * k);
  });
}

function roadBase(type: RoadType): string {
  return type === 'asphalt' ? P.asphalt : type === 'gravel' ? P.gravel : type === 'cobble' ? P.cobble : P.dirt;
}

function roadMixAt(fr: CourseFrame, screenX: number): SurfaceMix<RoadType> {
  if (fr.surfaceAtX) return sampledSurfaceMix(screenX, ROAD_BLEND_PX, fr.surfaceAtX);
  return periodicSurfaceMix(fr.scroll + screenX, ROAD_SEGMENT, ROAD_BLEND_PX, (seg) => roadTypeAt(seg * ROAD_SEGMENT));
}

function drawRoadBody(fr: CourseFrame) {
  const { ctx, w, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;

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
    const mix = roadMixAt(fr, x + step * 0.5);
    const x1 = Math.min(w + 2, x + step);
    ctx.beginPath();
    ctx.moveTo(x, top(x));
    ctx.lineTo(x1, top(x1));
    ctx.lineTo(x1, bot(x1));
    ctx.lineTo(x, bot(x));
    ctx.closePath();
    ctx.fillStyle = mixHex(roadBase(mix.from), roadBase(mix.to), mix.t);
    ctx.fill();
  }

  const texStep = 28;
  for (let x = -2; x < w + 2; x += texStep) {
    const mix = roadMixAt(fr, x + texStep * 0.5);
    const x1 = Math.min(w + 2, x + texStep);
    const fromW = mixWeight(mix, mix.from);
    const toW = mix.from === mix.to ? 0 : mixWeight(mix, mix.to);
    if (fromW > 0.02) {
      ctx.globalAlpha = fromW;
      drawRoadTexture(fr, mix.from, x, x1);
    }
    if (toW > 0.02) {
      ctx.globalAlpha = toW;
      drawRoadTexture(fr, mix.to, x, x1);
    }
    ctx.globalAlpha = 1;
  }

  const yAt = (x: number, t: number) => roadYAt(x) + (t - 0.5) * roadH;
  let markStart: number | null = null;
  const flushMarks = (x1: number) => {
    if (markStart == null) return;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = P.cream;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(markStart, yAt(markStart, 0.05));
    ctx.lineTo(x1, yAt(x1, 0.05));
    ctx.moveTo(markStart, yAt(markStart, 0.95));
    ctx.lineTo(x1, yAt(x1, 0.95));
    ctx.stroke();
    ctx.strokeStyle = P.dash;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([26, 20]);
    ctx.lineDashOffset = fr.scroll;
    ctx.beginPath();
    ctx.moveTo(markStart, yAt(markStart, 0.5));
    ctx.lineTo(x1, yAt(x1, 0.5));
    ctx.stroke();
    ctx.setLineDash([]);
    markStart = null;
  };
  for (let x = 0; x <= w; x += 8) {
    const asphalt = mixWeight(roadMixAt(fr, x), 'asphalt') > 0.55;
    if (asphalt && markStart == null) markStart = x;
    if (!asphalt) flushMarks(x);
  }
  flushMarks(w);
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(0, top(0));
  ctx.lineTo(w, top(w));
  inkStroke(ctx, 3);
  ctx.beginPath();
  ctx.moveTo(0, bot(0));
  ctx.lineTo(w, bot(w));
  inkStroke(ctx, 3);
}

function drawRoadTexture(fr: CourseFrame, type: RoadType, x0: number, x1: number) {
  const { ctx, scroll, roadYAt, roadH } = fr;
  const yAt = (x: number, t: number) => roadYAt(x) + (t - 0.5) * roadH;
  const alpha = ctx.globalAlpha;

  if (type === 'asphalt') {
    ctx.fillStyle = P.asphaltDark;
    for (let i = Math.floor((x0 + scroll) / 38); i <= Math.floor((x1 + scroll) / 38); i++) {
      const x = i * 38 - scroll;
      for (let k = 0; k < 4; k++) {
        const t = hash(i * 4.1 + k * 7.7);
        ctx.fillRect(x + hash(i + k * 3.3) * 34, yAt(x, t), 2.5, 1.6);
      }
    }
    return;
  }

  if (type === 'gravel' || type === 'dirt') {
    const dark = type === 'gravel' ? P.gravelDark : P.dirtDark;
    ctx.strokeStyle = dark;
    ctx.globalAlpha = alpha * 0.55;
    ctx.lineWidth = roadH * 0.09;
    ctx.beginPath();
    for (const t of [0.3, 0.7]) {
      ctx.moveTo(x0, yAt(x0, t));
      ctx.lineTo(x1, yAt(x1, t));
    }
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = dark;
    const step = 22;
    const first = Math.floor((x0 + scroll) / step);
    const last = Math.floor((x1 + scroll) / step);
    for (let i = first; i <= last; i++) {
      for (let k = 0; k < 3; k++) {
        const x = i * step - scroll + hash(i * 3.7 + k) * step;
        const t = 0.06 + hash(i * 1.3 + k * 5.1) * 0.88;
        const r = type === 'gravel' ? 1.3 + hash(i + k) * 1.4 : 2 + hash(i + k) * 2.5;
        ctx.beginPath();
        ctx.ellipse(x, yAt(x, t), r * 1.4, r, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (type === 'dirt') {
      ctx.strokeStyle = 'rgba(42,29,20,0.25)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = first; i <= last; i += 3) {
        const x = i * step - scroll;
        const t = 0.15 + hash(i * 8.1) * 0.7;
        ctx.moveTo(x, yAt(x, t));
        ctx.quadraticCurveTo(x + 18, yAt(x, t) - 3, x + 40, yAt(x + 40, t + 0.02));
      }
      ctx.stroke();
    }
    return;
  }

  const sw = 15;
  const rows = Math.max(10, Math.round(roadH / 10));
  const sh = roadH / rows;
  const first = Math.floor((x0 + scroll) / sw) - 1;
  const last = Math.floor((x1 + scroll) / sw) + 1;
  ctx.beginPath();
  const light = new Path2D();
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * sw * 0.5;
    for (let i = first; i <= last; i++) {
      const x = i * sw - scroll + shift;
      const y = yAt(x, r / rows);
      const j = hash(i * 2.3 + r * 11.1);
      const cw = sw - 2.5 - j * 2;
      const ch = sh - 2 - hash(i * 5.1 + r * 3.7) * 1.5;
      ctx.roundRect(x + 1.2 + j, y + 1, cw, ch, Math.min(cw, ch) * 0.45);
      if (j > 0.72) light.roundRect(x + 2.2 + j, y + 1.8, cw - 2.5, ch - 3, Math.min(cw, ch) * 0.35);
    }
  }
  ctx.fillStyle = P.cobbleDark;
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(42,29,20,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(239,228,196,0.3)';
  ctx.fill(light);
}

/** Háttér: ég, dombrétegek, út menti fasor, maga az út. A versenyzők előtt kell hívni. */
export function drawCourseBackground(fr: CourseFrame) {
  const { ctx, w, h, scroll, roadYAt, roadH } = fr;
  const k = Math.max(0.75, Math.min(1.35, h / 760));
  const roadTopAt = (x: number) => roadYAt(x) - roadH * 0.5;
  const horizon = Math.min(roadTopAt(0), roadTopAt(w));
  const lowest = Math.max(roadTopAt(0), roadTopAt(w)) + 4;

  drawSky(fr, horizon, k);

  const far: HillLayer = {
    f: 0.08, base: horizon * 0.6, amp: horizon * 0.22, seed: 1.3,
    fill: P.far, fields: P.farFields, tile: 240 * k, band: 12 * k, line: 1.6, ink: 'rgba(42,29,20,0.6)',
  };
  setCoursePaintLayer('far');
  drawHillLayer(fr, far, lowest, (wx, sx, _gy, i) => {
    const r = hash(i * 1.37);
    const pick = layoutPick(r, [
      { id: 'hillTown', weight: 0.14 },
      { id: 'cypress', weight: 0.24 },
      { id: 'empty', weight: 0.62 },
    ]);
    ctx.save();
    ctx.globalAlpha = 0.5;
    if (pick === 'hillTown') hillTown(ctx, sx + 60 * k, ridge(far, wx + 60 * k), layoutScale('hillTown', 1.45 * k), i);
    else if (pick === 'cypress') {
      for (let c = 0; c < 3; c++) {
        const cx = sx + (30 + c * 9) * k;
        cypress(ctx, cx, ridge(far, wx + (30 + c * 9) * k) + 2, layoutScale('cypress', 0.92 * k), 1);
      }
    }
    ctx.restore();
  });

  const mid: HillLayer = {
    f: 0.2, base: horizon * 0.78, amp: horizon * 0.15, seed: 4.2,
    fill: P.mid, fields: P.midFields, tile: 210 * k, band: 16 * k, line: 2, ink: P.ink,
  };
  setCoursePaintLayer('mid');
  drawHillLayer(fr, mid, lowest, (wx, sx, _gy, i) => {
    const r = hash(i * 2.11 + 0.5);
    const at = (dx: number) => ridge(mid, wx + dx * k) + 3;
    const pick = layoutPick(r, [
      { id: 'house', weight: 0.14 },
      { id: 'bridge', weight: 0.12 },
      { id: 'vineyard', weight: 0.12 },
      { id: 'cypress', weight: 0.12 },
      { id: 'stream', weight: 0.1 },
      { id: 'hay', weight: 0.08 },
      { id: 'empty', weight: 0.32 },
    ]);
    if (pick === 'house') house(ctx, sx + 80 * k, at(80), 1.28 * k, i, 1.4);
    else if (pick === 'bridge') stoneBridge(ctx, sx + 90 * k, at(90) + 10 * k, layoutScale('bridge', 1.45 * k));
    else if (pick === 'vineyard') vineyard(ctx, sx + 36 * k, at(50) + 16 * k, layoutScale('vineyard', 1.2 * k), 2);
    else if (pick === 'cypress') {
      for (let c = 0; c < 4; c++) cypress(ctx, sx + (40 + c * 14) * k, at(40 + c * 14) + c * 2.2 * k, layoutScale('cypress', 1.08 * k), 1.3);
    } else if (pick === 'stream') {
      smallStream(ctx, sx + 30 * k, at(40) + 12 * k, layoutScale('stream', 1.15 * k), 120 * k);
      hayBale(ctx, sx + 72 * k, at(72) + 14 * k, layoutScale('hay', 1.25 * k));
    } else if (pick === 'hay') {
      hayBale(ctx, sx + 72 * k, at(72) + 14 * k, layoutScale('hay', 1.25 * k));
    }
  });

  const near: HillLayer = {
    f: 0.4, base: horizon * 0.92, amp: horizon * 0.1, seed: 7.7,
    fill: P.near, fields: P.nearFields, tile: 300 * k, band: 22 * k, line: 2.4, ink: P.ink,
  };
  setCoursePaintLayer('near');
  drawHillLayer(fr, near, lowest, (wx, sx, _gy, i) => {
    const r = hash(i * 3.33 + 0.9);
    const at = (dx: number) => ridge(near, wx + dx * k) + 4;
    const pick = layoutPick(r, [
      { id: 'house', weight: 0.18 },
      { id: 'bridge', weight: 0.14 },
      { id: 'vineyard', weight: 0.14 },
      { id: 'pine', weight: 0.14 },
      { id: 'stream', weight: 0.12 },
      { id: 'empty', weight: 0.28 },
    ]);
    if (pick === 'house') {
      house(ctx, sx + 108 * k, at(108), 1.12 * k, i + 3, 1.8);
      cypress(ctx, sx + 62 * k, at(62), layoutScale('cypress', 0.98 * k), 1.6);
    } else if (pick === 'bridge') {
      stoneBridge(ctx, sx + 110 * k, at(110) + 8 * k, layoutScale('bridge', 1.02 * k));
    } else if (pick === 'vineyard') {
      vineyard(ctx, sx + 40 * k, at(70) + 18 * k, layoutScale('vineyard', 0.78 * k), 3);
    } else if (pick === 'pine') {
      umbrellaPine(ctx, sx + 90 * k, at(90), layoutScale('pine', 0.98 * k), 1.6);
      oliveTree(ctx, sx + 190 * k, at(190), layoutScale('olive', 0.98 * k));
    } else if (pick === 'stream') {
      smallStream(ctx, sx + 24 * k, at(40) + 14 * k, layoutScale('stream', 0.74 * k), 150 * k);
    }
  });

  drawRoadside(fr, k);
  drawRoadBody(fr);
  drawRoadsideSpectators(fr, k);
}

function drawRoadside(fr: CourseFrame, k: number) {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const stripH = 16 * k;
  ctx.beginPath();
  ctx.moveTo(-5, top(-5) - stripH);
  ctx.lineTo(w + 5, top(w + 5) - stripH);
  ctx.lineTo(w + 5, top(w + 5) + 2);
  ctx.lineTo(-5, top(-5) + 2);
  ctx.closePath();
  ctx.fillStyle = P.verge;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-5, top(-5) - stripH);
  ctx.lineTo(w + 5, top(w + 5) - stripH);
  inkStroke(ctx, 1.6, P.inkSoft);

  const f = 0.92;
  beginCoursePropLayer('roadside');
  forTiles(scroll, f, 360 * k, w, 240 * k, (i, sx) => {
    const r = hash(i * 4.77 + 2.2);
    const x = sx + hash(i * 1.9) * 60 * k;
    const y = top(x) - stripH * 0.35;
    const pick = layoutPick(r, [
      { id: 'wall', weight: 0.28 },
      { id: 'cypress', weight: 0.24 },
      { id: 'pine', weight: 0.14 },
      { id: 'house', weight: 0.12 },
      { id: 'car', weight: 0.12 },
      { id: 'spectator', weight: 0.1 },
    ]);
    const propSize = pick === 'house' ? 92 * k : pick === 'pine' ? 74 * k : pick === 'cypress' ? 68 * k : pick === 'car' ? 39 * k : pick === 'spectator' ? 42 * k : 12 * k;
    queueCourseProp(propSize, () => {
    if (pick === 'wall') {
      const len = 110 * k;
      if (!layoutPropFits(x, y - 11 * k, len, 11 * k)) return;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (top(x + len) - top(x)));
      ctx.lineTo(x + len, y + (top(x + len) - top(x)) - 11 * k);
      ctx.lineTo(x, y - 11 * k);
      ctx.closePath();
      ctx.fillStyle = P.stone;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(42,29,20,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let s = 0; s < len; s += 12 * k) {
        const yy = y + (top(x + s) - top(x));
        ctx.moveTo(x + s, yy);
        ctx.lineTo(x + s, yy - 5.5 * k);
        ctx.moveTo(x + s + 6 * k, yy - 5.5 * k);
        ctx.lineTo(x + s + 6 * k, yy - 11 * k);
        ctx.moveTo(x + s, yy - 5.5 * k);
        ctx.lineTo(x + s + 12 * k, yy - 5.5 * k);
      }
      ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (top(x + len) - top(x)));
      ctx.lineTo(x + len, y + (top(x + len) - top(x)) - 11 * k);
      ctx.lineTo(x, y - 11 * k);
      ctx.closePath();
      inkStroke(ctx, 1.6);
      markCourseProp(x, y - 11 * k, len, 11 * k);
    } else if (pick === 'cypress') {
      cypress(ctx, x, y + 2, layoutScale('cypress', (1.45 + hash(i * 6.1) * 0.5) * 1.5 * k), 2);
      if (hash(i * 8.4) > 0.4) cypress(ctx, x + 32 * k, y + 2, layoutScale('cypress', (1.2 + hash(i * 2.9) * 0.4) * 1.5 * k), 2);
    } else if (pick === 'pine') {
      umbrellaPine(ctx, x, y + 2, layoutScale('pine', 1.35 * 1.5 * k), 2);
    } else if (pick === 'house') {
      const houseY = (hx: number, lift: number) => top(hx) - stripH * 0.35 + lift;
      house(ctx, x + 110 * k, houseY(x + 110 * k, 1), 1.78 * 1.5 * k, i + 1, 2);
      house(ctx, x + 268 * k, houseY(x + 268 * k, 2), 1.42 * 1.5 * k, i + 4, 1.7);
      cypress(ctx, x + 8 * k, houseY(x + 8 * k, 2), layoutScale('cypress', 1.35 * 1.5 * k), 1.8);
    } else if (pick === 'car') {
      vintageCar(ctx, x + 48 * k, y + 8 * k, 1.08 * k, i);
    }
    });
  });
  flushCoursePropLayer();
}

function drawRoadsideSpectators(fr: CourseFrame, k: number) {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const stripH = 16 * k;
  beginCoursePropLayer('roadside');
  forTiles(scroll, 0.92, 360 * k, w, 240 * k, (i, sx) => {
    const r = hash(i * 4.77 + 2.2);
    const pick = layoutPick(r, [
      { id: 'wall', weight: 0.28 },
      { id: 'cypress', weight: 0.24 },
      { id: 'pine', weight: 0.14 },
      { id: 'house', weight: 0.12 },
      { id: 'car', weight: 0.12 },
      { id: 'spectator', weight: 0.1 },
    ]);
    if (pick !== 'spectator') return;
    const x = sx + hash(i * 1.9) * 60 * k;
    const y = top(x) - stripH * 0.35;
    queueCourseProp(42 * k, () => {
      setCoursePaintLayer('roadside');
      drawTuscanSpectator(ctx, x + 36 * k, y + 6 * k, 1.05 * k, i, Number.POSITIVE_INFINITY, { roadTop: top(x), roadBot: bot(x) });
    });
  });
  flushCoursePropLayer();
}

/** Előtér: az út alatti sáv és a közeli fák. A versenyzők után kell hívni. */
export function drawCourseForeground(fr: CourseFrame) {
  const { ctx, w, h, scroll, roadYAt, roadH } = fr;
  const k = Math.max(0.75, Math.min(1.35, h / 760));
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;

  ctx.beginPath();
  ctx.moveTo(-5, bot(-5) + 1.5);
  ctx.lineTo(w + 5, bot(w + 5) + 1.5);
  ctx.lineTo(w + 5, h + 5);
  ctx.lineTo(-5, h + 5);
  ctx.closePath();
  ctx.fillStyle = P.verge;
  ctx.fill();

  const stripe = 90 * k;
  ctx.fillStyle = P.vergeDark;
  forTiles(scroll, 1.2, stripe * 2, w, stripe * 2, (_i, sx) => {
    ctx.beginPath();
    ctx.moveTo(sx, bot(sx) + 10 * k);
    ctx.lineTo(sx + stripe, bot(sx + stripe) + 10 * k);
    ctx.lineTo(sx + stripe - 60 * k, h + 5);
    ctx.lineTo(sx - 60 * k, h + 5);
    ctx.closePath();
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  forTiles(scroll, 1.2, 46 * k, w, 60 * k, (i, sx) => {
    const x = sx + hash(i * 3.9) * 30 * k;
    const y = bot(x) + (14 + hash(i * 7.1) * Math.max(10, h - bot(x) - 24)) ;
    ctx.beginPath();
    ctx.moveTo(x - 4 * k, y);
    ctx.lineTo(x - 2 * k, y - 8 * k);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 1 * k, y - 10 * k);
    ctx.moveTo(x + 4 * k, y);
    ctx.lineTo(x + 5 * k, y - 7 * k);
    inkStroke(ctx, 1.6, '#55552a');
    const r = hash(i * 9.7);
    setCoursePaintLayer('flowers');
    if (layoutAppearAbove('poppy', r, 0.28)) {
      const poppyS = layoutCappedScale('poppy', 1, layoutCanvasCap(y, 16, 8 * k));
      if (!layoutPropFits(x - 4 * k, y - 16 * k * poppyS, 12 * k, 16 * k * poppyS)) return;
      ctx.beginPath();
      ctx.arc(x + 1 * k, y - 11 * k * poppyS, 3 * k * poppyS, 0, Math.PI * 2);
      ctx.fillStyle = P.poppy;
      ctx.fill();
      inkStroke(ctx, 1);
      markCourseProp(x - 4 * k, y - 16 * k * poppyS, 12 * k, 16 * k * poppyS);
    } else if (layoutAppearAbove('sunflower', r, 0.12)) {
      const flowerS = layoutCappedScale('sunflower', 1, layoutCanvasCap(y, 34, 8 * k));
      if (!layoutPropFits(x, y - 34 * k * flowerS, 16 * k, 34 * k * flowerS)) return;
      ctx.beginPath();
      ctx.moveTo(x + 8 * k, y);
      ctx.lineTo(x + 8 * k, y - 24 * k * flowerS);
      inkStroke(ctx, 2, '#5d6a33');
      ctx.beginPath();
      ctx.arc(x + 8 * k, y - 26 * k * flowerS, 5.5 * k * flowerS, 0, Math.PI * 2);
      ctx.fillStyle = P.sunflower;
      ctx.fill();
      inkStroke(ctx, 1.2);
      ctx.beginPath();
      ctx.arc(x + 8 * k, y - 26 * k * flowerS, 2.2 * k * flowerS, 0, Math.PI * 2);
      ctx.fillStyle = P.trunk;
      ctx.fill();
      markCourseProp(x, y - 34 * k * flowerS, 16 * k, 34 * k * flowerS);
    }
  });

  ctx.beginPath();
  ctx.moveTo(-5, bot(-5) + 1.5);
  ctx.lineTo(w + 5, bot(w + 5) + 1.5);
  inkStroke(ctx, 3);

  setCoursePaintLayer('frontTrees');
  forTiles(scroll, 1.55, 760 * k, w, 300 * k, (i, sx) => {
    const r = hash(i * 12.7 + 0.3);
    const pick = layoutPick(r, [
      { id: 'pine', weight: 0.2 },
      { id: 'cypress', weight: 0.22 },
      { id: 'empty', weight: 0.58 },
    ]);
    if (!pick || pick === 'empty') return;
    const x = sx + hash(i * 5.3) * 300 * k;
    const base = h + 36 * k;
    if (pick === 'pine') umbrellaPine(ctx, x, base, layoutCappedScale('pine', 2.35 * k, layoutCanvasCap(base, 56, 8 * k)), 3);
    else cypress(ctx, x, base, layoutCappedScale('cypress', 2.25 * k, layoutCanvasCap(base, 64, 8 * k)), 3);
  });

  const verge = Math.max(28, h - bot(w * 0.5));
  const crowdFit = Math.max(1.05 * k, (verge - 4 * k) / 42);
  const nearS = Math.min(1.62 * 3 * k, Math.max(1.02 * 3 * k, ((verge - 10) / 60) * 3));
  beginCoursePropLayer('bushes');
  forTiles(scroll, 1.35, 120 * k, w, 40 * k, (i, sx) => {
    if (layoutSkip('bush', hash(i * 6.6), 0.28)) return;
    const bushY = Math.min(h - 2 * k, bot(sx) + verge * 0.78);
    const bushCap = layoutCanvasCap(bushY, 36, 8 * k);
    queueCourseProp(18 * 1.7 * k, () => tuscanBush(ctx, sx + 20 * k, bushY, 1.7 * k, i, bushCap));
  });
  flushCoursePropLayer();
  beginCoursePropLayer('crowd');
  forTiles(scroll, 1.28, 640 * k, w, 260 * k, (i, sx) => {
    if (layoutSkip('spectator', hash(i * 4.2), 0.28)) return;
    const foot = Math.min(h - 4 * k, bot(sx) + verge - 4 * k);
    const crowdCap = Math.max(crowdFit, (foot - 8 * k) / 40);
    queueCourseProp(40 * nearS, () => {
      setCoursePaintLayer('crowd');
      drawTuscanSpectator(ctx, sx + 40 * nearS, foot, nearS, i, crowdCap);
    });
  });
  setCoursePaintLayer('frontCars');
  forTiles(scroll, 1.2, 620 * k, w, 100 * k, (i, sx) => {
    if (layoutSkip('car', hash(i * 3.8), 0.42)) return;
    const prevCar = Math.min(2.15 * k, Math.max(1.15 * k, (verge - 8 * k) / 36));
    const vergeFit = Math.max(1.05 * k, (verge - 4 * k) / 36);
    const carY = Math.min(h - 4 * k, bot(sx) + verge - 4 * k);
    const carFit = Math.max(vergeFit, (carY - 8 * k) / 36);
    const carBase = Math.min(prevCar * 2, vergeFit);
    queueCourseProp(36 * carBase, () => {
      setCoursePaintLayer('frontCars');
      vintageCar(ctx, sx + 70 * k, carY, carBase, i + 2, carFit);
    });
  });
  flushCoursePropLayer();

  const vg = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(90,60,30,0)');
  vg.addColorStop(1, 'rgba(90,60,30,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}
