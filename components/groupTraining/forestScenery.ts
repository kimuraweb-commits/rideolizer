/**
 * Erdei pályaelemek: szurkolók, többféle fa, kis buckák, szarvasok és őzek.
 */

import type { CourseFrame } from './tuscanCourse';
import { drawCourseAsset, pickCourseAsset } from './courseAssets';
import { beginCoursePropLayer, flushCoursePropLayer, layoutCanvasCap, layoutCappedScale, layoutHangFoot, layoutPick, layoutPickVariant, layoutScale, layoutSkip, queueCourseProp, setCoursePaintLayer } from './courseLayout';

export type ForestPalette = {
  ink: string;
  trunk: string;
  leaf: string;
  leafShade: string;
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

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = 'rgba(42,29,20,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

type ForestPose = 'cheer' | 'wave' | 'stand' | 'flag' | 'camera' | 'drum' | 'sit' | 'lean';

function forestPerson(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  seed: number,
  pose: ForestPose = 'stand',
) {
  const coats = ['#3d6ea8', '#e0b43c', '#c4533c', '#3f6b4a', '#6b5344', '#d4784a', '#4a5568', '#8a6232'];
  const pantsList = ['#3a342e', '#2f4a6e', '#5c4638', '#efe6cf', '#243044'];
  const skins = ['#f0d2b0', '#e2b48a', '#c48a62', '#f6dcc4'];
  const hairs = ['#3a2a22', '#1d1a18', '#c4a06a', '#8a4b2a', '#6d6258', '#d7c08a'];
  const coat = coats[Math.floor(hash(seed) * coats.length) % coats.length];
  const pants = pantsList[Math.floor(hash(seed + 2.2) * pantsList.length) % pantsList.length];
  const skin = skins[Math.floor(hash(seed + 0.6) * skins.length) % skins.length];
  const hair = hairs[Math.floor(hash(seed + 1.4) * hairs.length) % hairs.length];
  const kid = hash(seed + 6.8) > 0.82 || pose === 'sit';
  const sc = kid && pose !== 'lean' ? s * 0.72 : s;
  const beanie = hash(seed + 3.3) > 0.45;
  const pack = pose === 'stand' && hash(seed + 8.1) > 0.55;

  shadow(ctx, x, y + 0.5 * sc, 7 * sc, 1.7 * sc);

  if (pose === 'sit') {
    ctx.fillStyle = pants;
    ctx.fillRect(x - 5 * sc, y - 8 * sc, 10 * sc, 4 * sc);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9 * sc;
    ctx.strokeRect(x - 5 * sc, y - 8 * sc, 10 * sc, 4 * sc);
    ctx.fillStyle = '#3a2c24';
    ctx.beginPath();
    ctx.ellipse(x - 3 * sc, y - 1 * sc, 2.2 * sc, 1.1 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 3.2 * sc, y - 1 * sc, 2.2 * sc, 1.1 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#3a2c24';
    ctx.beginPath();
    ctx.ellipse(x - 2.6 * sc, y - 0.4 * sc, 2.5 * sc, 1.15 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 2.7 * sc, y - 0.4 * sc, 2.5 * sc, 1.15 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pants;
    ctx.fillRect(x - 4.3 * sc, y - 14 * sc, 3.3 * sc, 13 * sc);
    ctx.fillRect(x + 1 * sc, y - 14 * sc, 3.3 * sc, 13 * sc);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9 * sc;
    ctx.strokeRect(x - 4.3 * sc, y - 14 * sc, 3.3 * sc, 13 * sc);
    ctx.strokeRect(x + 1 * sc, y - 14 * sc, 3.3 * sc, 13 * sc);
  }

  const shoulder = pose === 'sit' ? y - 20 * sc : y - 28 * sc;
  const hip = pose === 'sit' ? y - 8 * sc : y - 14 * sc;

  const hand = (hx: number, hy: number) => {
    ctx.beginPath();
    ctx.arc(hx, hy, 1.65 * sc, 0, Math.PI * 2);
    ctx.fillStyle = skin;
    ctx.fill();
    ink(ctx, 0.8 * sc);
  };
  const arm = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2 * sc;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = coat;
    ctx.lineWidth = 3 * sc;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.1 * sc;
    ctx.stroke();
    ctx.strokeStyle = skin;
    ctx.lineWidth = 2 * sc;
    ctx.stroke();
    hand(x3, y3);
  };

  if (pose === 'cheer' || pose === 'wave' || pose === 'flag') {
    arm(x - 4.5 * sc, shoulder + 2 * sc, x - 8 * sc, shoulder - 4 * sc, x - 9 * sc, shoulder - 12 * sc);
  } else if (pose === 'lean') {
    arm(x - 4.5 * sc, shoulder + 3 * sc, x - 2 * sc, hip - 2 * sc, x + 1 * sc, hip);
  } else {
    arm(x - 4.5 * sc, shoulder + 2 * sc, x - 7.4 * sc, hip, x - 7 * sc, hip + 3.5 * sc);
  }

  if (pack) {
    ctx.fillStyle = '#6b4a32';
    ctx.fillRect(x - 8.2 * sc, shoulder + 3 * sc, 4.2 * sc, 9 * sc);
    ink(ctx, 0.8 * sc);
  }

  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 6 * sc, hip + 1 * sc);
  ctx.lineTo(x - 5.2 * sc, shoulder);
  ctx.lineTo(x + 5.2 * sc, shoulder);
  ctx.lineTo(x + 6 * sc, hip + 1 * sc);
  ctx.quadraticCurveTo(x, hip + 2.6 * sc, x - 6 * sc, hip + 1 * sc);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.1 * sc);
  ctx.fillStyle = hash(seed + 4.4) > 0.5 ? '#c4533c' : '#e0b43c';
  ctx.fillRect(x - 4.2 * sc, shoulder - 0.6 * sc, 8.4 * sc, 2.6 * sc);

  if (pose === 'cheer' || pose === 'wave') {
    arm(x + 4.5 * sc, shoulder + 2 * sc, x + 8.2 * sc, shoulder - 5 * sc, x + 9 * sc, shoulder - 13 * sc);
  } else if (pose === 'flag') {
    arm(x + 4.5 * sc, shoulder + 2 * sc, x + 6 * sc, shoulder - 6 * sc, x + 5.2 * sc, shoulder - 14 * sc);
    hungarianFlag(ctx, x + 5 * sc, shoulder - 14 * sc, sc);
  } else if (pose === 'camera') {
    arm(x + 4.5 * sc, shoulder + 2 * sc, x + 6.4 * sc, shoulder - 4 * sc, x + 5.2 * sc, shoulder - 8 * sc);
    ctx.fillStyle = '#2c3138';
    ctx.fillRect(x + 1.2 * sc, shoulder - 12 * sc, 8.4 * sc, 5.4 * sc);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8 * sc;
    ctx.strokeRect(x + 1.2 * sc, shoulder - 12 * sc, 8.4 * sc, 5.4 * sc);
    ctx.fillStyle = '#8ebfd4';
    ctx.beginPath();
    ctx.arc(x + 5.4 * sc, shoulder - 9.2 * sc, 1.7 * sc, 0, Math.PI * 2);
    ctx.fill();
  } else if (pose === 'drum') {
    arm(x + 4.5 * sc, shoulder + 2 * sc, x + 7 * sc, hip - 2 * sc, x + 6 * sc, hip + 1 * sc);
    ctx.fillStyle = '#c9a36a';
    ctx.beginPath();
    ctx.ellipse(x + 8.5 * sc, hip - 2 * sc, 4.2 * sc, 5 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 0.9 * sc);
    ctx.fillStyle = '#efe6cf';
    ctx.beginPath();
    ctx.ellipse(x + 8.5 * sc, hip - 5.4 * sc, 3.6 * sc, 1.5 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (pose === 'lean') {
    arm(x + 4.5 * sc, shoulder + 2 * sc, x + 8 * sc, shoulder + 1 * sc, x + 11 * sc, shoulder + 2 * sc);
  } else {
    arm(x + 4.5 * sc, shoulder + 2 * sc, x + 7.4 * sc, hip, x + 7 * sc, hip + 3.5 * sc);
  }

  const headY = shoulder - 7 * sc;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(x, headY, 4 * sc, 4.3 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1 * sc);
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(x, headY - 1.5 * sc, 4.1 * sc, 2.5 * sc, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (beanie) {
    ctx.fillStyle = hash(seed + 9) > 0.5 ? '#3d6ea8' : '#c4533c';
    ctx.beginPath();
    ctx.ellipse(x, headY - 2.1 * sc, 4.4 * sc, 3 * sc, 0, Math.PI, 0);
    ctx.fill();
    ink(ctx, 0.85 * sc);
  }
  if (sc >= 0.8) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x - 1.35 * sc, headY + 0.2 * sc, 0.5 * sc, 0, Math.PI * 2);
    ctx.arc(x + 1.45 * sc, headY + 0.2 * sc, 0.5 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, headY + 1.45 * sc, 1.35 * sc, 0.25, Math.PI - 0.25);
    ink(ctx, 0.75 * sc);
  }
}

function hungarianFlag(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + 16 * s);
  ctx.lineTo(x, y - 2 * s);
  ink(ctx, 1.25 * s);
  const top = y - 1 * s;
  ctx.fillStyle = '#d23b32';
  ctx.fillRect(x + 0.6 * s, top, 14 * s, 3.3 * s);
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(x + 0.6 * s, top + 3.3 * s, 14 * s, 3.3 * s);
  ctx.fillStyle = '#3d8f4a';
  ctx.fillRect(x + 0.6 * s, top + 6.6 * s, 14 * s, 3.3 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8 * s;
  ctx.strokeRect(x + 0.6 * s, top, 14 * s, 9.9 * s);
}

function woodRail(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, width: number, stripe: 'gold' | 'red') {
  ctx.fillStyle = '#8a6232';
  ctx.fillRect(x, y - 16 * s, width, 2.6 * s);
  ctx.fillRect(x, y - 9 * s, width, 2.4 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85 * s;
  ctx.strokeRect(x, y - 16 * s, width, 2.6 * s);
  ctx.strokeRect(x, y - 9 * s, width, 2.4 * s);
  if (stripe === 'gold') {
    ctx.fillStyle = '#e0b43c';
    ctx.fillRect(x, y - 13.2 * s, width, 2.2 * s);
  } else {
    ctx.fillStyle = '#f4efe4';
    ctx.fillRect(x, y - 13.2 * s, width, 2.2 * s);
    ctx.fillStyle = '#d23b32';
    for (let px = x; px < x + width; px += 8 * s) ctx.fillRect(px, y - 13.2 * s, 4 * s, 2.2 * s);
  }
  for (let px = x; px <= x + width; px += 16 * s) {
    ctx.fillStyle = '#6b4a32';
    ctx.fillRect(px, y - 18 * s, 2.3 * s, 18 * s);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.75 * s;
    ctx.strokeRect(px, y - 18 * s, 2.3 * s, 18 * s);
  }
}

function bench(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#8a6232';
  ctx.fillRect(x, y - 10 * s, 36 * s, 3 * s);
  ctx.fillRect(x, y - 18 * s, 36 * s, 2.6 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85 * s;
  ctx.strokeRect(x, y - 10 * s, 36 * s, 3 * s);
  ctx.strokeRect(x, y - 18 * s, 36 * s, 2.6 * s);
  ctx.fillStyle = '#6b4a32';
  ctx.fillRect(x + 3 * s, y - 8 * s, 2.2 * s, 8 * s);
  ctx.fillRect(x + 30 * s, y - 8 * s, 2.2 * s, 8 * s);
}

export function forestCheer(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'forest-ujjongo-szurkolok', x, y, s, 42, 'left')) return;
  const poses: ForestPose[] = ['cheer', 'wave', 'camera', 'cheer'];
  for (let i = 0; i < 4; i++) forestPerson(ctx, x + i * 13 * s, y, s, seed + i, poses[i]);
}

export function forestRailCrowd(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, stripe: 'gold' | 'red') {
  if (drawCourseAsset(ctx, stripe === 'gold' ? 'forest-sarga-korlat' : 'forest-piros-korlat', x, y, s, 46, 'left')) return;
  for (let i = 0; i < 4; i++) forestPerson(ctx, x + i * 13 * s, y - 1 * s, s, seed + i * 1.7, i % 2 === 0 ? 'lean' : 'cheer');
  woodRail(ctx, x - 8 * s, y + 1 * s, s, 52 * s, stripe);
}

export function forestKids(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'forest-gyerekek', x, y, s, 40, 'left')) return;
  forestPerson(ctx, x, y, s, seed, 'cheer');
  forestPerson(ctx, x + 12 * s, y, s * 0.9, seed + 1, 'drum');
  forestPerson(ctx, x + 24 * s, y, s, seed + 2, 'wave');
}

