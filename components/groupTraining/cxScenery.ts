/**
 * Cyclocross pályaelemek: lakókocsik, sátrak, téli szurkolók, büfék,
 * hangosítás, palánkok, szalmabálák és mosóállomás.
 */

import type { CourseFrame } from './tuscanCourse';
import { drawCourseAsset, drawCourseAssetSpan } from './courseAssets';
import { layoutCanvasCap, layoutCappedScale, layoutHangFoot, layoutPick, layoutScale, layoutSkip, setCoursePaintLayer } from './courseLayout';

export type CxPalette = {
  ink: string;
  inkSoft: string;
  trunk: string;
  leaf: string;
  verge: string;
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

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, line: number) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.lineJoin = 'round';
  ctx.strokeRect(x, y, w, h);
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = 'rgba(42,29,20,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function wheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, muddy = false) {
  ctx.fillStyle = '#2c2824';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = muddy ? '#6b5340' : '#cfc6b8';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, Math.max(0.8, r * 0.22));
  if (muddy) {
    ctx.fillStyle = '#5a4030';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.2, y + r * 0.45, r * 0.7, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function windowPane(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, line: number) {
  box(ctx, x, y, w, h, '#d7e4ea', line);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(x + w * 0.12, y + h * 0.14, w * 0.28, h * 0.22);
  ctx.strokeStyle = 'rgba(42,29,20,0.35)';
  ctx.lineWidth = line * 0.7;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.5, y);
  ctx.lineTo(x + w * 0.5, y + h);
  ctx.stroke();
}

