/**
 * Milano–Sanremo hangulatú tengerparti elemek: szigetek, öblök, sziklák,
 * hajók, alagutak, kávézók, pálmák, bokrok és robogók.
 */

import type { CourseFrame } from './tuscanCourse';
import { courseAssetSet, drawCourseAsset, pickCourseAsset } from './courseAssets';
import { beginCoursePropLayer, flushCoursePropLayer, layoutCanvasCap, layoutCappedScale, layoutPick, layoutPickVariant, layoutPropFits, layoutScale, layoutSkip, markCourseProp, queueCourseProp, setCoursePaintLayer } from './courseLayout';

export type CoastPalette = {
  ink: string;
  inkSoft: string;
  trunk: string;
  leaf: string;
  leafShade: string;
  wall: string;
  wallShade: string;
  roof: string;
  roofShade: string;
};

const INK = '#2a1d14';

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

function ink(ctx: CanvasRenderingContext2D, width: number, color = INK) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function speck(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, color: string) {
  ctx.fillStyle = color;
  const n = Math.max(6, Math.floor((w * h) / 28));
  for (let i = 0; i < n; i++) {
    const px = x + hash(seed + i * 1.7) * w;
    const py = y + hash(seed + i * 2.9) * h;
    ctx.fillRect(px, py, 1.1, 1.1);
  }
}

function foam(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(239, 244, 236, 0.88)';
  ctx.fill();
  ink(ctx, 1.2, 'rgba(42,29,20,0.45)');
}

export function coastPalm(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, P: CoastPalette, variant = 0, tuned = true, cap = Number.POSITIVE_INFINITY) {
  if (tuned) {
    const picked = layoutPickVariant('palm', 3, variant);
    if (!picked) return;
    s = Number.isFinite(cap) ? layoutCappedScale(picked, s, cap) : layoutScale(picked, s);
    variant = (Number(picked.slice(4)) || 1) - 1;
  }
  if (drawCourseAsset(ctx, `coast-palma-${(Math.abs(variant) % 3) + 1}`, x, y, s, 78)) return;
  const lean = variant % 3 === 0 ? 8 : variant % 3 === 1 ? -6 : 3;
  const tall = variant % 3 === 2 ? 54 : 64;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 0.7 * s, y - tall * 0.45 * s, x + lean * s, y - tall * s);
  ink(ctx, 5.2 * s, P.trunk);
  ctx.beginPath();
  ctx.moveTo(x + 1.2 * s, y - 3 * s);
  ctx.quadraticCurveTo(x + lean * 0.65 * s, y - tall * 0.45 * s, x + lean * s, y - (tall - 4) * s);
  ink(ctx, 1.3 * s, 'rgba(42,29,20,0.35)');
  ctx.strokeStyle = 'rgba(90,60,40,0.35)';
  ctx.lineWidth = 1 * s;
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    const tx = x + lean * t * s;
    const ty = y - tall * t * s;
    ctx.beginPath();
    ctx.moveTo(tx - 2.2 * s, ty);
    ctx.lineTo(tx + 2.4 * s, ty - 1.2 * s);
    ctx.stroke();
  }

  const crownX = x + lean * s;
  const crownY = y - tall * s;
  const fronds: Array<[number, number, number]> = [
    [-1.35, 0.22, 1.05],
    [-1.05, -0.28, 1],
    [-0.72, -0.78, 0.96],
    [-0.22, -1.05, 1.08],
    [0.28, -0.98, 1.02],
    [0.78, -0.62, 0.98],
    [1.12, -0.12, 1.04],
    [1.32, 0.32, 0.92],
    [-0.18, 0.55, 0.7],
  ];
  for (let i = 0; i < fronds.length; i++) {
    const [dx, dy, len] = fronds[i];
    const tipX = crownX + dx * 34 * s * len;
    const tipY = crownY + dy * 16 * s + 20 * s * len;
    const midX = crownX + dx * 16 * s;
    const midY = crownY + dy * 8 * s - 8 * s;
    ctx.fillStyle = i % 2 === 0 ? '#3d7a42' : '#2c5e36';
    ctx.beginPath();
    ctx.moveTo(crownX, crownY);
    ctx.quadraticCurveTo(midX, midY - 4 * s, tipX, tipY);
    ctx.quadraticCurveTo(midX + dx * 2 * s, midY + 8 * s, crownX, crownY + 2 * s);
    ctx.closePath();
    ctx.fill();
    ink(ctx, 1.2);
    ctx.strokeStyle = i % 2 === 0 ? '#2c5e36' : '#245230';
    ctx.lineWidth = 1.05 * s;
    for (let leaf = 1; leaf <= 4; leaf++) {
      const t = leaf / 5;
      const lx = crownX + (tipX - crownX) * t;
      const ly = crownY + (tipY - crownY) * t - 3 * s;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - dy * 7 * s, ly + 5 * s);
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + dy * 5 * s + dx * 2 * s, ly + 6 * s);
      ctx.stroke();
    }
  }
  if (variant % 2 === 0) {
    ctx.fillStyle = '#6b4a2c';
    for (const [ox, oy] of [[-3, 3], [2, 4], [0, 6]] as const) {
      ctx.beginPath();
      ctx.arc(crownX + ox * s, crownY + oy * s, 2.1 * s, 0, Math.PI * 2);
      ctx.fill();
      ink(ctx, 0.8);
    }
  }
  ctx.beginPath();
  ctx.arc(crownX, crownY + 1 * s, 3 * s, 0, Math.PI * 2);
  ctx.fillStyle = P.trunk;
  ctx.fill();
}

