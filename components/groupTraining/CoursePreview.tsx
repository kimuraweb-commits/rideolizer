import React, { useEffect, useRef } from 'react';
import { drawCourseBackground, drawCourseForeground, type CourseDesignId, type CourseFrame } from './courseDesigns';
import { onCourseAssetsReady, preloadCourseAssets } from './courseAssets';
import { onCourseLayoutChange, preloadCourseLayout } from './courseLayout';
import { drawCoursePreviewRiders } from './coursePreviewRiders';

const VIEW_W = 960;
const VIEW_H = 540;

export const CoursePreview: React.FC<{
  design: CourseDesignId;
  scroll?: number;
  className?: string;
}> = ({ design, scroll = 360, className }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const paint = () => {
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (cssW < 2 || cssH < 2) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const off = document.createElement('canvas');
      off.width = VIEW_W;
      off.height = VIEW_H;
      const offCtx = off.getContext('2d');
      if (!offCtx) return;

      const roadBase = Math.min(200, Math.max(132, VIEW_H * 0.34));
      const frame: CourseFrame = {
        ctx: offCtx,
        w: VIEW_W,
        h: VIEW_H,
        scroll,
        roadYAt: () => VIEW_H * (design === 'velodrome' ? 0.84 : design === 'coast' ? 0.76 : 0.72),
        roadH: design === 'tuscan' || design === 'coast' ? roadBase * (2 / 3) : roadBase,
        distanceM: scroll * 0.42,
      };
      drawCourseBackground(frame, design);
      drawCoursePreviewRiders(frame, design);
      drawCourseForeground(frame, design);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const scale = Math.max(cssW / VIEW_W, cssH / VIEW_H);
      const drawW = VIEW_W * scale;
      const drawH = VIEW_H * scale;
      ctx.drawImage(off, (cssW - drawW) / 2, (cssH - drawH) * 0.28, drawW, drawH);
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    const stop = onCourseAssetsReady(paint);
    const stopLayout = onCourseLayoutChange(paint);
    void preloadCourseAssets().then(paint);
    void preloadCourseLayout().then(paint);
    return () => {
      observer.disconnect();
      stop();
      stopLayout();
    };
  }, [design, scroll]);

  return <canvas ref={ref} className={className || 'absolute inset-0 h-full w-full'} aria-hidden />;
};