function bike(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, frame: string, lean = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  const wheelAt = (wx: number) => {
    ctx.fillStyle = '#2c2824';
    ctx.beginPath();
    ctx.arc(wx, -3.4 * s, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#efe6cf';
    ctx.beginPath();
    ctx.arc(wx, -3.4 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 0.7 * s);
  };
  wheelAt(-6.6 * s);
  wheelAt(6.8 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.3 * s;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-6.6 * s, -3.4 * s);
  ctx.lineTo(-1.4 * s, -9.2 * s);
  ctx.lineTo(3.2 * s, -3.6 * s);
  ctx.closePath();
  ctx.moveTo(-1.4 * s, -9.2 * s);
  ctx.lineTo(4.6 * s, -9 * s);
  ctx.lineTo(6.8 * s, -3.4 * s);
  ctx.stroke();
  ctx.strokeStyle = frame;
  ctx.lineWidth = 1.35 * s;
  ctx.beginPath();
  ctx.moveTo(-6.6 * s, -3.4 * s);
  ctx.lineTo(-1.4 * s, -9.2 * s);
  ctx.lineTo(3.2 * s, -3.6 * s);
  ctx.closePath();
  ctx.moveTo(-1.4 * s, -9.2 * s);
  ctx.lineTo(4.6 * s, -9 * s);
  ctx.lineTo(6.8 * s, -3.4 * s);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.05 * s;
  ctx.beginPath();
  ctx.moveTo(-1.6 * s, -9.2 * s);
  ctx.lineTo(-2.6 * s, -11.2 * s);
  ctx.lineTo(-0.4 * s, -11.4 * s);
  ctx.moveTo(4.6 * s, -9 * s);
  ctx.lineTo(5.4 * s, -11.4 * s);
  ctx.lineTo(8.2 * s, -11 * s);
  ctx.stroke();
  ctx.restore();
}

function flandersLion(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(2.4, -1.2);
  ctx.quadraticCurveTo(5.6, -2.2, 5.2, -5.4);
  ctx.quadraticCurveTo(6.8, -6.6, 5.4, -8.2);
  ctx.quadraticCurveTo(7.6, -7.2, 6.6, -5.2);
  ctx.quadraticCurveTo(7.2, -2.4, 4.2, 0.4);
  ctx.quadraticCurveTo(2.2, 2.2, 0.4, 1.4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(1.1, 0.2, 2.5, 3.1, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1.2, -2.4);
  ctx.lineTo(-2.4, -5.6);
  ctx.lineTo(-3.6, -3.6);
  ctx.lineTo(-4.6, -6.4);
  ctx.lineTo(-5.6, -3.8);
  ctx.lineTo(-7.2, -4.6);
  ctx.lineTo(-6.2, -2.2);
  ctx.lineTo(-8.1, -1.6);
  ctx.lineTo(-6.4, -0.4);
  ctx.lineTo(-7.6, 1.1);
  ctx.lineTo(-5.2, 0.6);
  ctx.lineTo(-4.4, 2.2);
  ctx.lineTo(-2.6, 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-4.3, -1.5, 2.3, 1.9, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-6.2, -1.7);
  ctx.lineTo(-8.6, -1.2);
  ctx.lineTo(-8.3, -0.2);
  ctx.lineTo(-6.1, -0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-1.6, 2.4, 1.5, 4.4);
  ctx.fillRect(1.6, 2.2, 1.5, 4.6);
  ctx.fillRect(-2.1, 6.4, 2.4, 0.9);
  ctx.fillRect(1.2, 6.4, 2.5, 0.9);
  ctx.beginPath();
  ctx.moveTo(-1.4, -0.6);
  ctx.lineTo(-4.6, -1.5);
  ctx.lineTo(-5.2, -0.2);
  ctx.lineTo(-2.2, 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c1272d';
  ctx.beginPath();
  ctx.moveTo(-8.4, -1.15);
  ctx.lineTo(-9.6, -0.7);
  ctx.lineTo(-8.3, -0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-5.3, 0.35, 1.1, 0.45);
  ctx.fillRect(-2.2, 6.35, 1.3, 0.45);
  ctx.fillRect(1.1, 6.35, 1.3, 0.45);
  ctx.restore();
}

type CxPose = 'stand' | 'cheer' | 'beer' | 'fries' | 'mega' | 'lean' | 'flagBe' | 'flagVl' | 'flagCk';

function cxPerson(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, pose: CxPose = 'stand') {
  const coats = ['#3d4f6e', '#6b3d32', '#3f5a45', '#8a6232', '#4a3f38', '#2f4a6a', '#7a3d48', '#5c5348'];
  const pantsList = ['#2c333c', '#3d342c', '#4a5560', '#243044'];
  const skins = ['#f0d2b0', '#e2b48a', '#c48a62', '#f6dcc4'];
  const hairs = ['#3a2a22', '#1d1a18', '#c4a06a', '#8a4b2a', '#6d6258'];
  const coat = coats[Math.floor(hash(seed) * coats.length) % coats.length];
  const pants = pantsList[Math.floor(hash(seed + 2.1) * pantsList.length) % pantsList.length];
  const skin = skins[Math.floor(hash(seed + 0.8) * skins.length) % skins.length];
  const hair = hairs[Math.floor(hash(seed + 1.6) * hairs.length) % hairs.length];
  const beanie = hash(seed + 4.2) > 0.28;
  const scarf = hash(seed + 5.5) > 0.42;
  const kid = hash(seed + 7.7) > 0.88;
  const sc = kid ? s * 0.74 : s;

  shadow(ctx, x, y + 0.6 * sc, 7.2 * sc, 1.8 * sc);

  ctx.fillStyle = '#3a2c24';
  ctx.beginPath();
  ctx.ellipse(x - 2.6 * sc, y - 0.4 * sc, 2.6 * sc, 1.2 * sc, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 2.8 * sc, y - 0.4 * sc, 2.6 * sc, 1.2 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pants;
  ctx.fillRect(x - 4.4 * sc, y - 14 * sc, 3.4 * sc, 13.2 * sc);
  ctx.fillRect(x + 1 * sc, y - 14 * sc, 3.4 * sc, 13.2 * sc);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9 * sc;
  ctx.strokeRect(x - 4.4 * sc, y - 14 * sc, 3.4 * sc, 13.2 * sc);
  ctx.strokeRect(x + 1 * sc, y - 14 * sc, 3.4 * sc, 13.2 * sc);

  const shoulder = y - 28 * sc;
  const hip = y - 14 * sc;

  const hand = (hx: number, hy: number) => {
    ctx.beginPath();
    ctx.arc(hx, hy, 1.7 * sc, 0, Math.PI * 2);
    ctx.fillStyle = skin;
    ctx.fill();
    ink(ctx, 0.8 * sc);
  };
  const arm = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.4 * sc;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = coat;
    ctx.lineWidth = 3.1 * sc;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2 * sc;
    ctx.stroke();
    ctx.strokeStyle = skin;
    ctx.lineWidth = 2.1 * sc;
    ctx.stroke();
    hand(x3, y3);
  };

  if (pose === 'cheer' || pose === 'flagBe' || pose === 'flagVl' || pose === 'flagCk') {
    arm(x - 4.6 * sc, shoulder + 2 * sc, x - 8.2 * sc, shoulder - 4 * sc, x - 9.2 * sc, shoulder - 12 * sc);
  } else if (pose === 'lean') {
    arm(x - 4.6 * sc, shoulder + 3 * sc, x - 7.4 * sc, hip - 2 * sc, x - 6.2 * sc, hip + 1 * sc);
  } else {
    arm(x - 4.6 * sc, shoulder + 2 * sc, x - 7.6 * sc, hip - 1 * sc, x - 7.2 * sc, hip + 3 * sc);
  }

  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 6.2 * sc, hip + 1 * sc);
  ctx.lineTo(x - 5.4 * sc, shoulder);
  ctx.lineTo(x + 5.4 * sc, shoulder);
  ctx.lineTo(x + 6.2 * sc, hip + 1 * sc);
  ctx.quadraticCurveTo(x, hip + 3 * sc, x - 6.2 * sc, hip + 1 * sc);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.15 * sc);
  ctx.fillStyle = 'rgba(42,29,20,0.12)';
  ctx.fillRect(x + 1.4 * sc, shoulder + 1 * sc, 3.6 * sc, hip - shoulder);
  ctx.strokeStyle = 'rgba(42,29,20,0.4)';
  ctx.lineWidth = 0.8 * sc;
  ctx.beginPath();
  ctx.moveTo(x, shoulder + 1 * sc);
  ctx.lineTo(x, hip);
  ctx.stroke();

  if (scarf) {
    ctx.fillStyle = hash(seed + 8) > 0.5 ? '#c4533c' : '#e0b43c';
    ctx.fillRect(x - 4.4 * sc, shoulder - 1.2 * sc, 8.8 * sc, 3.2 * sc);
    ctx.fillRect(x + 2.2 * sc, shoulder + 1.6 * sc, 2.4 * sc, 7 * sc);
    ink(ctx, 0.8 * sc);
  }

  if (pose === 'cheer') {
    arm(x + 4.6 * sc, shoulder + 2 * sc, x + 8.4 * sc, shoulder - 5 * sc, x + 9.2 * sc, shoulder - 13 * sc);
  } else if (pose === 'beer') {
    arm(x + 4.6 * sc, shoulder + 2 * sc, x + 7.2 * sc, shoulder - 2 * sc, x + 8 * sc, shoulder - 8 * sc);
    beerGlass(ctx, x + 9.4 * sc, shoulder - 4 * sc, 0.72 * sc);
  } else if (pose === 'fries') {
    arm(x + 4.6 * sc, shoulder + 2 * sc, x + 7 * sc, shoulder - 1 * sc, x + 7.4 * sc, shoulder - 4 * sc);
    friesCone(ctx, x + 8.4 * sc, shoulder - 1 * sc, 0.7 * sc);
  } else if (pose === 'mega') {
    arm(x + 4.6 * sc, shoulder + 2 * sc, x + 7.4 * sc, shoulder - 3 * sc, x + 8.2 * sc, shoulder - 7 * sc);
    ctx.fillStyle = '#d8d2c6';
    ctx.beginPath();
    ctx.moveTo(x + 8 * sc, shoulder - 9.4 * sc);
    ctx.lineTo(x + 16.5 * sc, shoulder - 12.2 * sc);
    ctx.lineTo(x + 16.5 * sc, shoulder - 4.2 * sc);
    ctx.lineTo(x + 8 * sc, shoulder - 6.4 * sc);
    ctx.closePath();
    ctx.fill();
    ink(ctx, 0.9 * sc);
    ctx.fillStyle = '#8a8478';
    ctx.fillRect(x + 6.4 * sc, shoulder - 8.6 * sc, 2.2 * sc, 3.4 * sc);
  } else if (pose === 'lean') {
    arm(x + 4.6 * sc, shoulder + 3 * sc, x + 7.6 * sc, hip - 1 * sc, x + 8.4 * sc, hip + 1.5 * sc);
  } else if (pose === 'flagBe' || pose === 'flagVl' || pose === 'flagCk') {
    arm(x + 4.6 * sc, shoulder + 2 * sc, x + 6.2 * sc, shoulder - 6 * sc, x + 5.4 * sc, shoulder - 14 * sc);
    handFlag(ctx, x + 5.2 * sc, shoulder - 14 * sc, sc, pose === 'flagBe' ? 'be' : pose === 'flagVl' ? 'vl' : 'ck');
  } else {
    arm(x + 4.6 * sc, shoulder + 2 * sc, x + 7.6 * sc, hip - 1 * sc, x + 7.4 * sc, hip + 3 * sc);
  }

  const headY = shoulder - 7.2 * sc;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(x, headY, 4.1 * sc, 4.4 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1 * sc);
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(x, headY - 1.6 * sc, 4.2 * sc, 2.6 * sc, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (beanie) {
    ctx.fillStyle = hash(seed + 9.1) > 0.5 ? '#c4533c' : '#3d5f86';
    ctx.beginPath();
    ctx.ellipse(x, headY - 2.2 * sc, 4.5 * sc, 3.1 * sc, 0, Math.PI, 0);
    ctx.fill();
    ink(ctx, 0.9 * sc);
    ctx.fillStyle = '#efe6cf';
    ctx.beginPath();
    ctx.arc(x, headY - 5.4 * sc, 1.3 * sc, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 0.7 * sc);
  }
  if (sc >= 0.85) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x - 1.4 * sc, headY + 0.2 * sc, 0.55 * sc, 0, Math.PI * 2);
    ctx.arc(x + 1.5 * sc, headY + 0.2 * sc, 0.55 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, headY + 1.5 * sc, 1.4 * sc, 0.2, Math.PI - 0.2);
    ink(ctx, 0.8 * sc);
  }
}

function handFlag(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, kind: 'be' | 'vl' | 'ck') {
  ctx.beginPath();
  ctx.moveTo(x, y + 16 * s);
  ctx.lineTo(x, y - 2 * s);
  ink(ctx, 1.3 * s);
  const top = y - 1 * s;
  if (kind === 'be') {
    box(ctx, x + 0.6 * s, top - 1 * s, 4.6 * s, 11.4 * s, '#1c1c1c', 0.7 * s);
    box(ctx, x + 5.2 * s, top - 1 * s, 4.6 * s, 11.4 * s, '#f0c43a', 0.7 * s);
    box(ctx, x + 9.8 * s, top - 1 * s, 4.6 * s, 11.4 * s, '#d23b32', 0.7 * s);
  } else if (kind === 'vl') {
    box(ctx, x + 0.6 * s, top - 4 * s, 20 * s, 14.5 * s, '#f6c945', 0.8 * s);
    flandersLion(ctx, x + 10.2 * s, top + 2.4 * s, 0.78 * s);
  } else {
    box(ctx, x + 0.6 * s, top - 1 * s, 15.4 * s, 11 * s, '#f4efe4', 0.8 * s);
    ctx.fillStyle = INK;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r + c) % 2 === 0) ctx.fillRect(x + 0.9 * s + c * 3.7 * s, top - 0.6 * s + r * 3.4 * s, 3.6 * s, 3.3 * s);
      }
    }
  }
}

