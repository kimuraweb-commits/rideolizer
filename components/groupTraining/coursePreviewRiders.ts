import type { CourseDesignId, CourseFrame } from './courseDesigns';

function strokeFill(ctx: CanvasRenderingContext2D, fill: string, stroke: string, width: number) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawPreviewCyclist(ctx: CanvasRenderingContext2D, x: number, y: number, accent: string, scale: number) {
  const s = 3.8 * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(-6 * s, 0, 3.4 * s, 0, Math.PI * 2);
  strokeFill(ctx, '#1e293b', '#0f172a', 1.5);
  ctx.beginPath();
  ctx.arc(5.5 * s, 0, 3.4 * s, 0, Math.PI * 2);
  strokeFill(ctx, '#1e293b', '#0f172a', 1.5);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = s * 0.9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-6 * s, 0);
  ctx.lineTo(-1 * s, -4.2 * s);
  ctx.lineTo(4 * s, -3.2 * s);
  ctx.lineTo(5.5 * s, 0);
  ctx.moveTo(-1 * s, -4.2 * s);
  ctx.lineTo(1.5 * s, -1.5 * s);
  ctx.lineTo(-6 * s, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(-3.2 * s, -7.2 * s, 5.2 * s, 4.2 * s);
  strokeFill(ctx, accent, '#0f172a', 1.5);
  ctx.beginPath();
  ctx.rect(-2.2 * s, -3.2 * s, 3.2 * s, 2.8 * s);
  strokeFill(ctx, accent, '#0f172a', 1.5);
  ctx.beginPath();
  ctx.arc(-0.5 * s, -9.2 * s, 2.1 * s, 0, Math.PI * 2);
  strokeFill(ctx, '#f0c8a0', '#0f172a', 1.5);
  ctx.restore();
}

export function drawCoursePreviewRiders(frame: CourseFrame, design: CourseDesignId) {
  const { ctx, w, roadYAt, roadH } = frame;
  const kits = ['#e24b4b', '#3d7ad6', '#f0c43c'];
  kits.forEach((accent, index) => {
    const x = w * (0.38 + index * 0.12);
    const y = roadYAt(x) + (index - 1) * roadH * 0.16;
    ctx.fillStyle = 'rgba(42,29,20,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 28, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawPreviewCyclist(ctx, x, y, accent, design === 'velodrome' ? 1.05 : 0.98);
  });
}
