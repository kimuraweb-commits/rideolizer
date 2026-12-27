import React, { useEffect, useRef, useState } from 'react';
import { COURSE_DESIGNS, drawCourseBackground, drawCourseForeground, type CourseDesignId, type CourseFrame } from './courseDesigns';
import { onCourseAssetsReady, preloadCourseAssets } from './courseAssets';
import {
  COURSE_LAYOUT_CATALOG,
  courseHighlightHit,
  courseHighlightMarks,
  courseLayoutCapHit,
  courseLayoutTune,
  layoutScaleMax,
  coursePreviewHasVisible,
  onCourseLayoutChange,
  preloadCourseLayout,
  saveCourseLayout,
  setCourseHighlight,
  setCourseLayoutTune,
  setCoursePreviewFocus,
} from './courseLayout';
import { drawCoursePreviewRiders } from './coursePreviewRiders';

const VIEW_W = 960;
const VIEW_H = 540;

export const CourseEditor: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<CourseDesignId>('tuscan');
  const [layerId, setLayerId] = useState(COURSE_LAYOUT_CATALOG.tuscan[0].id);
  const [elementId, setElementId] = useState(COURSE_LAYOUT_CATALOG.tuscan[0].elements[0].id);
  const [scroll, setScroll] = useState(240);
  const [status, setStatus] = useState('');
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [capNote, setCapNote] = useState('');

  const layers = COURSE_LAYOUT_CATALOG[world];
  const layer = layers.find((item) => item.id === layerId) || layers[0];

  useEffect(() => {
    const stopAssets = onCourseAssetsReady(() => setLayoutVersion((n) => n + 1));
    const stopLayout = onCourseLayoutChange(() => setLayoutVersion((n) => n + 1));
    void preloadCourseAssets();
    void preloadCourseLayout();
    return () => {
      stopAssets();
      stopLayout();
    };
  }, []);

  useEffect(() => {
    const first = COURSE_LAYOUT_CATALOG[world][0];
    setLayerId(first.id);
    setElementId(first.elements[0].id);
  }, [world]);

  useEffect(() => {
    const current = COURSE_LAYOUT_CATALOG[world].find((item) => item.id === layerId) || COURSE_LAYOUT_CATALOG[world][0];
    if (!current.elements.some((item) => item.id === elementId)) setElementId(current.elements[0].id);
  }, [world, layerId, elementId]);

  useEffect(() => {
    const canvas = canvasRef.current;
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
        roadYAt: () => VIEW_H * (world === 'velodrome' ? 0.84 : world === 'coast' ? 0.76 : 0.72),
        roadH: world === 'tuscan' || world === 'coast' ? roadBase * (2 / 3) : roadBase,
        distanceM: scroll * 0.42,
      };
      const paintScene = (scrollAt: number, force: boolean) => {
        frame.scroll = scrollAt;
        frame.distanceM = scrollAt * 0.42;
        offCtx.clearRect(0, 0, VIEW_W, VIEW_H);
        setCoursePreviewFocus(layer.id, elementId, force, VIEW_W, VIEW_H);
        setCourseHighlight('*');
        drawCourseBackground(frame, world);
        drawCoursePreviewRiders(frame, world);
        drawCourseForeground(frame, world);
        offCtx.strokeStyle = '#f6c945';
        offCtx.lineWidth = 3;
        courseHighlightMarks().forEach((mark) => {
          if (elementId && mark.element && mark.element !== elementId) return;
          offCtx.strokeRect(mark.x - 3, mark.y - 3, mark.w + 6, mark.h + 6);
        });
      };
      const sampleVisible = () => Boolean(elementId) && coursePreviewHasVisible(elementId, VIEW_W, VIEW_H);
      paintScene(scroll, false);
      if (elementId && !sampleVisible()) {
        paintScene(scroll, true);
        if (!sampleVisible()) {
          for (let scrollAt = 0; scrollAt <= 2400; scrollAt += 48) {
            paintScene(scrollAt, true);
            if (sampleVisible()) {
              setScroll(scrollAt);
              break;
            }
          }
        }
      }
      setCoursePreviewFocus('', '', false, VIEW_W, VIEW_H);
      setCourseHighlight('');
      const nextCap = layer.elements
        .filter((element) => courseLayoutCapHit(world, layer.id, element.id))
        .map((element) => element.id)
        .join('|');
      setCapNote((current) => (current === nextCap ? current : nextCap));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#1d1a16';
      ctx.fillRect(0, 0, cssW, cssH);
      const scale = Math.min(cssW / VIEW_W, cssH / VIEW_H);
      const drawW = VIEW_W * scale;
      const drawH = VIEW_H * scale;
      ctx.drawImage(off, (cssW - drawW) / 2, (cssH - drawH) / 2, drawW, drawH);
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [world, layer.id, elementId, scroll, layoutVersion]);

  const save = async () => {
    setStatus('Mentés…');
    try {
      await saveCourseLayout();
      setStatus('Mentve a public/course-layout.json fájlba.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'A mentés nem sikerült.');
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-3 p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="nb-title text-3xl">Pályaszerkesztő</h1>
          <p className="text-sm font-bold">A méret, a gyakoriság, a rálógás és az oldalsó margó világonként és parallax rétegenként állítható. Az 1 a mai kinézet. Egy elem dobozára kattintva a pályakép megmutat egy példányt.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="nb-btn" onClick={() => { void save(); }}>Mentés</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {COURSE_DESIGNS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={world === item.id}
            className={`nb-card px-2 py-2 text-left ${world === item.id ? 'bg-[#f6c945] ring-[3px] ring-black' : 'bg-white'}`}
            onClick={() => setWorld(item.id)}
          >
            <div className="text-xs font-black uppercase">{item.label}</div>
            <div className="text-[11px] font-bold">{item.terrain}</div>
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <div className="nb-card overflow-hidden bg-[#1d1a16] p-2">
          <canvas
            ref={canvasRef}
            className="h-[42vh] w-full cursor-pointer lg:h-[68vh]"
            onClick={(event) => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              const rect = canvas.getBoundingClientRect();
              const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
              const drawW = VIEW_W * scale;
              const drawH = VIEW_H * scale;
              const x = (event.clientX - rect.left - (rect.width - drawW) / 2) / scale;
              const y = (event.clientY - rect.top - (rect.height - drawH) / 2) / scale;
              const hit = courseHighlightHit(x, y);
              if (!hit?.element || !hit.layer) return;
              setLayerId(hit.layer);
              setElementId(hit.element);
            }}
          />
          <label className="mt-2 block text-xs font-black uppercase text-white">
            Görgetés
            <input className="mt-1 w-full" type="range" min={0} max={2400} value={scroll} onChange={(event) => setScroll(Number(event.target.value))} />
          </label>
        </div>

        <div className="nb-card max-h-[70vh] space-y-3 overflow-auto p-3">
          <div className="flex flex-wrap gap-1">
            {layers.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`rounded-lg border-[2px] border-black px-2 py-1 text-[11px] font-black uppercase ${layer.id === item.id ? 'bg-[#f6c945]' : 'bg-white'}`}
                onClick={() => setLayerId(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {layer.elements.map((element) => {
            const tune = courseLayoutTune(world, layer.id, element.id);
            const capped = capNote.split('|').includes(element.id);
            return (
              <div
                key={element.id}
                role="button"
                tabIndex={0}
                className={`rounded-xl border-[2px] border-black p-2 ${element.id === elementId ? 'bg-[#f6c945]' : 'bg-white'}`}
                onClick={() => setElementId(element.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setElementId(element.id);
                  }
                }}
              >
                <div className="text-sm font-black">{element.label}</div>
                <label className="mt-1 block text-xs font-bold">
                  Méret {tune.scale.toFixed(2)}
                  <input
                    className="mt-1 w-full"
                    type="range"
                    min={0.2}
                    max={layoutScaleMax(layer.id, element.id)}
                    step={0.05}
                    value={tune.scale}
                    onChange={(event) => setCourseLayoutTune(world, layer.id, element.id, { scale: Number(event.target.value) })}
                  />
                </label>
                <label className="mt-1 block text-xs font-bold">
                  Gyakoriság {tune.density.toFixed(2)}
                  <input
                    className="mt-1 w-full"
                    type="range"
                    min={0}
                    max={3}
                    step={0.05}
                    value={tune.density}
                    onChange={(event) => setCourseLayoutTune(world, layer.id, element.id, { density: Number(event.target.value) })}
                  />
                </label>
                <label className="mt-1 flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={tune.overlap}
                    onChange={(event) => setCourseLayoutTune(world, layer.id, element.id, { overlap: event.target.checked })}
                    onClick={(event) => event.stopPropagation()}
                  />
                  Rálóghat másik elemre
                </label>
                <label className="mt-1 block text-xs font-bold">
                  Oldalsó margó {tune.margin.toFixed(0)}
                  <input
                    className="mt-1 w-full"
                    type="range"
                    min={0}
                    max={80}
                    step={1}
                    value={tune.margin}
                    onChange={(event) => setCourseLayoutTune(world, layer.id, element.id, { margin: Number(event.target.value) })}
                  />
                </label>
                {capped && <p className="mt-1 text-xs font-bold text-[#9f2d2d]">A vászon széle fogja a méretet, ezért ennél nagyobbra nem nő.</p>}
              </div>
            );
          })}
        </div>
      </div>
      {status && <p className="text-sm font-bold">{status}</p>}
    </div>
  );
};