export function coastBush(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, cap = Number.POSITIVE_INFINITY) {
  const picked = layoutPickVariant('bush', 8, variant);
  if (!picked) return;
  const bushKind = (Number(picked.slice(4)) || 1) - 1;
  const bushCap = Number.isFinite(cap) ? layoutCanvasCap(y, bushKind === 6 ? 40 : 22) : cap;
  s = Number.isFinite(bushCap) ? layoutCappedScale(picked, s, bushCap) : layoutScale(picked, s);
  if (drawCourseAsset(ctx, `coast-bokor-${bushKind + 1}`, x, y, s, bushKind === 6 ? 40 : 22)) return;
  const kind = bushKind;
  if (kind === 6) {
    ctx.fillStyle = '#2f5a34';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - 7 * s, y - 16 * s, x - 5 * s, y - 40 * s, x, y - 52 * s);
    ctx.bezierCurveTo(x + 5 * s, y - 40 * s, x + 7 * s, y - 16 * s, x, y);
    ctx.fill();
    ink(ctx, 1.3);
    return;
  }
  if (kind === 4) {
    ctx.strokeStyle = '#3f6d3a';
    ctx.lineWidth = 2.1 * s;
    ctx.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + i * 4 * s, y - 10 * s, x + i * 7 * s, y - (16 + Math.abs(i)) * s);
      ctx.stroke();
    }
    ink(ctx, 1.1);
    return;
  }
  if (kind === 5) {
    const pad = (px: number, py: number, rx: number, ry: number) => {
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#6f8f45';
      ctx.fill();
      ink(ctx, 1.15);
    };
    pad(x, y - 8 * s, 7 * s, 8 * s);
    pad(x - 7 * s, y - 14 * s, 5.5 * s, 6.5 * s);
    pad(x + 6 * s, y - 15 * s, 5.2 * s, 6 * s);
    ctx.fillStyle = '#c6534c';
    ctx.beginPath();
    ctx.arc(x - 7 * s, y - 20 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.arc(x + 6 * s, y - 21 * s, 1.4 * s, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const greens = ['#3f7a45', '#4d7a3c', '#356b40', '#5d7a3a'];
  const blooms = ['#e27a9a', '#f4f0e4', '#d24d86', '#efe6a8'];
  ctx.fillStyle = greens[kind % greens.length];
  ctx.beginPath();
  ctx.ellipse(x, y - 9 * s, 13 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 7 * s, y - 13 * s, 8 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 7 * s, y - 12 * s, 8 * s, 6.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1.3);
  if (kind <= 3) {
    ctx.fillStyle = blooms[kind];
    for (let i = 0; i < 7; i++) {
      const px = x + (hash(variant + i) - 0.5) * 20 * s;
      const py = y - 8 * s - hash(variant + i * 2) * 10 * s;
      ctx.beginPath();
      ctx.arc(px, py, 1.7 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function lighthouse(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#f4efe4';
  ctx.beginPath();
  ctx.moveTo(x - 4.2 * s, y);
  ctx.lineTo(x - 3 * s, y - 22 * s);
  ctx.lineTo(x + 3 * s, y - 22 * s);
  ctx.lineTo(x + 4.2 * s, y);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.2);
  ctx.fillStyle = '#c6534c';
  ctx.fillRect(x - 3.4 * s, y - 12 * s, 6.8 * s, 4 * s);
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(x - 3.6 * s, y - 25 * s, 7.2 * s, 4 * s);
  ink(ctx, 1.1);
  ctx.fillStyle = '#f0c14a';
  ctx.beginPath();
  ctx.arc(x, y - 23 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a4030';
  ctx.beginPath();
  ctx.moveTo(x - 4.4 * s, y - 25 * s);
  ctx.lineTo(x, y - 29 * s);
  ctx.lineTo(x + 4.4 * s, y - 25 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1);
}

export function smallIsland(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, P: CoastPalette) {
  const picked = layoutPickVariant('island', 3, variant);
  if (!picked) return;
  s = layoutScale(picked, s);
  const kind = (Number(picked.slice(6)) || 1) - 1;
  if (drawCourseAsset(ctx, `coast-sziget-${kind + 1}`, x, y + 8 * s, s, 28)) return;
  foam(ctx, x, y + 3 * s, 28 * s, 8 * s);
  if (kind === 0) {
    ctx.fillStyle = '#cbb892';
    ctx.beginPath();
    ctx.ellipse(x, y, 22 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 1.3);
    ctx.fillStyle = '#8d8374';
    ctx.beginPath();
    ctx.moveTo(x - 14 * s, y + 1 * s);
    ctx.lineTo(x - 8 * s, y - 10 * s);
    ctx.lineTo(x + 2 * s, y - 7 * s);
    ctx.lineTo(x + 12 * s, y - 2 * s);
    ctx.lineTo(x + 8 * s, y + 3 * s);
    ctx.closePath();
    ctx.fill();
    ink(ctx, 1.2);
    speck(ctx, x - 12 * s, y - 9 * s, 22 * s, 10 * s, variant, 'rgba(42,29,20,0.18)');
    coastBush(ctx, x - 6 * s, y - 6 * s, 0.42 * s, variant);
    coastPalm(ctx, x + 6 * s, y - 2 * s, 0.28 * s, P, variant);
  } else if (kind === 1) {
    ctx.fillStyle = '#e4d3a4';
    ctx.beginPath();
    ctx.ellipse(x, y + 1 * s, 24 * s, 8.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 1.3);
    ctx.fillStyle = '#6f8f62';
    ctx.beginPath();
    ctx.ellipse(x - 2 * s, y - 2 * s, 12 * s, 4.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    coastPalm(ctx, x - 8 * s, y, 0.32 * s, P, 1);
    coastPalm(ctx, x + 4 * s, y - 1 * s, 0.26 * s, P, 2);
    coastBush(ctx, x + 10 * s, y + 1 * s, 0.38 * s, variant + 2);
  } else {
    ctx.fillStyle = '#d8c49a';
    ctx.beginPath();
    ctx.ellipse(x, y + 1 * s, 18 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 1.3);
    ctx.fillStyle = '#9a9084';
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, y + 1 * s);
    ctx.lineTo(x - 3 * s, y - 8 * s);
    ctx.lineTo(x + 6 * s, y - 6 * s);
    ctx.lineTo(x + 8 * s, y + 2 * s);
    ctx.closePath();
    ctx.fill();
    ink(ctx, 1.15);
    lighthouse(ctx, x + 1 * s, y - 4 * s, 0.72 * s);
  }
}

export function seaRock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number) {
  const picked = layoutPickVariant('rock', 3, variant);
  if (!picked) return;
  s = layoutScale(picked, s);
  const rockIds = ['coast-szikla-1', 'coast-szikla-5', 'coast-szikla-6'];
  const rockNo = (Number(picked.slice(4)) || 1) - 1;
  if (drawCourseAsset(ctx, rockIds[rockNo] || rockIds[0], x, y + 4 * s, s, 36)) return;
  const kind = rockNo;
  foam(ctx, x, y + 2 * s, (kind === 1 ? 26 : 16) * s, 5.5 * s);
  ctx.fillStyle = kind === 5 ? '#8a8176' : '#b7aa98';
  ctx.beginPath();
  if (kind === 0) {
    ctx.moveTo(x - 6 * s, y + 2 * s);
    ctx.lineTo(x - 4 * s, y - 22 * s);
    ctx.lineTo(x + 1 * s, y - 28 * s);
    ctx.lineTo(x + 6 * s, y - 16 * s);
    ctx.lineTo(x + 7 * s, y + 2 * s);
  } else if (kind === 1) {
    ctx.moveTo(x - 16 * s, y + 2 * s);
    ctx.lineTo(x - 12 * s, y - 18 * s);
    ctx.lineTo(x - 4 * s, y - 26 * s);
    ctx.lineTo(x + 6 * s, y - 20 * s);
    ctx.lineTo(x + 14 * s, y - 8 * s);
    ctx.lineTo(x + 16 * s, y + 2 * s);
  } else if (kind === 2) {
    ctx.moveTo(x - 18 * s, y + 1 * s);
    ctx.lineTo(x - 16 * s, y - 16 * s);
    ctx.lineTo(x - 4 * s, y - 22 * s);
    ctx.lineTo(x + 10 * s, y - 14 * s);
    ctx.lineTo(x + 18 * s, y - 4 * s);
    ctx.lineTo(x + 16 * s, y + 2 * s);
  } else {
    ctx.ellipse(x, y - 6 * s, (kind === 4 ? 12 : 9) * s, (kind === 4 ? 8 : 7) * s, 0, 0, Math.PI * 2);
  }
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.35);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(x - 3 * s, y - 4 * s);
  ctx.lineTo(x - 1 * s, y - 16 * s);
  ctx.lineTo(x + 2 * s, y - 6 * s);
  ctx.fill();
  speck(ctx, x - 10 * s, y - 18 * s, 20 * s, 16 * s, variant * 1.7, 'rgba(42,29,20,0.16)');
  if (kind === 1 || kind === 2) {
    ctx.fillStyle = '#6f8f52';
    ctx.beginPath();
    ctx.ellipse(x - 2 * s, y - 20 * s, 10 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (kind === 3) {
    foam(ctx, x + 12 * s, y + 2 * s, 8 * s, 3.5 * s);
    ctx.fillStyle = '#9a9084';
    ctx.beginPath();
    ctx.ellipse(x + 12 * s, y - 3 * s, 6 * s, 4.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 1.1);
  }
}

export function coastBay(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number) {
  if (!layoutPropFits(x - 40 * s, y - 28 * s, 80 * s, 40 * s)) return;
  const flip = variant % 2 === 0 ? 1 : -1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.fillStyle = '#7eaea8';
  ctx.beginPath();
  ctx.ellipse(0, 6 * s, 28 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1.15, 'rgba(42,29,20,0.45)');
  ctx.fillStyle = '#ead7a6';
  ctx.beginPath();
  ctx.ellipse(2 * s, 8 * s, 18 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  seaRock(ctx, x - 26 * s * flip, y + 2 * s, 0.72 * s, variant);
  seaRock(ctx, x + 24 * s * flip, y + 4 * s, 0.58 * s, variant + 2);
  markCourseProp(x - 40 * s, y - 28 * s, 80 * s, 40 * s);
}

function hull(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, wide: number) {
  ctx.fillStyle = 'rgba(42,29,20,0.12)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3 * s, wide * s, 2.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - wide * s, y - 2 * s);
  ctx.quadraticCurveTo(x - wide * 0.7 * s, y + 6 * s, x, y + 6.5 * s);
  ctx.quadraticCurveTo(x + wide * 0.75 * s, y + 6 * s, x + wide * s, y - 2 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.3);
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(x - wide * 0.72 * s, y - 3.2 * s, wide * 1.4 * s, 1.6 * s);
}

const COAST_BOATS = ['coast-hajo-1', 'coast-hajo-2', 'coast-hajo-3', 'coast-hajo-4', 'coast-hajo-5', 'coast-csonak-1', 'coast-csonak-2'];

export function coastBoat(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number) {
  const picked = layoutPickVariant('boat', 7, variant);
  if (!picked) return;
  s = layoutScale(picked, s);
  const boatNo = (Number(picked.slice(4)) || 1) - 1;
  if (drawCourseAsset(ctx, COAST_BOATS[boatNo] || COAST_BOATS[0], x, y + 4 * s, s, 24)) return;
  const kind = boatNo % 5;
  if (kind === 0) {
    hull(ctx, x, y, s, '#f3efe6', 16);
    ctx.fillStyle = '#d9e4ea';
    ctx.fillRect(x - 7 * s, y - 12 * s, 12 * s, 9 * s);
    ink(ctx, 1.15);
    ctx.fillStyle = '#6ea3c9';
    ctx.fillRect(x - 5 * s, y - 10 * s, 3.4 * s, 3 * s);
    ctx.fillRect(x - 0.4 * s, y - 10 * s, 3.4 * s, 3 * s);
    ctx.fillStyle = '#c6534c';
    ctx.fillRect(x - 16 * s, y - 1 * s, 32 * s, 1.5 * s);
  } else if (kind === 1) {
    hull(ctx, x, y, s, '#3f6f9a', 18);
    ctx.fillStyle = '#efe6cf';
    ctx.fillRect(x - 6 * s, y - 13 * s, 11 * s, 10 * s);
    ink(ctx, 1.15);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(x + 6 * s, y - 3 * s);
    ctx.lineTo(x + 8 * s, y - 18 * s);
    ctx.lineTo(x + 16 * s, y - 14 * s);
    ctx.stroke();
    ctx.fillStyle = '#c6534c';
    ctx.beginPath();
    ctx.arc(x - 12 * s, y - 4 * s, 1.6 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 2) {
    hull(ctx, x, y, s, '#efe6cf', 14);
    ctx.fillStyle = '#6ea3c9';
    ctx.beginPath();
    ctx.ellipse(x, y - 4 * s, 8 * s, 2.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 1);
  } else if (kind === 3) {
    hull(ctx, x, y, s, '#f4efe4', 15);
    ctx.fillStyle = '#c9a36a';
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, y - 2 * s);
    ctx.lineTo(x, y - 7 * s);
    ctx.lineTo(x + 8 * s, y - 2 * s);
    ctx.fill();
    ink(ctx, 1.1);
  } else {
    hull(ctx, x, y, s, '#d8c39a', 11);
    ctx.strokeStyle = '#8a6a45';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(x - 2 * s, y - 8 * s);
    ctx.lineTo(x + 6 * s, y + 2 * s);
    ctx.stroke();
  }
}

export function sailboat(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number) {
  const picked = layoutPickVariant('sail', 3, variant);
  if (!picked) return;
  s = layoutScale(picked, s);
  variant = (Number(picked.slice(4)) || 1) - 1;
  if (drawCourseAsset(ctx, `coast-vitorlas-${variant + 1}`, x, y + 2 * s, s, 38)) return;
  hull(ctx, x, y, s, variant % 2 === 0 ? '#f7f3ea' : '#e7eef2', 16);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3 * s;
  ctx.beginPath();
  ctx.moveTo(x - 1 * s, y - 2 * s);
  ctx.lineTo(x - 1 * s, y - 28 * s);
  ctx.stroke();
  ctx.fillStyle = '#f7f4ee';
  ctx.beginPath();
  ctx.moveTo(x - 1 * s, y - 27 * s);
  ctx.lineTo(x - 1 * s, y - 4 * s);
  ctx.lineTo(x - 14 * s, y - 5 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.15);
  ctx.fillStyle = variant % 2 === 0 ? '#f4efe4' : '#d5e4ea';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 * s);
  ctx.lineTo(x + 13 * s, y - 6 * s);
  ctx.lineTo(x, y - 4 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.15);
  ctx.fillStyle = '#c6534c';
  ctx.beginPath();
  ctx.moveTo(x - 1 * s, y - 28 * s);
  ctx.lineTo(x + 5 * s, y - 26 * s);
  ctx.lineTo(x - 1 * s, y - 24.5 * s);
  ctx.fill();
}

export function coastCliff(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number) {
  const w = (variant % 2 === 0 ? 92 : 76) * s;
  const h = (variant % 2 === 0 ? 58 : 48) * s;
  ctx.fillStyle = '#d8cbb4';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 3 * s, y - h * 0.55);
  ctx.lineTo(x + w * 0.16, y - h * 0.82);
  ctx.lineTo(x + w * 0.34, y - h);
  ctx.lineTo(x + w * 0.52, y - h * 0.9);
  ctx.lineTo(x + w * 0.7, y - h * 0.62);
  ctx.lineTo(x + w * 0.88, y - h * 0.4);
  ctx.lineTo(x + w, y - h * 0.18);
  ctx.lineTo(x + w - 2 * s, y);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.5);
  ctx.save();
  ctx.clip();
  speck(ctx, x, y - h, w, h, variant * 2.2, 'rgba(90,70,50,0.16)');
  ctx.strokeStyle = 'rgba(42,29,20,0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 8 * s, y - 8 * s - i * 8 * s);
    ctx.lineTo(x + w - 10 * s, y - 12 * s - i * 7 * s);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#6f8f52';
  ctx.beginPath();
  ctx.moveTo(x + 6 * s, y - h * 0.7);
  ctx.quadraticCurveTo(x + w * 0.4, y - h - 4 * s, x + w * 0.7, y - h * 0.78);
  ctx.lineTo(x + w * 0.62, y - h * 0.62);
  ctx.quadraticCurveTo(x + w * 0.3, y - h * 0.78, x + 8 * s, y - h * 0.55);
  ctx.fill();
  if (variant % 3 === 0) {
    ctx.strokeStyle = '#6d6258';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(x + 8 * s, y - h * 0.42);
    ctx.lineTo(x + w - 8 * s, y - h * 0.28);
    ctx.stroke();
    for (let px = x + 10 * s; px < x + w - 8 * s; px += 7 * s) {
      ctx.beginPath();
      ctx.moveTo(px, y - h * 0.4);
      ctx.lineTo(px, y - h * 0.22);
      ctx.stroke();
    }
  }
}

export function coastTunnel(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number) {
  const stone = variant % 2 === 0;
  ctx.fillStyle = stone ? '#cfc3ae' : '#d5c4a6';
  ctx.beginPath();
  ctx.moveTo(x - 36 * s, y);
  ctx.lineTo(x - 32 * s, y - 28 * s);
  ctx.quadraticCurveTo(x, y - 52 * s, x + 34 * s, y - 26 * s);
  ctx.lineTo(x + 38 * s, y);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.6);
  ctx.save();
  ctx.clip();
  speck(ctx, x - 36 * s, y - 50 * s, 74 * s, 50 * s, variant, 'rgba(70,55,40,0.16)');
  ctx.restore();
  ctx.fillStyle = '#6f8f52';
  ctx.beginPath();
  ctx.ellipse(x - 4 * s, y - 40 * s, 22 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = stone ? '#b7aa98' : '#c4b49a';
  ctx.beginPath();
  ctx.moveTo(x - 16 * s, y);
  ctx.lineTo(x - 16 * s, y - 16 * s);
  ctx.quadraticCurveTo(x, y - 32 * s, x + 16 * s, y - 16 * s);
  ctx.lineTo(x + 16 * s, y);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.4);
  ctx.fillStyle = '#3a342e';
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y);
  ctx.lineTo(x - 12 * s, y - 14 * s);
  ctx.quadraticCurveTo(x, y - 26 * s, x + 12 * s, y - 14 * s);
  ctx.lineTo(x + 12 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5c564e';
  ctx.beginPath();
  ctx.moveTo(x - 8 * s, y);
  ctx.lineTo(x + 10 * s, y);
  ctx.lineTo(x + 6 * s, y - 8 * s);
  ctx.lineTo(x - 5 * s, y - 8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#dfb648';
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(x - 2 * s, y - 1 * s);
  ctx.lineTo(x + 3 * s, y - 7 * s);
  ctx.stroke();
  if (stone) {
    ctx.strokeStyle = 'rgba(42,29,20,0.35)';
    ctx.lineWidth = 1;
    for (let row = 0; row < 3; row++) {
      ctx.beginPath();
      ctx.arc(x, y - 16 * s, (14 + row * 2) * s, Math.PI, 0);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#f0c14a';
    ctx.beginPath();
    ctx.arc(x - 14 * s, y - 18 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.arc(x + 14 * s, y - 18 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f4efe4';
  ctx.beginPath();
  ctx.moveTo(x - 28 * s, y - 8 * s);
  ctx.lineTo(x - 24 * s, y - 16 * s);
  ctx.lineTo(x - 20 * s, y - 8 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1);
  ctx.fillStyle = '#c6534c';
  ctx.fillRect(x - 25.2 * s, y - 13.2 * s, 2.2 * s, 2.2 * s);
}

function chair(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.15 * s;
  ctx.beginPath();
  ctx.moveTo(x - 3 * s, y);
  ctx.lineTo(x - 3 * s, y - 7 * s);
  ctx.lineTo(x + 3 * s, y - 7 * s);
  ctx.lineTo(x + 3 * s, y);
  ctx.moveTo(x + 3 * s, y - 7 * s);
  ctx.lineTo(x + 3.4 * s, y - 12 * s);
  ctx.stroke();
}

function tableSet(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, cloth: string) {
  chair(ctx, x - 8 * s, y, s);
  chair(ctx, x + 8 * s, y, s);
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.ellipse(x, y - 8 * s, 7.5 * s, 3.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1.05);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(x, y - 8 * s);
  ctx.lineTo(x, y - 1 * s);
  ctx.stroke();
  ctx.fillStyle = '#f4efe4';
  ctx.beginPath();
  ctx.arc(x - 2 * s, y - 9 * s, 1.1 * s, 0, Math.PI * 2);
  ctx.arc(x + 2.2 * s, y - 8.6 * s, 1 * s, 0, Math.PI * 2);
  ctx.fill();
}

function umbrella(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 22 * s);
  ctx.stroke();
  ctx.fillStyle = '#f7f1e4';
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y - 18 * s);
  ctx.quadraticCurveTo(x, y - 28 * s, x + 12 * s, y - 18 * s);
  ctx.quadraticCurveTo(x, y - 16 * s, x - 12 * s, y - 18 * s);
  ctx.fill();
  ink(ctx, 1.15);
  ctx.strokeStyle = 'rgba(42,29,20,0.35)';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 * s);
  ctx.lineTo(x, y - 17 * s);
  ctx.moveTo(x - 6 * s, y - 22 * s);
  ctx.lineTo(x - 5 * s, y - 17.5 * s);
  ctx.moveTo(x + 6 * s, y - 22 * s);
  ctx.lineTo(x + 5 * s, y - 17.5 * s);
  ctx.stroke();
}

export function coastCafe(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, P: CoastPalette, cap = Number.POSITIVE_INFINITY) {
  const picked = layoutPickVariant('cafe', 3, variant);
  if (!picked) return;
  s = Number.isFinite(cap) ? layoutCappedScale(picked, s, cap) : layoutScale(picked, s);
  const kind = (Number(picked.slice(4)) || 1) - 1;
  if (drawCourseAsset(ctx, `coast-kavezo-${kind + 1}`, x, y, s, 46)) return;
  if (kind === 2) {
    umbrella(ctx, x - 10 * s, y, s);
    umbrella(ctx, x + 16 * s, y, 0.92 * s);
    tableSet(ctx, x - 10 * s, y, s, '#f7f1e4');
    tableSet(ctx, x + 16 * s, y, 0.92 * s, '#f3d2b0');
    ctx.fillStyle = '#8a5a38';
    ctx.fillRect(x + 30 * s, y - 16 * s, 22 * s, 16 * s);
    ink(ctx, 1.2);
    ctx.fillStyle = '#d8c39a';
    ctx.fillRect(x + 32 * s, y - 13 * s, 8 * s, 5 * s);
    ctx.fillStyle = '#efe6cf';
    ctx.fillRect(x + 42 * s, y - 20 * s, 7 * s, 5 * s);
    ink(ctx, 1);
    return;
  }

  const wall = kind === 0 ? '#e7b7a4' : '#efe0b0';
  const awning = kind === 0 ? '#c6534c' : '#3f6f9a';
  ctx.fillStyle = wall;
  ctx.fillRect(x - 28 * s, y - 42 * s, 56 * s, 42 * s);
  ink(ctx, 1.45);
  speck(ctx, x - 26 * s, y - 40 * s, 52 * s, 28 * s, variant, 'rgba(90,60,40,0.12)');
  ctx.fillStyle = P.roof;
  ctx.fillRect(x - 30 * s, y - 46 * s, 60 * s, 5 * s);
  ink(ctx, 1.15);
  ctx.fillStyle = '#6f8f62';
  ctx.fillRect(x - 18 * s, y - 36 * s, 8 * s, 7 * s);
  ctx.fillRect(x + 10 * s, y - 36 * s, 8 * s, 7 * s);
  ink(ctx, 1);
  ctx.fillStyle = '#5b4232';
  ctx.fillRect(x - 5 * s, y - 16 * s, 10 * s, 16 * s);
  ctx.fillStyle = awning;
  ctx.beginPath();
  ctx.moveTo(x - 26 * s, y - 24 * s);
  ctx.lineTo(x + 26 * s, y - 24 * s);
  ctx.lineTo(x + 28 * s, y - 16 * s);
  ctx.lineTo(x - 28 * s, y - 16 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.15);
  ctx.fillStyle = '#f7f1e4';
  for (let i = 0; i < 6; i++) ctx.fillRect(x - 24 * s + i * 8 * s, y - 23 * s, 3.2 * s, 6.5 * s);
  ctx.fillStyle = INK;
  ctx.font = `bold ${Math.max(6, 6.2 * s)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(kind === 0 ? 'CAFFÈ' : 'RISTORANTE', x, y - 28 * s);
  ctx.fillStyle = '#6f8f45';
  ctx.beginPath();
  ctx.arc(x - 24 * s, y - 4 * s, 4.2 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y - 4 * s, 4.2 * s, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1);
  tableSet(ctx, x - 16 * s, y + 12 * s, 0.85 * s, '#f7f1e4');
  tableSet(ctx, x + 14 * s, y + 12 * s, 0.85 * s, kind === 0 ? '#f3d2b0' : '#f7f1e4');
  if (kind === 1) umbrella(ctx, x + 2 * s, y + 12 * s, 0.8 * s);
}

export function scooter(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, cap = Number.POSITIVE_INFINITY) {
  const picked = layoutPickVariant('scooter', 8, variant);
  if (!picked) return;
  s = Number.isFinite(cap) ? layoutCappedScale(picked, s, cap) : layoutScale(picked, s);
  if (drawCourseAsset(ctx, `coast-robogo-${picked.slice(7)}`, x, y, s, 34)) return;
  const colors = ['#7fbfb2', '#d4544c', '#6aa4d4', '#f0e6d0', '#e0b43c', '#d4784a'];
  const body = colors[Math.abs(variant) % colors.length];
  const rider = variant % 3 !== 0;
  ctx.fillStyle = 'rgba(42,29,20,0.14)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1.2 * s, 16 * s, 2 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const wheel = (wx: number) => {
    ctx.fillStyle = '#2c2824';
    ctx.beginPath();
    ctx.arc(wx, y - 4.2 * s, 4.3 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9d0c2';
    ctx.beginPath();
    ctx.arc(wx, y - 4.2 * s, 1.7 * s, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 1.05);
  };
  wheel(x - 9 * s);
  wheel(x + 10 * s);

  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y - 6 * s);
  ctx.quadraticCurveTo(x - 14 * s, y - 12 * s, x - 8 * s, y - 13 * s);
  ctx.lineTo(x + 2 * s, y - 12.5 * s);
  ctx.quadraticCurveTo(x + 8 * s, y - 16 * s, x + 12 * s, y - 11 * s);
  ctx.lineTo(x + 13 * s, y - 6 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.25);
  ctx.fillStyle = '#3a342e';
  ctx.beginPath();
  ctx.ellipse(x - 1 * s, y - 13.2 * s, 5.5 * s, 1.8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(x + 8 * s, y - 12 * s);
  ctx.lineTo(x + 10 * s, y - 18 * s);
  ctx.lineTo(x + 14 * s, y - 17.2 * s);
  ctx.stroke();
  ctx.fillStyle = '#f4e2a8';
  ctx.beginPath();
  ctx.arc(x + 12.4 * s, y - 10 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.8);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(x + 9 * s, y - 18 * s);
  ctx.lineTo(x + 8 * s, y - 21 * s);
  ctx.stroke();
  ctx.fillStyle = '#d9e4ea';
  ctx.beginPath();
  ctx.ellipse(x + 8 * s, y - 21.4 * s, 1.5 * s, 1.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  if (rider) {
    ctx.fillStyle = '#3f6f9a';
    ctx.fillRect(x - 4 * s, y - 24 * s, 8 * s, 9 * s);
    ink(ctx, 1);
    ctx.fillStyle = '#e4b48c';
    ctx.beginPath();
    ctx.arc(x, y - 27 * s, 3.1 * s, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 0.9);
    ctx.fillStyle = variant % 2 === 0 ? '#f4efe4' : '#c6534c';
    ctx.beginPath();
    ctx.ellipse(x, y - 29.2 * s, 3.4 * s, 2 * s, 0, Math.PI, 0);
    ctx.fill();
    ink(ctx, 0.8);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(x + 3 * s, y - 20 * s);
    ctx.lineTo(x + 10 * s, y - 17 * s);
    ctx.stroke();
  }
}

export function drawCoastWaterLife(fr: CourseFrame, seaTop: number, shore: number, k: number, P: CoastPalette) {
  const { ctx, w, scroll } = fr;
  setCoursePaintLayer('islands');
  forTiles(scroll, 0.08, 340 * k, w, 80, (i, sx) => {
    if (layoutSkip('island', hash(i * 1.9), 0.55)) return;
    const y = seaTop + (shore - seaTop) * (0.38 + hash(i * 2.4) * 0.22);
    smallIsland(ctx, sx + 70 * k, y, (1.55 + hash(i) * 0.22) * k, i, P);
  });
  setCoursePaintLayer('boats');
  forTiles(scroll, 0.12, 280 * k, w, 70, (i, sx) => {
    const r = hash(i * 3.3);
    const pick = layoutPick(r, [
      { id: 'sail', weight: 0.38 },
      { id: 'boat', weight: 0.12 },
      { id: 'empty', weight: 0.5 },
    ]);
    if (!pick || pick === 'empty') return;
    const y = seaTop + (shore - seaTop) * (0.55 + hash(i * 4.1) * 0.28);
    if (pick === 'sail') sailboat(ctx, sx + 40 * k, y, (1.45 + hash(i * 1.4) * 0.18) * k, i);
    else coastBoat(ctx, sx + 36 * k, y, (1.5 + hash(i) * 0.18) * k, i);
  });
}

export function drawCoastShoreRocks(fr: CourseFrame, shore: number, k: number) {
  const { ctx, w, scroll } = fr;
  setCoursePaintLayer('rocks');
  forTiles(scroll, 0.16, 360 * k, w, 70, (i, sx) => {
    if (layoutSkip('rock', hash(i * 5.2), 0.5)) return;
    seaRock(ctx, sx + 30 * k, shore + 2 * k, (0.92 + hash(i * 1.7) * 0.16) * k, i);
  });
  setCoursePaintLayer('bays');
  forTiles(scroll, 0.2, 520 * k, w, 90, (i, sx) => {
    if (layoutSkip('bay', hash(i * 2.8), 0.68)) return;
    coastBay(ctx, sx + 90 * k, shore + 8 * k, layoutScale('bay', (0.95 + hash(i) * 0.12) * k), i);
  });
}

export function drawCoastShoreLife(
  fr: CourseFrame,
  shore: number,
  k: number,
  P: CoastPalette,
) {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const groundAt = (x: number) => roadYAt(x) - roadH * 0.5 - 52 * k;
  setCoursePaintLayer('shore');
  forTiles(scroll, 0.42, 340 * k, w, 120, (i, sx) => {
    const r = hash(i * 2.6);
    const x = sx + 40 * k;
    const pick = layoutPick(r, [
      { id: 'tunnel', weight: 0.16 },
      { id: 'cliff', weight: 0.12 },
      { id: 'cafe', weight: 0.18 },
      { id: 'palm', weight: 0.18 },
      { id: 'bush', weight: 0.12 },
      { id: 'scooter', weight: 0.08 },
      { id: 'empty', weight: 0.16 },
    ]);
    if (pick === 'tunnel') {
      const tx = x + 36 * k;
      coastTunnel(ctx, tx, groundAt(tx) + 4 * k, layoutScale('tunnel', 1.02 * k), i);
    } else if (pick === 'cliff') coastCliff(ctx, x, groundAt(x) + 6 * k, layoutScale('cliff', 1.02 * k), i);
    else if (pick === 'cafe') {
      const cx = x + 50 * k;
      coastCafe(ctx, cx, groundAt(cx) - 2 * k, 1.08 * k, i, P);
    } else if (pick === 'palm') coastPalm(ctx, x, groundAt(x) + 4 * k, (0.86 + hash(i) * 0.1) * k, P, i);
    else if (pick === 'bush') coastBush(ctx, x, groundAt(x) + 4 * k, 0.95 * k, i);
    else if (pick === 'scooter') {
      const sxScooter = x + 10 * k;
      scooter(ctx, sxScooter, groundAt(sxScooter) + 4 * k, 0.9 * k, i);
    }
  });
}

export function drawCoastForeground(fr: CourseFrame, k: number, P: CoastPalette) {
  const { ctx, w, h, scroll, roadYAt, roadH } = fr;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const verge = Math.max(28, h - bot(w * 0.5));

  beginCoursePropLayer('foreground');
  const palmFoot = Math.min(h - 2 * k, bot(w * 0.5) + verge - 3 * k);
  const palmCap = layoutCanvasCap(palmFoot, 78, 8 * k);
  const scooterCap = layoutCanvasCap(Math.min(h - 4 * k, bot(w * 0.5) + verge - 4 * k), 34, 8 * k);
  const cafeCap = layoutCanvasCap(Math.min(h - 4 * k, bot(w * 0.5) + verge - 4 * k), 46, 8 * k);
  const bushCap = layoutCanvasCap(Math.min(h - 3 * k, bot(w * 0.5) + verge * 0.72), 22, 8 * k);
  forTiles(scroll, 1.22, 300 * k, w, 140, (i, sx) => {
    const r = hash(i * 3.4);
    const foot = Math.min(h - 4 * k, bot(sx) + verge - 4 * k);
    const pick = layoutPick(r, [
      { id: 'bush', weight: 0.22 },
      { id: 'palm', weight: 0.2 },
      { id: 'scooter', weight: 0.12 },
      { id: 'cafe', weight: 0.1 },
      { id: 'empty', weight: 0.36 },
    ]);
    if (pick === 'bush') queueCourseProp(22 * 1.35 * k, () => coastBush(ctx, sx + 36 * k, Math.min(h - 3 * k, bot(sx) + verge * 0.72), 1.35 * k, i, bushCap));
    else if (pick === 'palm') queueCourseProp(78 * 1.55 * k, () => coastPalm(ctx, sx + 48 * k, Math.min(h - 2 * k, bot(sx) + verge - 3 * k), 1.55 * k, P, i, true, palmCap));
    else if (pick === 'scooter') queueCourseProp(34 * 1.7 * k, () => scooter(ctx, sx + 70 * k, foot, 1.7 * k, i + 2, scooterCap));
    else if (pick === 'cafe') {
      const cafeX = sx + 90 * k;
      const cafeBase = Math.min(h - 4 * k, bot(cafeX) + verge - 4 * k);
      queueCourseProp(46 * 1.35 * k, () => {
        const cafeFoot = courseAssetSet() === 'v2' ? cafeBase : Math.min(h - 18 * 1.35 * k, cafeBase);
        coastCafe(ctx, cafeX, cafeFoot, 1.35 * k, i, P, cafeCap);
      });
    }
  });
  flushCoursePropLayer();
}