function beerGlass(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#f3e2a8';
  ctx.beginPath();
  ctx.moveTo(x - 3.2 * s, y - 8 * s);
  ctx.lineTo(x + 3.4 * s, y - 8 * s);
  ctx.lineTo(x + 2.6 * s, y);
  ctx.lineTo(x - 2.4 * s, y);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 0.85 * s);
  ctx.fillStyle = '#fff6dc';
  ctx.beginPath();
  ctx.ellipse(x, y - 8.2 * s, 3.4 * s, 1.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.7 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9 * s;
  ctx.beginPath();
  ctx.arc(x + 4.2 * s, y - 4.2 * s, 2.1 * s, -1.1, 1.1);
  ctx.stroke();
}

function beerBottle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, label: string) {
  ctx.fillStyle = '#6b3a22';
  ctx.beginPath();
  ctx.moveTo(x - 2.2 * s, y);
  ctx.lineTo(x - 2.4 * s, y - 9 * s);
  ctx.lineTo(x - 1.1 * s, y - 12 * s);
  ctx.lineTo(x - 1.1 * s, y - 15 * s);
  ctx.lineTo(x + 1.1 * s, y - 15 * s);
  ctx.lineTo(x + 1.1 * s, y - 12 * s);
  ctx.lineTo(x + 2.4 * s, y - 9 * s);
  ctx.lineTo(x + 2.2 * s, y);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 0.8 * s);
  ctx.fillStyle = '#c4533c';
  ctx.fillRect(x - 1.1 * s, y - 16.2 * s, 2.2 * s, 1.4 * s);
  ctx.fillStyle = '#efe6cf';
  ctx.fillRect(x - 1.8 * s, y - 8.2 * s, 3.6 * s, 3.4 * s);
  if (s >= 0.9) {
    ctx.fillStyle = INK;
    ctx.font = `bold ${Math.max(5, 4.2 * s)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y - 5.6 * s);
    ctx.textAlign = 'left';
  }
}

function friesCone(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#f4efe4';
  ctx.beginPath();
  ctx.moveTo(x - 4.2 * s, y - 7 * s);
  ctx.lineTo(x + 4.2 * s, y - 7 * s);
  ctx.lineTo(x + 2.4 * s, y + 2 * s);
  ctx.lineTo(x - 2.4 * s, y + 2 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 0.8 * s);
  ctx.fillStyle = '#e0b43c';
  for (const dx of [-2.2, -0.6, 1, 2.4]) {
    ctx.fillRect(x + dx * s, y - 12 * s, 1.1 * s, 6.2 * s);
  }
}

export function cxMotorhome(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-lakoauto', x, y, s, 48)) return;
  shadow(ctx, x + 4 * s, y + 1.2 * s, 46 * s, 3 * s);
  wheel(ctx, x - 22 * s, y - 4.2 * s, 4.6 * s, true);
  wheel(ctx, x + 24 * s, y - 4.2 * s, 4.6 * s, true);

  ctx.fillStyle = '#f7f4ee';
  ctx.beginPath();
  ctx.moveTo(x - 38 * s, y - 8 * s);
  ctx.lineTo(x - 40 * s, y - 26 * s);
  ctx.quadraticCurveTo(x - 42 * s, y - 40 * s, x - 28 * s, y - 46 * s);
  ctx.lineTo(x + 8 * s, y - 48 * s);
  ctx.quadraticCurveTo(x + 28 * s, y - 47 * s, x + 36 * s, y - 40 * s);
  ctx.lineTo(x + 42 * s, y - 28 * s);
  ctx.lineTo(x + 42 * s, y - 8 * s);
  ctx.quadraticCurveTo(x + 20 * s, y - 6 * s, x - 38 * s, y - 8 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.4 * s);

  ctx.fillStyle = '#6b5344';
  ctx.beginPath();
  ctx.moveTo(x - 38 * s, y - 8 * s);
  ctx.lineTo(x - 39 * s, y - 16 * s);
  ctx.lineTo(x + 41 * s, y - 16 * s);
  ctx.lineTo(x + 41 * s, y - 8 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e7d3a8';
  ctx.fillRect(x - 38 * s, y - 22 * s, 78 * s, 4.5 * s);
  box(ctx, x - 8 * s, y - 46.5 * s, 16 * s, 5 * s, '#d9d2c4', 0.8 * s);
  ctx.fillStyle = '#b7b0a4';
  ctx.fillRect(x - 5 * s, y - 45 * s, 10 * s, 1.4 * s);

  windowPane(ctx, x - 32 * s, y - 40 * s, 11 * s, 12 * s, 0.9 * s);
  windowPane(ctx, x - 18 * s, y - 40 * s, 10 * s, 12 * s, 0.9 * s);
  windowPane(ctx, x - 5 * s, y - 40 * s, 10 * s, 12 * s, 0.9 * s);
  windowPane(ctx, x + 22 * s, y - 38 * s, 12 * s, 12 * s, 0.9 * s);
  ctx.fillStyle = '#f0d2b0';
  ctx.fillRect(x - 30.5 * s, y - 33 * s, 8 * s, 4 * s);

  box(ctx, x + 8 * s, y - 30 * s, 11 * s, 20 * s, '#f4efe4', 1 * s);
  windowPane(ctx, x + 10 * s, y - 28 * s, 7 * s, 7 * s, 0.7 * s);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x + 16.6 * s, y - 18 * s, 0.8 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f0d36a';
  ctx.beginPath();
  ctx.ellipse(x + 39.5 * s, y - 20 * s, 2.3 * s, 1.7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.7 * s);
  ctx.fillStyle = '#c4533c';
  ctx.fillRect(x - 41 * s, y - 20 * s, 2.4 * s, 3.2 * s);

  ctx.strokeStyle = '#6e675c';
  ctx.lineWidth = 1.3 * s;
  ctx.beginPath();
  ctx.moveTo(x - 40 * s, y - 10 * s);
  ctx.lineTo(x - 40 * s, y - 30 * s);
  ctx.moveTo(x - 48 * s, y - 24 * s);
  ctx.lineTo(x - 32 * s, y - 24 * s);
  ctx.moveTo(x - 48 * s, y - 18 * s);
  ctx.lineTo(x - 32 * s, y - 18 * s);
  ctx.stroke();
  bike(ctx, x - 50 * s, y - 14 * s, 0.62 * s, '#c4533c');
  bike(ctx, x - 40 * s, y - 8 * s, 0.58 * s, '#3d6ea8');
}

export function cxCamper(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-lakokocsi-furgon', x, y, s, 42)) return;
  shadow(ctx, x, y + 1.2 * s, 36 * s, 2.8 * s);
  wheel(ctx, x - 16 * s, y - 4 * s, 4.4 * s, true);
  wheel(ctx, x + 18 * s, y - 4 * s, 4.4 * s, true);

  ctx.fillStyle = '#f7f4ee';
  ctx.beginPath();
  ctx.moveTo(x - 32 * s, y - 7 * s);
  ctx.lineTo(x - 32 * s, y - 30 * s);
  ctx.quadraticCurveTo(x - 30 * s, y - 42 * s, x - 16 * s, y - 43 * s);
  ctx.lineTo(x + 22 * s, y - 42 * s);
  ctx.lineTo(x + 30 * s, y - 34 * s);
  ctx.lineTo(x + 32 * s, y - 8 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.35 * s);

  ctx.fillStyle = '#5a4030';
  ctx.beginPath();
  ctx.moveTo(x - 31 * s, y - 7 * s);
  ctx.lineTo(x - 30 * s, y - 16 * s);
  ctx.lineTo(x + 30 * s, y - 15 * s);
  ctx.lineTo(x + 31 * s, y - 8 * s);
  ctx.closePath();
  ctx.fill();

  windowPane(ctx, x - 26 * s, y - 38 * s, 12 * s, 10 * s, 0.9 * s);
  windowPane(ctx, x + 14 * s, y - 36 * s, 10 * s, 9 * s, 0.9 * s);
  box(ctx, x - 8 * s, y - 36 * s, 18 * s, 24 * s, '#2c2824', 1 * s);
  ctx.fillStyle = '#d9c49a';
  ctx.fillRect(x - 6.5 * s, y - 34 * s, 10 * s, 20 * s);
  cxPerson(ctx, x - 1.5 * s, y - 14 * s, 0.42 * s, 4.2, 'stand');
  ctx.fillStyle = '#8a6232';
  ctx.fillRect(x + 8 * s, y - 14 * s, 10 * s, 2.4 * s);
  ctx.fillRect(x + 10 * s, y - 11 * s, 10 * s, 2.2 * s);
  ctx.fillRect(x + 12 * s, y - 8.2 * s, 10 * s, 2 * s);

  ctx.fillStyle = '#cfc6b4';
  ctx.fillRect(x - 4 * s, y - 42.2 * s, 10 * s, 2.6 * s);
  ctx.fillStyle = '#f0d36a';
  ctx.beginPath();
  ctx.ellipse(x + 29 * s, y - 18 * s, 2 * s, 1.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.7 * s);

  bike(ctx, x + 30 * s, y - 1 * s, 0.95 * s, '#2f6b45');
  ctx.fillStyle = 'rgba(90,140,160,0.5)';
  ctx.beginPath();
  ctx.ellipse(x + 6 * s, y + 1.2 * s, 12 * s, 2.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function cxCaravan(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-utanfuto', x, y, s, 36)) return;
  shadow(ctx, x, y + 1 * s, 34 * s, 2.6 * s);
  wheel(ctx, x - 2 * s, y - 4.2 * s, 4.5 * s);
  wheel(ctx, x + 8 * s, y - 4.2 * s, 4.5 * s);

  ctx.fillStyle = '#efe4cc';
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, y - 8 * s);
  ctx.lineTo(x - 30 * s, y - 28 * s);
  ctx.quadraticCurveTo(x - 26 * s, y - 40 * s, x - 8 * s, y - 41 * s);
  ctx.lineTo(x + 16 * s, y - 40 * s);
  ctx.quadraticCurveTo(x + 30 * s, y - 36 * s, x + 30 * s, y - 24 * s);
  ctx.lineTo(x + 30 * s, y - 8 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.35 * s);

  ctx.fillStyle = '#c9a36a';
  ctx.fillRect(x - 28 * s, y - 26 * s, 56 * s, 3.2 * s);
  ctx.fillStyle = '#8a6232';
  ctx.fillRect(x - 28 * s, y - 18 * s, 56 * s, 1.6 * s);

  windowPane(ctx, x - 18 * s, y - 36 * s, 14 * s, 10 * s, 0.9 * s);
  windowPane(ctx, x + 6 * s, y - 35 * s, 12 * s, 9 * s, 0.9 * s);
  box(ctx, x - 4 * s, y - 26 * s, 8 * s, 16 * s, '#e7d7b4', 0.9 * s);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3 * s;
  ctx.beginPath();
  ctx.moveTo(x + 30 * s, y - 14 * s);
  ctx.lineTo(x + 40 * s, y - 12 * s);
  ctx.stroke();
  ctx.fillStyle = '#8a8478';
  ctx.beginPath();
  ctx.arc(x + 41 * s, y - 12 * s, 1.6 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6b5344';
  ctx.fillRect(x - 22 * s, y - 8 * s, 2 * s, 6 * s);
  ctx.fillRect(x + 18 * s, y - 8 * s, 2 * s, 6 * s);
  ctx.fillStyle = '#5a4030';
  ctx.beginPath();
  ctx.ellipse(x - 4 * s, y + 0.4 * s, 8 * s, 1.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function cxPitTent(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, kind: number) {
  if (drawCourseAsset(ctx, kind % 2 === 1 ? 'cyclocross-kek-sator' : 'cyclocross-piros-sator', x, y, s, 46)) return;
  const blue = kind % 2 === 1;
  shadow(ctx, x, y + 1 * s, 28 * s, 2.4 * s);
  const roof = blue ? '#3d6ea8' : '#c4533c';
  const roofDark = blue ? '#2c527e' : '#9a3b30';
  const valance = blue ? '#e0b43c' : '#a33b32';

  ctx.strokeStyle = '#8a8478';
  ctx.lineWidth = 1.4 * s;
  for (const dx of [-22, 22]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * s, y);
    ctx.lineTo(x + dx * s, y - 32 * s);
    ctx.stroke();
  }

  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x, y - 48 * s);
  ctx.lineTo(x + 28 * s, y - 32 * s);
  ctx.lineTo(x - 28 * s, y - 32 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.25 * s);
  ctx.fillStyle = roofDark;
  ctx.beginPath();
  ctx.moveTo(x, y - 48 * s);
  ctx.lineTo(x + 28 * s, y - 32 * s);
  ctx.lineTo(x + 6 * s, y - 32 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = valance;
  ctx.fillRect(x - 28 * s, y - 32 * s, 56 * s, 4 * s);
  ink(ctx, 0.9 * s);
  ctx.fillStyle = 'rgba(244,239,230,0.35)';
  ctx.fillRect(x - 26 * s, y - 28 * s, 52 * s, 22 * s);

  if (blue) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(x - 16 * s, y - 2 * s);
    ctx.lineTo(x - 14 * s, y - 18 * s);
    ctx.lineTo(x - 8 * s, y - 20 * s);
    ctx.lineTo(x - 6 * s, y - 16 * s);
    ctx.stroke();
    bike(ctx, x - 12 * s, y - 8 * s, 0.62 * s, '#c4533c');
    box(ctx, x - 2 * s, y - 12 * s, 8 * s, 10 * s, '#6b5344', 0.8 * s);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#2c2824';
      ctx.beginPath();
      ctx.ellipse(x + 14 * s, y - 5 * s - i * 4.2 * s, 7.2 * s, 2.3 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cfc6b8';
      ctx.beginPath();
      ctx.ellipse(x + 14 * s, y - 5 * s - i * 4.2 * s, 2.4 * s, 0.9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ink(ctx, 0.7 * s);
    }
  } else {
    box(ctx, x - 18 * s, y - 18 * s, 9 * s, 16 * s, '#e0b43c', 0.9 * s);
    ctx.fillStyle = '#2c2824';
    ctx.fillRect(x - 16 * s, y - 21 * s, 3.2 * s, 3.4 * s);
    ctx.fillStyle = '#8a8478';
    ctx.fillRect(x - 15.2 * s, y - 24 * s, 1.6 * s, 3.2 * s);
    ctx.strokeStyle = '#3d6ea8';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(x - 9 * s, y - 14 * s);
    ctx.quadraticCurveTo(x - 2 * s, y - 8 * s, x + 2 * s, y - 3 * s);
    ctx.stroke();
    bike(ctx, x + 12 * s, y - 1 * s, 0.9 * s, '#3d6ea8');
  }
}

function metalBarrier(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, width: number) {
  ctx.strokeStyle = '#c5c9ce';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.moveTo(x, y - 17 * s);
  ctx.lineTo(x + width, y - 17 * s);
  ctx.moveTo(x, y - 11 * s);
  ctx.lineTo(x + width, y - 11 * s);
  ctx.moveTo(x, y - 5.5 * s);
  ctx.lineTo(x + width, y - 5.5 * s);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.05 * s;
  const posts = Math.max(2, Math.round(width / (16 * s)));
  for (let i = 0; i <= posts; i++) {
    const px = x + (width * i) / posts;
    ctx.beginPath();
    ctx.moveTo(px, y);
    ctx.lineTo(px, y - 18 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - 3 * s, y);
    ctx.lineTo(px + 3 * s, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x, y - 16 * s);
  ctx.lineTo(x + width, y - 16 * s);
  ctx.moveTo(x, y - 10 * s);
  ctx.lineTo(x + width, y - 10 * s);
  ink(ctx, 0.7 * s, 'rgba(42,29,20,0.55)');
}

function woodFence(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, width: number) {
  ctx.fillStyle = '#8a6232';
  ctx.fillRect(x, y - 12 * s, width, 3.2 * s);
  ctx.fillRect(x, y - 6.5 * s, width, 3 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9 * s;
  ctx.strokeRect(x, y - 12 * s, width, 3.2 * s);
  ctx.strokeRect(x, y - 6.5 * s, width, 3 * s);
  for (let px = x; px <= x + width; px += 18 * s) {
    box(ctx, px, y - 16 * s, 2.4 * s, 16 * s, '#6b4a32', 0.8 * s);
  }
}

export function cxCrowd(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, cheer: boolean) {
  if (drawCourseAsset(ctx, cheer ? 'cyclocross-szurkolok' : 'cyclocross-szalagos-szurkolok', x, y, s, 42, 'left')) return;
  const n = 4 + Math.floor(hash(seed) * 2);
  const gap = 13 * s;
  for (let i = 0; i < n; i++) {
    const pose: CxPose = cheer
      ? (hash(seed + i) > 0.45 ? 'cheer' : 'stand')
      : (hash(seed + i * 1.7) > 0.7 ? 'beer' : 'stand');
    cxPerson(ctx, x + i * gap, y, s, seed * 3 + i, pose);
  }
  metalBarrier(ctx, x - 8 * s, y + 1 * s, s, (n - 1) * gap + 16 * s);
}

export function cxFlagGroup(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'cyclocross-zaszlos-szurkolok', x, y, s, 42, 'left')) return;
  const poses: CxPose[] = ['flagBe', 'stand', 'flagVl', 'flagCk', 'cheer'];
  for (let i = 0; i < 5; i++) cxPerson(ctx, x + i * 14 * s, y, s, seed + i * 2, poses[i]);
}

export function cxSnackGroup(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'cyclocross-sor-es-sultkrumpli', x, y, s, 40, 'left')) return;
  cxPerson(ctx, x, y, s, seed, 'fries');
  cxPerson(ctx, x + 14 * s, y, s, seed + 1, 'beer');
  cxPerson(ctx, x + 28 * s, y, s, seed + 2, 'stand');
  cxPerson(ctx, x + 42 * s, y, s, seed + 3, 'fries');
}

export function cxMegaFan(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'cyclocross-hangszoros-szurkolo', x, y, s, 44)) return;
  cxPerson(ctx, x, y, s * 1.05, seed, 'mega');
}

export function cxWoodCrowd(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  if (drawCourseAsset(ctx, 'cyclocross-fakorlatos-szurkolok', x, y, s, 42, 'left')) return;
  for (let i = 0; i < 3; i++) cxPerson(ctx, x + i * 14 * s, y - 1 * s, s, seed + i, 'lean');
  woodFence(ctx, x - 8 * s, y + 1 * s, s, 46 * s);
}

export function cxFrites(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-bier-frites', x, y, s, 48)) return;
  shadow(ctx, x, y + 1 * s, 28 * s, 2.4 * s);
  ctx.fillStyle = '#efe4cc';
  ctx.beginPath();
  ctx.moveTo(x - 26 * s, y - 28 * s);
  ctx.lineTo(x, y - 42 * s);
  ctx.lineTo(x + 26 * s, y - 28 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.2 * s);
  box(ctx, x - 24 * s, y - 28 * s, 48 * s, 28 * s, '#c9a36a', 1.15 * s);
  box(ctx, x - 22 * s, y - 26 * s, 44 * s, 8 * s, '#f4efe4', 0.8 * s);
  ctx.fillStyle = INK;
  ctx.font = `bold ${Math.max(6, 5.4 * s)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('BIER & FRITES', x, y - 20 * s);
  ctx.textAlign = 'left';
  box(ctx, x - 20 * s, y - 16 * s, 28 * s, 12 * s, '#8a6232', 0.8 * s);
  ctx.fillStyle = '#e0b43c';
  ctx.fillRect(x - 16 * s, y - 14 * s, 4 * s, 3 * s);
  ctx.fillRect(x - 10 * s, y - 14 * s, 4 * s, 3 * s);
  beerBottle(ctx, x + 14 * s, y - 6 * s, 0.7 * s, '');
  beerGlass(ctx, x + 18 * s, y - 8 * s, 0.65 * s);
  cxPerson(ctx, x - 30 * s, y, 0.85 * s, 3.2, 'fries');
  cxPerson(ctx, x + 30 * s, y, 0.85 * s, 5.1, 'beer');
  box(ctx, x + 20 * s, y - 12 * s, 8 * s, 6 * s, '#e0b43c', 0.7 * s);
  box(ctx, x + 20 * s, y - 6 * s, 8 * s, 6 * s, '#c4533c', 0.7 * s);
}

export function cxBarrelTable(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-hordos-asztal', x, y, s, 40)) return;
  cxPerson(ctx, x - 16 * s, y, 0.9 * s, 2.4, 'beer');
  cxPerson(ctx, x + 16 * s, y, 0.9 * s, 4.8, 'stand');
  ctx.fillStyle = '#8a6232';
  ctx.beginPath();
  ctx.ellipse(x, y - 16 * s, 10 * s, 3.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - 10 * s, y - 16 * s, 20 * s, 14 * s);
  ctx.beginPath();
  ctx.ellipse(x, y - 2 * s, 10 * s, 3.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1 * s);
  ctx.strokeStyle = 'rgba(42,29,20,0.35)';
  ctx.lineWidth = 0.8 * s;
  ctx.beginPath();
  ctx.moveTo(x - 10 * s, y - 10 * s);
  ctx.lineTo(x + 10 * s, y - 10 * s);
  ctx.stroke();
  beerGlass(ctx, x - 3 * s, y - 16 * s, 0.55 * s);
  beerGlass(ctx, x + 4 * s, y - 16 * s, 0.55 * s);
}

export function cxPicnic(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-piknikasztal', x, y, s, 32)) return;
  ctx.fillStyle = '#8a6232';
  ctx.fillRect(x - 22 * s, y - 14 * s, 44 * s, 3.4 * s);
  ctx.fillRect(x - 26 * s, y - 8 * s, 14 * s, 2.6 * s);
  ctx.fillRect(x + 12 * s, y - 8 * s, 14 * s, 2.6 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1 * s;
  ctx.strokeRect(x - 22 * s, y - 14 * s, 44 * s, 3.4 * s);
  ctx.beginPath();
  ctx.moveTo(x - 16 * s, y - 11 * s);
  ctx.lineTo(x - 20 * s, y);
  ctx.moveTo(x + 16 * s, y - 11 * s);
  ctx.lineTo(x + 20 * s, y);
  ctx.moveTo(x - 20 * s, y - 6 * s);
  ctx.lineTo(x - 24 * s, y);
  ctx.moveTo(x + 20 * s, y - 6 * s);
  ctx.lineTo(x + 24 * s, y);
  ctx.stroke();
  beerGlass(ctx, x - 8 * s, y - 14 * s, 0.6 * s);
  beerGlass(ctx, x, y - 14 * s, 0.6 * s);
  beerBottle(ctx, x + 8 * s, y - 14 * s, 0.62 * s, '');
  friesCone(ctx, x - 2 * s, y - 18 * s, 0.85 * s);
  friesCone(ctx, x + 10 * s, y - 16 * s, 0.75 * s);
}

export function cxDrinks(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-sorok', x, y, s, 28)) return;
  beerGlass(ctx, x - 10 * s, y, 1.05 * s);
  beerGlass(ctx, x - 1 * s, y, 0.95 * s);
  beerBottle(ctx, x + 10 * s, y, 1 * s, 'CX');
  beerBottle(ctx, x + 18 * s, y, 0.92 * s, '');
  box(ctx, x + 26 * s, y - 10 * s, 12 * s, 10 * s, '#e0b43c', 0.8 * s);
  box(ctx, x + 26 * s, y - 5 * s, 12 * s, 5 * s, '#c4533c', 0.8 * s);
  for (let i = 0; i < 3; i++) beerGlass(ctx, x + 42 * s + i * 6 * s, y, 0.55 * s);
}

function horn(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dir: number) {
  ctx.fillStyle = '#cfc6b8';
  ctx.beginPath();
  ctx.moveTo(x, y - 3 * s);
  ctx.lineTo(x + dir * 10 * s, y - 6 * s);
  ctx.lineTo(x + dir * 10 * s, y + 6 * s);
  ctx.lineTo(x, y + 3 * s);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 0.9 * s);
  ctx.fillStyle = '#8a8478';
  ctx.beginPath();
  ctx.ellipse(x + dir * 10 * s, y, 1.6 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.8 * s);
}

export function cxHorns(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-tolcseres-hangszorok', x, y, s, 36)) return;
  for (const dx of [-16, 16]) {
    ctx.fillStyle = '#6b5344';
    ctx.fillRect(x + dx * s - 1.3 * s, y - 36 * s, 2.6 * s, 36 * s);
    ink(ctx, 0.8 * s);
    horn(ctx, x + dx * s, y - 34 * s, s, dx < 0 ? -1 : 1);
    horn(ctx, x + dx * s, y - 26 * s, 0.85 * s, dx < 0 ? -1 : 1);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(x - 16 * s, y - 30 * s);
  ctx.quadraticCurveTo(x, y - 24 * s, x + 16 * s, y - 30 * s);
  ctx.stroke();
}

export function cxSpeakerStack(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-hangfal', x, y, s, 36)) return;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.35 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 1 * s, y - 16 * s);
  ctx.lineTo(x - 10 * s, y);
  ctx.moveTo(x + 1 * s, y - 16 * s);
  ctx.lineTo(x + 9 * s, y);
  ctx.moveTo(x, y - 16 * s);
  ctx.lineTo(x, y - 2 * s);
  ctx.moveTo(x, y - 16 * s);
  ctx.lineTo(x, y - 22 * s);
  ctx.stroke();
  box(ctx, x - 8 * s, y - 40 * s, 16 * s, 20 * s, '#2a2e33', 1.05 * s);
  ctx.fillStyle = '#4e565e';
  ctx.beginPath();
  ctx.arc(x, y - 34 * s, 4.2 * s, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.7 * s);
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath();
  ctx.arc(x, y - 34 * s, 1.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4e565e';
  ctx.beginPath();
  ctx.arc(x, y - 25.5 * s, 2.8 * s, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.7 * s);
  box(ctx, x + 14 * s, y - 13 * s, 18 * s, 13 * s, '#2a2e33', 1 * s);
  ctx.fillStyle = '#4e565e';
  ctx.beginPath();
  ctx.arc(x + 23 * s, y - 6.5 * s, 3.4 * s, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.7 * s);
  ctx.strokeStyle = '#6b5344';
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(x + 8 * s, y - 20 * s);
  ctx.quadraticCurveTo(x + 14 * s, y - 10 * s, x + 16 * s, y - 8 * s);
  ctx.stroke();
}

export function cxPa(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-hangositas', x, y, s, 40)) return;
  cxSpeakerStack(ctx, x - 16 * s, y, 0.9 * s);
  cxSpeakerStack(ctx, x + 18 * s, y, 0.9 * s);
  box(ctx, x - 4 * s, y - 8 * s, 14 * s, 8 * s, '#3a342e', 0.9 * s);
  box(ctx, x + 2 * s, y - 6 * s, 10 * s, 6 * s, '#6b5344', 0.8 * s);
}

export function cxBooth(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-kommentatorfulke', x, y, s, 40)) return;
  shadow(ctx, x, y + 1 * s, 22 * s, 2.2 * s);
  box(ctx, x - 18 * s, y - 28 * s, 36 * s, 28 * s, '#d9c49a', 1.15 * s);
  ctx.fillStyle = '#8a6232';
  ctx.fillRect(x - 20 * s, y - 34 * s, 40 * s, 6 * s);
  ink(ctx, 1 * s);
  box(ctx, x - 14 * s, y - 26 * s, 28 * s, 14 * s, '#d7e4ea', 0.9 * s);
  cxPerson(ctx, x - 6 * s, y - 10 * s, 0.62 * s, 1.4, 'stand');
  cxPerson(ctx, x + 7 * s, y - 10 * s, 0.62 * s, 2.8, 'stand');
  ctx.fillStyle = '#2c3138';
  ctx.fillRect(x + 8 * s, y - 20 * s, 4 * s, 2.2 * s);
  box(ctx, x - 26 * s, y - 12 * s, 8 * s, 12 * s, '#2c3138', 0.8 * s);
  box(ctx, x + 18 * s, y - 12 * s, 8 * s, 12 * s, '#2c3138', 0.8 * s);
}

export function cxFenceHorns(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-keriteses-hangszorok', x, y, s, 40)) return;
  woodFence(ctx, x - 24 * s, y, s, 48 * s);
  cxHorns(ctx, x, y, 0.85 * s);
}

export function cxPlank(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, kind: number) {
  if (drawCourseAsset(ctx, kind % 2 === 0 ? 'cyclocross-palank-a' : 'cyclocross-palank-b', x, y, s, 22)) return;
  shadow(ctx, x, y + 0.8 * s, 22 * s, 2 * s);
  if (kind % 2 === 0) {
    ctx.fillStyle = '#8a6232';
    ctx.beginPath();
    ctx.moveTo(x - 22 * s, y);
    ctx.lineTo(x - 16 * s, y - 16 * s);
    ctx.lineTo(x + 16 * s, y - 16 * s);
    ctx.lineTo(x + 22 * s, y);
    ctx.closePath();
    ctx.fill();
    ink(ctx, 1.15 * s);
    ctx.fillStyle = '#6b4a32';
    ctx.fillRect(x - 18 * s, y - 12 * s, 36 * s, 3.2 * s);
    ctx.fillRect(x - 20 * s, y - 6 * s, 40 * s, 3 * s);
    ctx.fillStyle = '#5a4030';
    ctx.beginPath();
    ctx.ellipse(x, y + 0.5 * s, 16 * s, 1.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    box(ctx, x - 18 * s, y - 18 * s, 3 * s, 18 * s, '#6b4a32', 0.9 * s);
    box(ctx, x + 15 * s, y - 18 * s, 3 * s, 18 * s, '#6b4a32', 0.9 * s);
    ctx.fillStyle = '#8a6232';
    ctx.fillRect(x - 16 * s, y - 16 * s, 32 * s, 3.4 * s);
    ctx.fillRect(x - 16 * s, y - 9 * s, 32 * s, 3.2 * s);
    ink(ctx, 0.8 * s);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(x - 16 * s, y);
    ctx.lineTo(x - 10 * s, y - 8 * s);
    ctx.moveTo(x + 16 * s, y);
    ctx.lineTo(x + 10 * s, y - 8 * s);
    ctx.stroke();
  }
}

export function cxTape(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, red: boolean, width: number) {
  if (drawCourseAssetSpan(ctx, red ? 'cyclocross-piros-szalag' : 'cyclocross-sarga-szalag', x, y, width, 18 * s)) return;
  const posts = Math.max(2, Math.round(width / (28 * s)));
  for (let i = 0; i <= posts; i++) {
    const px = x + (width * i) / posts;
    box(ctx, px - 1.2 * s, y - 16 * s, 2.4 * s, 16 * s, '#c9a36a', 0.7 * s);
  }
  const band = (yy: number) => {
    ctx.beginPath();
    ctx.moveTo(x, yy);
    for (let px = x; px <= x + width; px += 8 * s) {
      ctx.lineTo(px, yy + Math.sin(px * 0.08) * 1.4 * s);
    }
    ctx.strokeStyle = red ? '#d23b32' : '#e0b43c';
    ctx.lineWidth = 2.4 * s;
    ctx.stroke();
    ctx.strokeStyle = red ? '#f4efe4' : INK;
    ctx.lineWidth = 1.1 * s;
    ctx.setLineDash([5 * s, 5 * s]);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  band(y - 14 * s);
  band(y - 8 * s);
}

export function cxHay(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, stacked: boolean) {
  if (drawCourseAsset(ctx, stacked ? 'cyclocross-szalmabala-rakas' : 'cyclocross-szalmabalak', x, y, s, 24)) return;
  const bale = (bx: number, by: number, bw: number, bh: number) => {
    ctx.fillStyle = '#d2b15a';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + 3 * s, by - bh);
    ctx.lineTo(bx + bw - 2 * s, by - bh);
    ctx.lineTo(bx + bw, by);
    ctx.closePath();
    ctx.fill();
    ink(ctx, 1 * s);
    ctx.strokeStyle = '#a6843a';
    ctx.lineWidth = 0.8 * s;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(bx + 2 * s, by - (bh * i) / 4);
      ctx.lineTo(bx + bw - 2 * s, by - (bh * i) / 4);
      ctx.stroke();
    }
    ctx.strokeStyle = '#8a6232';
    ctx.beginPath();
    ctx.moveTo(bx + bw * 0.35, by);
    ctx.lineTo(bx + bw * 0.38, by - bh);
    ctx.moveTo(bx + bw * 0.68, by);
    ctx.lineTo(bx + bw * 0.66, by - bh);
    ctx.stroke();
  };
  shadow(ctx, x + 12 * s, y + 0.6 * s, 18 * s, 1.8 * s);
  if (stacked) {
    bale(x, y, 22 * s, 10 * s);
    bale(x + 16 * s, y, 22 * s, 10 * s);
    bale(x + 8 * s, y - 9 * s, 22 * s, 10 * s);
  } else {
    bale(x, y, 18 * s, 12 * s);
    bale(x + 14 * s, y - 1 * s, 16 * s, 11 * s);
    bale(x + 6 * s, y - 10 * s, 18 * s, 12 * s);
  }
}

export function cxWashGear(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-mosofelszereles', x + 16 * s, y, s, 28)) return;
  box(ctx, x, y - 16 * s, 10 * s, 16 * s, '#e0b43c', 0.9 * s);
  ctx.fillStyle = '#2c2824';
  ctx.fillRect(x + 3 * s, y - 20 * s, 3 * s, 5 * s);
  ctx.strokeStyle = '#3d6ea8';
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(x + 8 * s, y - 12 * s);
  ctx.quadraticCurveTo(x + 16 * s, y - 6 * s, x + 18 * s, y - 2 * s);
  ctx.stroke();
  box(ctx, x + 16 * s, y - 18 * s, 9 * s, 18 * s, '#3d6ea8', 0.9 * s);
  ctx.fillStyle = '#2c2824';
  ctx.fillRect(x + 18.5 * s, y - 22 * s, 3 * s, 5 * s);
  ctx.fillStyle = '#3f5a45';
  ctx.beginPath();
  ctx.ellipse(x + 30 * s, y - 2 * s, 3.2 * s, 4.5 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 36 * s, y - 2 * s, 3.2 * s, 4.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 0.8 * s);
  ctx.fillStyle = 'rgba(90,140,160,0.5)';
  ctx.beginPath();
  ctx.ellipse(x + 14 * s, y + 1 * s, 14 * s, 2.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function cxWashStation(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  if (drawCourseAsset(ctx, 'cyclocross-bike-wash', x + 10 * s, y, s, 42)) return;
  box(ctx, x - 4 * s, y - 28 * s, 28 * s, 8 * s, '#f4efe4', 0.8 * s);
  ctx.fillStyle = INK;
  ctx.font = `bold ${Math.max(5, 4.6 * s)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('BIKE WASH', x + 10 * s, y - 22.5 * s);
  ctx.textAlign = 'left';
  ctx.strokeStyle = '#6b4a32';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(x + 10 * s, y - 20 * s);
  ctx.lineTo(x + 10 * s, y - 8 * s);
  ctx.stroke();
  bike(ctx, x - 16 * s, y - 1 * s, 1 * s, '#c4533c');
  bike(ctx, x + 22 * s, y, 0.95 * s, '#2f6b45', 0.4);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#8a6232' : '#6b4a32';
    ctx.fillRect(x - 8 * s + i * 8 * s, y - 3 * s, 8 * s, 3 * s);
  }
  ctx.fillStyle = 'rgba(90,140,160,0.45)';
  ctx.beginPath();
  ctx.ellipse(x + 8 * s, y + 1.5 * s, 22 * s, 2.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPit(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, kind: number) {
  const pick = layoutPick(hash(kind * 1.7), [
    { id: 'motorhome', weight: 1 },
    { id: 'camper', weight: 1 },
    { id: 'caravan', weight: 1 },
    { id: 'tentRed', weight: 1 },
    { id: 'tentBlue', weight: 1 },
    { id: 'booth', weight: 1 },
    { id: 'pa', weight: 1 },
    { id: 'horns', weight: 1 },
    { id: 'frites', weight: 1 },
    { id: 'barrel', weight: 1 },
    { id: 'picnic', weight: 1 },
    { id: 'fenceHorns', weight: 1 },
  ]);
  if (pick === 'motorhome') cxMotorhome(ctx, x, y, layoutScale('motorhome', s));
  else if (pick === 'camper') cxCamper(ctx, x, y, layoutScale('camper', s * 0.96));
  else if (pick === 'caravan') cxCaravan(ctx, x, y, layoutScale('caravan', s));
  else if (pick === 'tentRed') cxPitTent(ctx, x, y, layoutScale('tentRed', s * 1.05), 0);
  else if (pick === 'tentBlue') cxPitTent(ctx, x, y, layoutScale('tentBlue', s * 1.05), 1);
  else if (pick === 'booth') cxBooth(ctx, x, y, layoutScale('booth', s * 1.1));
  else if (pick === 'pa') cxPa(ctx, x, y, layoutScale('pa', s * 1.05));
  else if (pick === 'horns') cxHorns(ctx, x, y, layoutScale('horns', s * 1.05));
  else if (pick === 'frites') cxFrites(ctx, x, y, layoutScale('frites', s));
  else if (pick === 'barrel') cxBarrelTable(ctx, x, y, layoutScale('barrel', s * 1.05));
  else if (pick === 'picnic') cxPicnic(ctx, x, y, layoutScale('picnic', s * 1.1));
  else if (pick === 'fenceHorns') cxFenceHorns(ctx, x, y, layoutScale('fenceHorns', s * 1.05));
}

export function drawCxBack(fr: CourseFrame, k: number, P: CxPalette) {
  void P;
  const { ctx, w, scroll, roadYAt, roadH, h } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const compact = w < 640;
  const pitS = (compact ? 0.92 : 1.28) * k;
  setCoursePaintLayer('pits');
  forTiles(scroll, 0.42, 380 * k, w, 140, (i, sx) => {
    if (hash(i * 2.3) < 0.12) return;
    const pitX = sx + 90 * k;
    const y = top(pitX) - (compact ? 14 : 22) * k;
    if (y < h * 0.18) return;
    drawPit(ctx, pitX, y, pitS, i);
  });
}

export function drawCxRoadside(fr: CourseFrame, k: number, P: CxPalette) {
  void P;
  const { ctx, w, scroll, roadYAt, roadH } = fr;
  const top = (x: number) => roadYAt(x) - roadH * 0.5;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const compact = w < 640;
  const s = (compact ? 0.95 : 1.5) * k;

  setCoursePaintLayer('roadside');
  forTiles(scroll, 0.95, 210 * k, w, 70, (i, sx) => {
    const y = top(sx) - (compact ? 26 : 4) * k;
    const pick = layoutPick(hash(i * 1.9), [
      { id: 'tape', weight: 0.22 },
      { id: 'crowd', weight: 0.18 },
      { id: 'flags', weight: 0.14 },
      { id: 'snacks', weight: 0.12 },
      { id: 'woodCrowd', weight: 0.1 },
      { id: 'plank', weight: 0.1 },
      { id: 'hay', weight: 0.08 },
      { id: 'mega', weight: 0.06 },
    ]);
    const hang = (element: string, base: number) => layoutHangFoot(y, top(sx), bot(sx), layoutScale(element, base) / Math.max(0.01, base));
    if (pick === 'tape') cxTape(ctx, sx, y, layoutScale('tape', s), i % 2 === 0, 140 * k);
    else if (pick === 'crowd') cxCrowd(ctx, sx + 8 * k, hang('crowd', s), layoutScale('crowd', s), i, i % 2 === 0);
    else if (pick === 'flags') cxFlagGroup(ctx, sx + 6 * k, hang('flags', s * 0.92), layoutScale('flags', s * 0.92), i);
    else if (pick === 'snacks') cxSnackGroup(ctx, sx + 8 * k, y, layoutScale('snacks', s * 0.9), i);
    else if (pick === 'woodCrowd') cxWoodCrowd(ctx, sx + 10 * k, hang('woodCrowd', s), layoutScale('woodCrowd', s), i);
    else if (pick === 'plank') cxPlank(ctx, sx + 24 * k, y + 2 * k, layoutScale('plank', s * 1.05), i);
    else if (pick === 'hay') cxHay(ctx, sx + 16 * k, y + 2 * k, layoutScale('hay', s * 1.05), i % 2 === 0);
    else if (pick === 'mega') cxMegaFan(ctx, sx + 20 * k, hang('mega', s), layoutScale('mega', s), i);
  });
}

export function drawCxForeground(fr: CourseFrame, k: number, P: CxPalette) {
  void P;
  const { ctx, w, h, scroll, roadYAt, roadH } = fr;
  const bot = (x: number) => roadYAt(x) + roadH * 0.5;
  const verge = Math.max(28, h - bot(w * 0.5));
  const nearS = Math.min(1.28 * k, Math.max(0.9 * k, (verge - 8) / 52));
  const crowdFit = Math.max(1.05 * k, (verge - 4) / 42);
  const crowdS = Math.min(1.28 * 3 * k, Math.max(0.9 * 3 * k, ((verge - 8) / 52) * 3));
  const pitS = 1.35 * k;

  setCoursePaintLayer('frontCrowd');
  const crowdFootAt = Math.min(h - 4 * k, bot(w * 0.5) + verge - 4 * k);
  const crowdCap = Math.max(crowdFit, (crowdFootAt - 8 * k) / 40);
  const tunedCrowd = layoutCappedScale('crowd', crowdS, crowdCap);
  forTiles(scroll, 1.18, 460 * k, w, 180, (i, sx) => {
    const foot = Math.min(h - 4 * k, bot(sx) + Math.max(26 * nearS, verge * 0.72));
    const crowdFoot = Math.min(h - 4 * k, bot(sx) + verge - 4 * k);
    const pick = layoutPick(hash(i * 2.6), [
      { id: 'tape', weight: 0.18 },
      { id: 'crowd', weight: 0.18 },
      { id: 'flags', weight: 0.14 },
      { id: 'plank', weight: 0.12 },
      { id: 'hay', weight: 0.12 },
      { id: 'wash', weight: 0.1 },
      { id: 'drinks', weight: 0.08 },
      { id: 'snacks', weight: 0.08 },
    ]);
    if (pick === 'tape') cxTape(ctx, sx, foot, layoutCappedScale('tape', nearS, layoutCanvasCap(foot, 18, 8 * k)), false, 150 * nearS);
    else if (pick === 'crowd') cxCrowd(ctx, sx + 6 * k, crowdFoot, tunedCrowd, i + 4, true);
    else if (pick === 'flags') cxFlagGroup(ctx, sx + 4 * k, crowdFoot, layoutCappedScale('flags', crowdS * 0.95, crowdCap), i);
    else if (pick === 'plank') cxPlank(ctx, sx + 20 * k, foot, layoutCappedScale('plank', nearS * 1.15, layoutCanvasCap(foot, 22, 8 * k)), i);
    else if (pick === 'hay') cxHay(ctx, sx + 12 * k, foot, layoutCappedScale('hay', nearS * 1.1, layoutCanvasCap(foot, 24, 8 * k)), true);
    else if (pick === 'wash') cxWashGear(ctx, sx + 10 * k, foot, layoutCappedScale('wash', nearS, layoutCanvasCap(foot, 28, 8 * k)));
    else if (pick === 'drinks') cxDrinks(ctx, sx + 8 * k, foot, layoutCappedScale('drinks', nearS * 0.9, layoutCanvasCap(foot, 28, 8 * k)));
    else if (pick === 'snacks') cxSnackGroup(ctx, sx + 6 * k, foot, layoutCappedScale('snacks', nearS, layoutCanvasCap(foot, 40, 8 * k)), i);
  });
  setCoursePaintLayer('frontPits');
  forTiles(scroll, 1.2, 420 * k, w, 120, (i, sx) => {
    if (hash(i * 4.4) < 0.28) return;
    const pick = layoutPick(hash(i * 3.1), [
      { id: 'motorhome', weight: 0.25 },
      { id: 'camper', weight: 0.17 },
      { id: 'frites', weight: 0.16 },
      { id: 'wash', weight: 0.14 },
      { id: 'tent', weight: 0.14 },
      { id: 'booth', weight: 0.14 },
    ]);
    const place = (dx: number) => {
      const px = sx + dx * k;
      return { px, foot: Math.min(h - 6 * k, bot(px) + verge - 8 * k) };
    };
    const pitScale = (element: string, foot: number, heightAt1: number) => layoutCappedScale(element, pitS, layoutCanvasCap(foot, heightAt1, 8 * k));
    if (pick === 'motorhome') {
      const at = place(70);
      cxMotorhome(ctx, at.px, at.foot, pitScale('motorhome', at.foot, 48));
    } else if (pick === 'camper') {
      const at = place(64);
      cxCamper(ctx, at.px, at.foot, pitScale('camper', at.foot, 42));
    } else if (pick === 'frites') {
      const at = place(60);
      cxFrites(ctx, at.px, at.foot, pitScale('frites', at.foot, 48));
    } else if (pick === 'wash') {
      const at = place(56);
      cxWashStation(ctx, at.px, at.foot, pitScale('wash', at.foot, 42));
    } else if (pick === 'tent') {
      const at = place(58);
      cxPitTent(ctx, at.px, at.foot, pitScale('tent', at.foot, 46), i);
    } else if (pick === 'booth') {
      const at = place(50);
      cxBooth(ctx, at.px, at.foot, pitScale('booth', at.foot, 40));
    }
  });
}