export function forestFlags(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'forest-zaszlos-szurkolok', x, y, s, 44, 'left')) return;
  forestPerson(ctx, x, y, s, seed, 'flag');
  forestPerson(ctx, x + 15 * s, y, s, seed + 1, 'cheer');
  forestPerson(ctx, x + 29 * s, y, s, seed + 2, 'flag');
}

export function forestBench(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'forest-pad', x, y, s, 36, 'left')) return;
  bench(ctx, x, y, s);
  forestPerson(ctx, x + 8 * s, y - 8 * s, s * 0.92, seed, 'sit');
  forestPerson(ctx, x + 20 * s, y - 8 * s, s * 0.7, seed + 1, 'sit');
  forestPerson(ctx, x + 30 * s, y - 8 * s, s * 0.92, seed + 2, 'sit');
}

export function forestTreeFolk(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'forest-fa-melletti-szurkolok', x, y, s, 48, 'left')) return;
  forestTree(ctx, x + 28 * s, y, s * 1.15, 3);
  forestPerson(ctx, x, y, s, seed, 'stand');
  forestPerson(ctx, x + 13 * s, y, s, seed + 1, 'camera');
  forestPerson(ctx, x + 40 * s, y, s, seed + 2, 'lean');
}

function trunk(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, h: number, w: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x - w * 0.5 * s, y - h * s, w * s, h * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1 * s;
  ctx.strokeRect(x - w * 0.5 * s, y - h * s, w * s, h * s);
}

