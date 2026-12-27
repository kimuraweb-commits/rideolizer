import { CelShadedCyclist3D, type RiderKit } from './celShadedCyclist3d';
import { GlbCyclist3D } from './glbCyclist3d';
import { lookKey } from '../../utils/riderLook';

type RiderRenderer = {
  render: (kit: RiderKit, crankAngle: number) => HTMLCanvasElement;
  dispose: () => void;
};

const snapshots = new Map<string, string>();
const listeners = new Set<() => void>();
const pending = new Set<string>();
let renderer: RiderRenderer | null = null;
let loading: Promise<void> | null = null;

function notify() {
  listeners.forEach((fn) => fn());
}

function capture(active: RiderRenderer, kit: RiderKit): string {
  const source = active.render(kit, 0.7);
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0);
  return canvas.toDataURL('image/png');
}

async function ensureRenderer(): Promise<RiderRenderer | null> {
  if (renderer) return renderer;
  if (loading) {
    await loading;
    return renderer;
  }
  loading = (async () => {
    try {
      renderer = await GlbCyclist3D.load(840, 660);
    } catch {
      try {
        renderer = new CelShadedCyclist3D();
      } catch {
        renderer = null;
      }
    }
  })().finally(() => {
    loading = null;
  });
  await loading;
  return renderer;
}

async function ensureSnapshot(kit: RiderKit): Promise<void> {
  const key = lookKey(kit);
  if (snapshots.has(key) || pending.has(key)) return;
  pending.add(key);
  try {
    const active = await ensureRenderer();
    if (!active) return;
    const url = capture(active, kit);
    if (url) snapshots.set(key, url);
    notify();
  } finally {
    pending.delete(key);
  }
}

export function riderSnapshot(kit: RiderKit): string | null {
  void ensureSnapshot(kit);
  return snapshots.get(lookKey(kit)) || null;
}

export function subscribeRiderSnapshots(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
