/** Útfelület-váltás a világ X mentén, sima átmenettel. */

export const ROAD_BLEND_PX = 168;

export type SurfaceMix<T> = {
  from: T;
  to: T;
  t: number;
};

export function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function mixHex(a: string, b: string, t: number): string {
  const u = Math.max(0, Math.min(1, t));
  const parse = (hex: string) => {
    const n = hex.replace('#', '');
    return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)] as const;
  };
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const ch = (x: number, y: number) => Math.round(x + (y - x) * u).toString(16).padStart(2, '0');
  return `#${ch(ar, br)}${ch(ag, bg)}${ch(ab, bb)}`;
}

/** Ismétlődő szakaszhatáron keveri az előző és a következő felületet. */
export function periodicSurfaceMix<T>(
  worldX: number,
  segment: number,
  blend: number,
  typeAtSeg: (segIndex: number) => T
): SurfaceMix<T> {
  const span = Math.max(1, segment);
  const width = Math.max(1, Math.min(blend, span * 0.45));
  const half = width / 2;
  const index = Math.floor(worldX / span);
  const local = worldX - index * span;
  const current = typeAtSeg(index);
  if (local < half) {
    const prev = typeAtSeg(index - 1);
    if (prev === current) return { from: current, to: current, t: 0 };
    return { from: prev, to: current, t: smoothstep((local + half) / width) };
  }
  if (local > span - half) {
    const next = typeAtSeg(index + 1);
    if (next === current) return { from: current, to: current, t: 0 };
    return { from: current, to: next, t: smoothstep((local - (span - half)) / width) };
  }
  return { from: current, to: current, t: 0 };
}

/** Diszkrét mintavételező (pl. Strade szektor) határán kever. */
export function sampledSurfaceMix<T>(
  x: number,
  blend: number,
  typeAt: (x: number) => T
): SurfaceMix<T> {
  const width = Math.max(8, blend);
  const half = width / 2;
  const left = typeAt(x - half);
  const right = typeAt(x + half);
  if (left === right) return { from: left, to: left, t: 0 };

  let boundary = x;
  const step = 4;
  for (let s = x - half; s <= x + half; s += step) {
    if (typeAt(s) !== left) {
      boundary = s;
      break;
    }
  }
  const to = typeAt(boundary);
  if (to === left) return { from: left, to: left, t: 0 };
  return { from: left, to, t: smoothstep((x - (boundary - half)) / width) };
}

export function mixWeight<T>(mix: SurfaceMix<T>, type: T): number {
  if (mix.from === type && mix.to === type) return 1;
  if (mix.from === type) return 1 - mix.t;
  if (mix.to === type) return mix.t;
  return 0;
}
