/**
 * Pályaasszet-készlet.
 * Alapértelmezés: a palya-svg mappák SVG rajzai.
 * Visszaállítás az eredeti rajzokra:
 *   - cím: ?assets=original
 *   - vagy localStorage rideolizer_course_assets = original
 * Vissza az SVG rajzokra: ?assets=v2
 */

import { layoutPropFits, markCourseProp } from './courseLayout';

export type CourseAssetSet = 'v2' | 'original';

const STORE_KEY = 'rideolizer_course_assets';
const RASTER = 720;

type SpriteMeta = {
  id: string;
  file: string;
};

type LoadedSprite = {
  id: string;
  bx: number;
  by: number;
  bw: number;
  bh: number;
  img: CanvasImageSource;
};

const sprites = new Map<string, LoadedSprite>();
const listeners = new Set<() => void>();
let loadPromise: Promise<void> | null = null;
let ready = false;

export function courseAssetSet(): CourseAssetSet {
  try {
    const query = new URLSearchParams(window.location.search).get('assets');
    if (query === 'original' || query === 'v2') {
      localStorage.setItem(STORE_KEY, query);
      return query;
    }
    const stored = localStorage.getItem(STORE_KEY);
    if (stored === 'original' || stored === 'v2') return stored;
  } catch {
    /* storage or location may be unavailable */
  }
  return 'v2';
}

export function courseAssetsReady(): boolean {
  return courseAssetSet() !== 'v2' || ready;
}

export function onCourseAssetsReady(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function assetUrl(file: string): string {
  const encoded = file.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `/palya-svg/${encoded}`;
}

function contentBounds(canvas: HTMLCanvasElement): { bx: number; by: number; bw: number; bh: number } | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= 12) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { bx: minX, by: minY, bw: maxX - minX + 1, bh: maxY - minY + 1 };
}

function rasterize(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const srcW = img.naturalWidth || RASTER;
  const srcH = img.naturalHeight || RASTER;
  const scale = RASTER / Math.max(srcW, srcH);
  canvas.width = Math.max(1, Math.round(srcW * scale));
  canvas.height = Math.max(1, Math.round(srcH * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function loadSprite(item: SpriteMeta): Promise<void> {
  const response = await fetch(assetUrl(item.file), { cache: 'no-store' });
  if (!response.ok) throw new Error(`asset ${item.id}`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`asset ${item.id}`));
      image.src = url;
    });
    const canvas = rasterize(img);
    const bounds = contentBounds(canvas);
    if (!bounds) throw new Error(`asset ${item.id}`);
    sprites.set(item.id, { id: item.id, img: canvas, ...bounds });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function preloadCourseAssets(): Promise<void> {
  if (courseAssetSet() !== 'v2') return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const response = await fetch('/palya-svg/manifest.json', { cache: 'no-store' });
    const manifest = (await response.json()) as SpriteMeta[];
    await Promise.all(manifest.map((item) => loadSprite(item).catch((error) => {
      console.warn(`A pálya SVG nem töltődött be: ${item.id}`, error);
    })));
    ready = true;
    listeners.forEach((listener) => listener());
  })().catch((error) => {
    loadPromise = null;
    console.warn('A pálya SVG-k nem töltődtek be, marad az eredeti rajz.', error);
  });
  return loadPromise;
}

export function pickCourseAsset(ids: string[], seed: number): string {
  const index = Math.abs(Math.floor(seed)) % ids.length;
  return ids[index];
}

function sprite(id: string): LoadedSprite | null {
  if (courseAssetSet() !== 'v2') return null;
  const loaded = sprites.get(id);
  if (!loaded) {
    if (!ready) void preloadCourseAssets();
    return null;
  }
  return loaded;
}

export function drawCourseAsset(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  scale: number,
  heightAt1: number,
  anchor: 'center' | 'left' = 'center',
): boolean {
  const item = sprite(id);
  const height = heightAt1 * scale;
  if (!item) {
    const width = height * 1.35;
    const dx = anchor === 'left' ? x : x - width / 2;
    if (!layoutPropFits(dx, y - height, width, height)) return true;
    markCourseProp(dx, y - height, width, height);
    return false;
  }
  const width = height * (item.bw / item.bh);
  const dx = anchor === 'left' ? x : x - width / 2;
  if (!layoutPropFits(dx, y - height, width, height)) return true;
  ctx.drawImage(item.img, item.bx, item.by, item.bw, item.bh, dx, y - height, width, height);
  markCourseProp(dx, y - height, width, height);
  return true;
}

export function drawCourseAssetSpan(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  width: number,
  maxHeight: number,
): boolean {
  const item = sprite(id);
  if (!item) {
    const spanW = Math.max(width, maxHeight);
    if (!layoutPropFits(x, y - maxHeight, spanW, maxHeight)) return true;
    markCourseProp(x, y - maxHeight, spanW, maxHeight);
    return false;
  }
  const unitW = Math.max(8, maxHeight * (item.bw / item.bh));
  const unitH = Math.min(maxHeight, unitW * (item.bh / item.bw));
  let cursor = x;
  const end = x + Math.max(width, unitW);
  if (!layoutPropFits(x, y - unitH, Math.max(width, unitW), unitH)) return true;
  while (cursor < end - 1) {
    const drawW = Math.min(unitW, end - cursor);
    const srcW = item.bw * (drawW / unitW);
    ctx.drawImage(item.img, item.bx, item.by, srcW, item.bh, cursor, y - unitH, drawW, unitH);
    cursor += drawW;
  }
  markCourseProp(x, y - unitH, Math.max(width, unitW), unitH);
  return true;
}