function canopyBlob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, line: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ink(ctx, line);
}

export function forestTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, cap = Number.POSITIVE_INFINITY) {
  const picked = layoutPickVariant('tree', 12, variant);
  if (!picked) return;
  s = Number.isFinite(cap) ? layoutCappedScale(picked, s, cap) : layoutScale(picked, s);
  const treeKind = (Number(picked.slice(4)) || 1) - 1;
  if (drawCourseAsset(ctx, `forest-fa-${treeKind + 1}`, x, y, s, 58)) return;
  const kind = treeKind;
  shadow(ctx, x, y + 0.6 * s, (kind < 3 || kind > 8 ? 12 : 16) * s, 2.2 * s);

  if (kind <= 2) {
    const tall = kind === 2 ? 42 : 58;
    const dark = kind === 1 ? '#2f4a30' : '#3d5a32';
    const mid = kind === 1 ? '#3d5c38' : '#4d6a38';
    trunk(ctx, x, y, s, 10, 4.2, '#6b4a32');
    for (let i = 0; i < 4; i++) {
      const top = y - (tall - i * (tall / 5.2)) * s;
      const half = (7 + i * (kind === 2 ? 3.2 : 4.4)) * s;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half, top + 16 * s);
      ctx.lineTo(x - half, top + 16 * s);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? dark : mid;
      ctx.fill();
      ink(ctx, 1.15 * s);
    }
    return;
  }

  if (kind === 6 || kind === 7) {
    trunk(ctx, x, y, s, kind === 6 ? 28 : 34, 3.2, '#f4f0e6');
    ctx.strokeStyle = '#2a1d14';
    ctx.lineWidth = 0.8 * s;
    for (let i = 0; i < 5; i++) {
      const yy = y - (8 + i * 5) * s;
      ctx.beginPath();
      ctx.moveTo(x - 1.4 * s, yy);
      ctx.lineTo(x + 1.2 * s, yy - 1.2 * s);
      ctx.stroke();
    }
    if (kind === 7) {
      ctx.strokeStyle = '#6b4a32';
      ctx.lineWidth = 1.1 * s;
      ctx.beginPath();
      ctx.moveTo(x, y - 22 * s);
      ctx.lineTo(x - 8 * s, y - 30 * s);
      ctx.moveTo(x, y - 18 * s);
      ctx.lineTo(x + 7 * s, y - 28 * s);
      ctx.stroke();
      return;
    }
    canopyBlob(ctx, x, y - 40 * s, 11 * s, 14 * s, '#8fbf62', 1.15 * s);
    canopyBlob(ctx, x - 6 * s, y - 34 * s, 7 * s, 8 * s, '#7aab52', 1 * s);
    canopyBlob(ctx, x + 6 * s, y - 35 * s, 7 * s, 8 * s, '#9dcc6c', 1 * s);
    return;
  }

  if (kind === 8 || kind === 9) {
    trunk(ctx, x, y, s, 8, 3.2, '#6b4a32');
    for (let i = 0; i < 3; i++) {
      const top = y - (28 - i * 7) * s;
      const half = (6 + i * 3.4) * s;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half, top + 12 * s);
      ctx.lineTo(x - half, top + 12 * s);
      ctx.closePath();
      ctx.fillStyle = i === 1 ? '#2c4326' : '#3a5430';
      ctx.fill();
      ink(ctx, 1 * s);
    }
    return;
  }

  const oak = kind === 3 ? '#5f8a45' : kind === 4 ? '#78a852' : '#4e7a3c';
  const oakDark = kind === 5 ? '#3d6230' : '#456c34';
  const wide = kind === 4 ? 1.12 : 1;
  trunk(ctx, x, y, s, 18, 5.4, '#6b4a32');
  ctx.strokeStyle = '#5a4030';
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.moveTo(x, y - 16 * s);
  ctx.quadraticCurveTo(x - 6 * s, y - 22 * s, x - 11 * s, y - 28 * s);
  ctx.moveTo(x, y - 17 * s);
  ctx.quadraticCurveTo(x + 7 * s, y - 23 * s, x + 12 * s, y - 27 * s);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 18 * wide * s, y - 28 * s);
  ctx.quadraticCurveTo(x - 20 * wide * s, y - 40 * s, x - 8 * s, y - 44 * s);
  ctx.quadraticCurveTo(x, y - 52 * s, x + 10 * s, y - 45 * s);
  ctx.quadraticCurveTo(x + 22 * wide * s, y - 40 * s, x + 18 * wide * s, y - 28 * s);
  ctx.quadraticCurveTo(x + 8 * s, y - 22 * s, x, y - 24 * s);
  ctx.quadraticCurveTo(x - 10 * s, y - 22 * s, x - 18 * wide * s, y - 28 * s);
  ctx.closePath();
  ctx.fillStyle = oak;
  ctx.fill();
  ink(ctx, 1.25 * s);
  ctx.fillStyle = oakDark;
  ctx.beginPath();
  ctx.ellipse(x - 7 * s, y - 30 * s, 8 * s, 5 * s, -0.3, 0, Math.PI * 2);
  ctx.ellipse(x + 8 * s, y - 29 * s, 7.5 * s, 4.6 * s, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(42,29,20,0.28)';
  ctx.lineWidth = 0.8 * s;
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y - 40 * s);
  ctx.quadraticCurveTo(x - 2 * s, y - 34 * s, x + 2 * s, y - 39 * s);
  ctx.moveTo(x + 4 * s, y - 36 * s);
  ctx.quadraticCurveTo(x + 8 * s, y - 31 * s, x + 12 * s, y - 34 * s);
  ctx.stroke();
}

export function forestGrove(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number) {
  if (drawCourseAsset(ctx, variant % 2 === 0 ? 'forest-facsoport-a' : 'forest-facsoport-b', x, y, s, 62)) return;
  if (variant % 2 === 0) {
    forestTree(ctx, x - 16 * s, y, s * 0.92, 3);
    forestTree(ctx, x, y + 1 * s, s * 1.05, 1);
    forestTree(ctx, x + 16 * s, y, s * 0.88, 4);
    canopyBlob(ctx, x - 8 * s, y - 4 * s, 10 * s, 4 * s, '#4d6840', 0.9 * s);
    canopyBlob(ctx, x + 10 * s, y - 3 * s, 9 * s, 3.6 * s, '#3f5834', 0.9 * s);
  } else {
    forestTree(ctx, x - 14 * s, y, s, 0);
    forestTree(ctx, x + 2 * s, y + 1 * s, s * 0.9, 8);
    forestTree(ctx, x + 16 * s, y, s * 0.95, 2);
  }
}

export function forestMound(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number) {
  const moundKind = ((variant % 8) + 8) % 8;
  if (drawCourseAsset(ctx, `forest-bucka-${moundKind + 1}`, x, y, s, moundKind >= 6 ? 12 : 18)) return;
  const kind = ((variant % 8) + 8) % 8;
  if (kind === 3) {
    ctx.fillStyle = '#6b4a32';
    ctx.fillRect(x - 5 * s, y - 14 * s, 10 * s, 14 * s);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1 * s;
    ctx.strokeRect(x - 5 * s, y - 14 * s, 10 * s, 14 * s);
    ctx.fillStyle = '#c4a06a';
    ctx.beginPath();
    ctx.ellipse(x, y - 14 * s, 6.2 * s, 2.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 0.9 * s);
    ctx.strokeStyle = '#6b4a32';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(x - 4 * s, y - 2 * s);
    ctx.quadraticCurveTo(x - 12 * s, y + 1 * s, x - 14 * s, y - 1 * s);
    ctx.moveTo(x + 4 * s, y - 2 * s);
    ctx.quadraticCurveTo(x + 11 * s, y + 2 * s, x + 15 * s, y);
    ctx.moveTo(x, y);
    ctx.lineTo(x - 2 * s, y + 3 * s);
    ctx.stroke();
    ctx.fillStyle = '#6f9a4c';
    ctx.beginPath();
    ctx.ellipse(x - 8 * s, y - 1 * s, 4 * s, 1.6 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 9 * s, y, 3.5 * s, 1.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const fill = kind === 4 ? '#8d9a78' : kind === 2 || kind === 6 || kind === 7 ? '#c4a06a' : '#7d9a52';
  const shade = kind === 4 ? '#6e7a5c' : kind >= 6 ? '#a6844e' : '#5f7a3c';
  ctx.beginPath();
  if (kind === 7) {
    ctx.moveTo(x - 22 * s, y);
    ctx.quadraticCurveTo(x - 10 * s, y - 8 * s, x, y - 4 * s);
    ctx.quadraticCurveTo(x + 12 * s, y - 10 * s, x + 22 * s, y);
  } else {
    ctx.moveTo(x - 18 * s, y);
    ctx.quadraticCurveTo(x - 8 * s, y - (kind === 5 ? 7 : 11) * s, x + 2 * s, y - (kind === 2 ? 8 : 10) * s);
    ctx.quadraticCurveTo(x + 12 * s, y - 6 * s, x + 18 * s, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ink(ctx, 1.1 * s);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.ellipse(x + 3 * s, y - 2 * s, 8 * s, 2.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 0 || kind === 4) {
    ctx.fillStyle = '#8d9188';
    for (const [dx, dy, r] of [[-8, -3, 3.2], [2, -5, 3.8], [9, -2, 2.6]] as const) {
      ctx.beginPath();
      ctx.ellipse(x + dx * s, y + dy * s, r * s, r * 0.7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ink(ctx, 0.8 * s);
    }
  }
  if (kind === 0 || kind === 1 || kind === 5) {
    ctx.strokeStyle = '#3f5834';
    ctx.lineWidth = 1 * s;
    for (const dx of [-10, -4, 6, 11]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * s, y - 2 * s);
      ctx.quadraticCurveTo(x + (dx - 1) * s, y - 8 * s, x + (dx + 1) * s, y - 10 * s);
      ctx.stroke();
    }
  }
}

function deerLeg(ctx: CanvasRenderingContext2D, x: number, y: number, hip: number, s: number, lean: number, color: string) {
  const kneeX = x + lean * 0.45 * s;
  const kneeY = hip + (y - hip) * 0.48;
  ctx.beginPath();
  ctx.moveTo(x, hip);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(x + lean * s, y - 1.2 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.1 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8 * s;
  ctx.stroke();
  ctx.fillStyle = '#3a2c24';
  ctx.beginPath();
  ctx.ellipse(x + lean * s + 0.6 * s, y - 0.4 * s, 2 * s, 0.9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function antlers(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.strokeStyle = '#5a4030';
  ctx.lineWidth = 1.7 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 1.2 * s, y);
  ctx.quadraticCurveTo(x - 3 * s, y - 7 * s, x - 2 * s, y - 13 * s);
  ctx.moveTo(x - 2.4 * s, y - 6 * s);
  ctx.lineTo(x - 7 * s, y - 8 * s);
  ctx.moveTo(x - 2.2 * s, y - 10 * s);
  ctx.lineTo(x - 6.5 * s, y - 13 * s);
  ctx.moveTo(x + 1.4 * s, y);
  ctx.quadraticCurveTo(x + 3.4 * s, y - 7 * s, x + 2.2 * s, y - 14 * s);
  ctx.moveTo(x + 2.6 * s, y - 6.5 * s);
  ctx.lineTo(x + 7.2 * s, y - 8.5 * s);
  ctx.moveTo(x + 2.4 * s, y - 10.5 * s);
  ctx.lineTo(x + 6.8 * s, y - 14 * s);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.7 * s;
  ctx.stroke();
}

function deerHead(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  s: number,
  color: string,
  graze: boolean,
  stag: boolean,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(hx, hy, 5.4 * s, 3.8 * s, graze ? 0.35 : -0.15, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1 * s);
  ctx.beginPath();
  ctx.moveTo(hx - 4.2 * s, hy + 0.4 * s);
  ctx.quadraticCurveTo(hx - 8.2 * s, hy + (graze ? 2.2 : 1.2) * s, hx - 7.4 * s, hy + (graze ? 3.4 : 2.2) * s);
  ctx.quadraticCurveTo(hx - 4.6 * s, hy + 2.6 * s, hx - 3.2 * s, hy + 1.4 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 0.85 * s);
  ctx.fillStyle = '#3a2c24';
  ctx.beginPath();
  ctx.ellipse(hx - 7.6 * s, hy + (graze ? 2.8 : 1.8) * s, 1.1 * s, 0.7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(hx - 1.2 * s, hy - 0.5 * s, 0.65 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(hx + 1.6 * s, hy - 4.2 * s, 1.5 * s, 2.8 * s, 0.35, 0, Math.PI * 2);
  ctx.ellipse(hx - 0.6 * s, hy - 4.4 * s, 1.3 * s, 2.5 * s, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.7 * s);
  if (stag && !graze) antlers(ctx, hx + 0.4 * s, hy - 3.2 * s, s);
}

function deerBody(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, belly: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 13 * s, y - 16 * s);
  ctx.quadraticCurveTo(x - 15 * s, y - 22 * s, x - 8 * s, y - 23 * s);
  ctx.quadraticCurveTo(x + 2 * s, y - 25 * s, x + 12 * s, y - 21 * s);
  ctx.quadraticCurveTo(x + 16 * s, y - 18 * s, x + 13 * s, y - 14 * s);
  ctx.quadraticCurveTo(x + 4 * s, y - 11 * s, x - 8 * s, y - 12 * s);
  ctx.quadraticCurveTo(x - 14 * s, y - 13 * s, x - 13 * s, y - 16 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.15 * s);
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(x - 1 * s, y - 15 * s, 7 * s, 2.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4efe4';
  ctx.beginPath();
  ctx.ellipse(x + 13.5 * s, y - 17 * s, 2.1 * s, 2.6 * s, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.7 * s);
}

export function forestStag(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, cap = Number.POSITIVE_INFINITY) {
  const picked = layoutPickVariant('stag', 4, variant);
  if (!picked) return;
  s = Number.isFinite(cap) ? layoutCappedScale(picked, s, cap) : layoutScale(picked, s);
  const kind = (Number(picked.slice(4)) || 1) - 1;
  if (drawCourseAsset(ctx, `forest-szarvas-${kind + 1}`, x, y, s, 36)) return;
  const graze = kind === 1;
  const walk = kind === 2;
  shadow(ctx, x, y + 0.5 * s, 18 * s, 2.1 * s);
  const hip = y - 13 * s;
  deerLeg(ctx, x - 8 * s, y, hip, s, walk ? -2.4 : -0.3, '#8a5a38');
  deerLeg(ctx, x - 3.2 * s, y, hip, s, walk ? 1.6 : 0.4, '#7a4e30');
  deerLeg(ctx, x + 5.5 * s, y, hip, s, walk ? -1.5 : 0.2, '#8a5a38');
  deerLeg(ctx, x + 10 * s, y, hip, s, walk ? 2.2 : 0.5, '#7a4e30');
  deerBody(ctx, x, y, s, '#a56b3c', '#c4925c');

  const neckX = x - 12 * s;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 10 * s, y - 20 * s);
  ctx.quadraticCurveTo(x - 14 * s, y - (graze ? 16 : 26) * s, x - (graze ? 18 : 15) * s, y - (graze ? 9 : 28) * s);
  ctx.stroke();
  ctx.strokeStyle = '#a56b3c';
  ctx.lineWidth = 3 * s;
  ctx.stroke();

  const hx = graze ? x - 20 * s : x - 16 * s;
  const hy = graze ? y - 7 * s : y - 29 * s;
  deerHead(ctx, hx, hy, s, '#a56b3c', graze, true);
  if (graze) {
    ctx.strokeStyle = '#5f8a45';
    ctx.lineWidth = 1.05 * s;
    ctx.beginPath();
    ctx.moveTo(hx - 4 * s, y);
    ctx.quadraticCurveTo(hx - 5 * s, y - 5 * s, hx - 3 * s, y - 7 * s);
    ctx.moveTo(hx + 1 * s, y);
    ctx.lineTo(hx, y - 5 * s);
    ctx.stroke();
  }
}

export function forestRoe(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, variant: number, cap = Number.POSITIVE_INFINITY) {
  const picked = layoutPickVariant('roe', 5, variant);
  if (!picked) return;
  s = Number.isFinite(cap) ? layoutCappedScale(picked, s, cap) : layoutScale(picked, s);
  if (drawCourseAsset(ctx, `forest-z-${picked.slice(3)}`, x, y, s, 30)) return;
  const kind = ((variant % 5) + 5) % 5;
  if (kind === 4) {
    shadow(ctx, x, y + 0.4 * s, 14 * s, 1.8 * s);
    ctx.fillStyle = '#b5794a';
    ctx.beginPath();
    ctx.ellipse(x + 1 * s, y - 6 * s, 12 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 1.05 * s);
    ctx.strokeStyle = '#8a5a38';
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, y - 7 * s);
    ctx.quadraticCurveTo(x - 12 * s, y - 12 * s, x - 14 * s, y - 11 * s);
    ctx.stroke();
    deerHead(ctx, x - 15 * s, y - 12 * s, 0.85 * s, '#b5794a', false, false);
    ctx.fillStyle = '#f4efe4';
    ctx.beginPath();
    ctx.ellipse(x + 12 * s, y - 6 * s, 1.8 * s, 2.1 * s, 0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const fawn = kind === 3;
  const sc = fawn ? s * 0.64 : s;
  const graze = kind === 1;
  const walk = kind === 2;
  shadow(ctx, x, y + 0.4 * sc, 13 * sc, 1.7 * sc);
  const hip = y - 11 * sc;
  deerLeg(ctx, x - 6.5 * sc, y, hip, sc, walk ? -1.8 : -0.2, '#8a5a38');
  deerLeg(ctx, x - 2.4 * sc, y, hip, sc, walk ? 1.2 : 0.3, '#7a4e30');
  deerLeg(ctx, x + 4.2 * sc, y, hip, sc, walk ? -1.1 : 0.15, '#8a5a38');
  deerLeg(ctx, x + 8 * sc, y, hip, sc, walk ? 1.7 : 0.45, '#7a4e30');
  deerBody(ctx, x, y + 2 * sc, sc * 0.86, fawn ? '#c48952' : '#b5794a', '#d4a06a');
  if (fawn) {
    ctx.fillStyle = '#f7f1e4';
    for (const [dx, dy] of [[-4, -15], [1, -13], [5, -16], [-1, -17], [3, -12]] as const) {
      ctx.beginPath();
      ctx.arc(x + dx * sc, y + dy * sc, 0.75 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6 * sc;
  ctx.beginPath();
  ctx.moveTo(x - 8 * sc, y - 16 * sc);
  ctx.quadraticCurveTo(x - 12 * sc, y - (graze ? 13 : 22) * sc, x - (graze ? 15 : 12) * sc, y - (graze ? 8 : 23) * sc);
  ctx.stroke();
  ctx.strokeStyle = fawn ? '#c48952' : '#b5794a';
  ctx.lineWidth = 2.4 * sc;
  ctx.stroke();

  deerHead(
    ctx,
    graze ? x - 16 * sc : x - 13 * sc,
    graze ? y - 6 * sc : y - 24 * sc,
    sc * 0.86,
    fawn ? '#c48952' : '#b5794a',
    graze,
    false,
  );
}

function drawRoadsideGroup(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, hang?: { roadTop: number; roadBot: number }) {
  const pick = layoutPick(hash(seed), [
    { id: 'cheer', weight: 1 },
    { id: 'railGold', weight: 1 },
    { id: 'railRed', weight: 1 },
    { id: 'kids', weight: 1 },
    { id: 'flags', weight: 1 },
    { id: 'bench', weight: 1 },
    { id: 'treeFolk', weight: 1 },
    { id: 'stag', weight: 1 },
    { id: 'roe', weight: 1 },
    { id: 'mound', weight: 1 },
  ]);
  const crowd = pick === 'cheer' || pick === 'railGold' || pick === 'railRed' || pick === 'kids' || pick === 'flags' || pick === 'treeFolk';
  const footOf = (element: string) => {
    if (!hang || !crowd) return y;
    return layoutHangFoot(y, hang.roadTop, hang.roadBot, layoutScale(element, s) / Math.max(0.01, s));
  };
  if (pick === 'cheer') forestCheer(ctx, x, footOf('cheer'), layoutScale('cheer', s), seed);
  else if (pick === 'railGold') forestRailCrowd(ctx, x, footOf('railGold'), layoutScale('railGold', s), seed, 'gold');
  else if (pick === 'railRed') forestRailCrowd(ctx, x, footOf('railRed'), layoutScale('railRed', s), seed, 'red');
  else if (pick === 'kids') forestKids(ctx, x, footOf('kids'), layoutScale('kids', s), seed);
  else if (pick === 'flags') forestFlags(ctx, x, footOf('flags'), layoutScale('flags', s), seed);
  else if (pick === 'bench') forestBench(ctx, x, y, layoutScale('bench', s), seed);
  else if (pick === 'treeFolk') forestTreeFolk(ctx, x, footOf('treeFolk'), layoutScale('treeFolk', s), seed);
  else if (pick === 'stag') forestStag(ctx, x + 8 * s, y, s * 1.05, seed);
  else if (pick === 'roe') forestRoe(ctx, x + 6 * s, y, s * 1.05, seed);
  else if (pick === 'mound') forestMound(ctx, x + 10 * s, y, layoutScale('mound', s * 1.1), seed);
}

export function drawForestHills(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, layer: 'far' | 'mid' | 'near') {
  const r = hash(seed);
  if (layer === 'far') {
    setCoursePaintLayer('far');
    if (!layoutSkip('tree', r, 0.48)) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      forestTree(ctx, x + 20 * s, y, s * 1.05, Math.floor(r * 12));
      ctx.restore();
    }
    return;
  }
  if (layer === 'mid') {
    setCoursePaintLayer('mid');
    forestTree(ctx, x + 16 * s, y, s * 1.35, Math.floor(hash(seed + 1) * 12));
    if (!layoutSkip('tree2', r, 0.62)) forestTree(ctx, x + 48 * s, y + 2, s * 1.15, Math.floor(hash(seed + 2) * 10));
    return;
  }
  setCoursePaintLayer('near');
  forestTree(ctx, x + 18 * s, y, s * 1.05, Math.floor(hash(seed + 3) * 12));
  forestTree(ctx, x + 62 * s, y + 2, s * 0.92, Math.floor(hash(seed + 4) * 12));
  if (!layoutSkip('grove', r, 0.45)) forestGrove(ctx, x + 120 * s, y, layoutScale('grove', s * 0.8), seed);
  if (!layoutSkip('mound', r, 0.78)) forestMound(ctx, x + 40 * s, y + 2, layoutScale('mound', s * 0.7), seed);
}

export function drawForestRoadside(fr: CourseFrame, k: number) {
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const compact = w < 640;
  const s = (compact ? 0.74 : 1.28) * k;

  setCoursePaintLayer('roadTrees');
  forTiles(scroll, 0.55, 150 * k, w, 40, (i, sx) => {
    if (layoutSkip('tree', hash(i * 2.2), 0.18)) return;
    forestTree(ctx, sx + 30 * k, top(sx) - (compact ? 36 : 48) * k, (compact ? 0.7 : 0.95) * 1.5 * k, i);
  });

  setCoursePaintLayer('roadside');
  forTiles(scroll, 0.92, 176 * k, w, 50, (i, sx) => {
    if (hash(i * 1.7) < 0.12) return;
    const y = top(sx) - (compact ? 24 : 6) * k;
    drawRoadsideGroup(ctx, sx + 16 * k, y, s, i, { roadTop: top(sx), roadBot: bot(sx) });
  });
}

export function drawForestForeground(fr: CourseFrame, k: number) {
  const { ctx, w, h, scroll, roadYAt, roadH } = fr;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const verge = Math.max(28, h - bot(w * 0.5));
  const nearS = Math.min(1.48 * k, Math.max(1.02 * k, (verge - 8) / 44));
  const crowdFit = Math.max(1.05 * k, (verge - 4) / 42);
  const crowdS = Math.min(1.48 * 3 * k, Math.max(1.02 * 3 * k, ((verge - 8) / 44) * 3));
  const treeS = Math.min(1.85 * k, Math.max(1.15 * k, (verge - 6) / 42));
  const crowdFootAt = (sx: number) => Math.min(h - 4 * k, bot(sx) + verge - 4 * k);
  const crowdCap = Math.max(crowdFit, (crowdFootAt(w * 0.5) - 8 * k) / 40);

  setCoursePaintLayer('frontMid');
  forTiles(scroll, 1.12, 190 * k, w, 50, (i, sx) => {
    if (hash(i * 2.8) < 0.16) return;
    const foot = Math.min(h - 3 * k, bot(sx) + verge * 0.62);
    const pick = layoutPick(hash(i * 4.1), [
      { id: 'mound', weight: 0.58 },
      { id: 'tree', weight: 0.42 },
    ]);
    if (pick === 'mound') forestMound(ctx, sx + 24 * k, foot, layoutCappedScale('mound', nearS * 1.05, layoutCanvasCap(foot, 18, 8 * k)), i);
    else if (pick === 'tree') {
      const treeFoot = Math.min(h + 4 * k, bot(sx) + verge * 0.9);
      forestTree(ctx, sx + 28 * k, treeFoot, treeS, i + 2, layoutCanvasCap(treeFoot, 58, 8 * k));
    }
  });

  beginCoursePropLayer('frontLife');
  const tunedCrowd = layoutCappedScale('crowd', crowdS, crowdCap);
  forTiles(scroll, 1.24, 420 * k, w, 180, (i, sx) => {
    if (hash(i * 3.3) < 0.1) return;
    const foot = Math.min(h - 5 * k, bot(sx) + Math.max(34 * nearS, verge * 0.74));
    const pick = layoutPick(hash(i * 5.2), [
      { id: 'crowd', weight: 0.36 },
      { id: 'stag', weight: 0.16 },
      { id: 'roe', weight: 0.16 },
      { id: 'mound', weight: 0.32 },
    ]);
    const lifeSize = pick === 'crowd' ? 40 * tunedCrowd : pick === 'stag' ? 36 * nearS : pick === 'roe' ? 30 * nearS : 18 * nearS;
    queueCourseProp(lifeSize, () => {
      setCoursePaintLayer('frontLife');
      if (pick === 'crowd') forestCheer(ctx, sx + 10 * k, Math.min(h - 4 * k, bot(sx) + verge - 4 * k), tunedCrowd, i + 3);
      else if (pick === 'stag') forestStag(ctx, sx + 30 * k, foot, nearS * 1.15, i, layoutCanvasCap(foot, 36, 8 * k));
      else if (pick === 'roe') forestRoe(ctx, sx + 26 * k, foot, nearS * 1.15, i, layoutCanvasCap(foot, 30, 8 * k));
      else if (pick === 'mound') forestMound(ctx, sx + 22 * k, foot, layoutCappedScale('mound', nearS * 1.2, layoutCanvasCap(foot, 18, 8 * k)), i + 1);
    });
  });

  setCoursePaintLayer('frontTrees');
  forTiles(scroll, 1.4, 300 * k, w, 160, (i, sx) => {
    const x = sx + hash(i * 5.3) * 36 * k;
    queueCourseProp(58 * 2.35 * k, () => {
      setCoursePaintLayer('frontTrees');
      forestTree(ctx, x, h + 8 * k, 2.35 * k, i, layoutCanvasCap(h + 8 * k, 58, 8 * k));
    });
    if (!layoutSkip('tree2', hash(i * 2.4), 0.35)) {
      queueCourseProp(58 * 1.9 * k, () => {
        setCoursePaintLayer('frontTrees');
        forestTree(ctx, x + 58 * k, h + 4 * k, 1.9 * k, i + 4, layoutCanvasCap(h + 4 * k, 58, 8 * k));
      });
    }
  });
  flushCoursePropLayer();
}
