import { kitForIndex, type JerseyStyle, type RiderKit } from '../components/groupTraining/celShadedCyclist3d';

export const JERSEY_STYLES: Array<{ id: JerseyStyle; label: string }> = [
  { id: 'rainbow', label: 'Szivárvány' },
  { id: 'azure', label: 'Kontraszt ujj' },
  { id: 'teal', label: 'Mellcsík' },
  { id: 'solid', label: 'Egyszínű' },
  { id: 'stripes', label: 'Csíkos' },
  { id: 'dots', label: 'Pöttyös' },
  { id: 'split', label: 'Felezett' },
];

export const LOOK_COLORS = [
  '#f7f5ef',
  '#161616',
  '#f6c945',
  '#4ec4e0',
  '#f07167',
  '#3ec6b0',
  '#c9b4f0',
  '#2d6adf',
  '#34b3ad',
  '#a63d2f',
  '#e0c36a',
  '#f97316',
  '#7c3aed',
  '#8fd0f0',
  '#1c1c1c',
  '#ffffff',
];

export interface RiderLook {
  jerseyStyle: JerseyStyle;
  helmet: string;
  bike: string;
  shorts: string;
  jersey: string;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function isJerseyStyle(value: unknown): value is JerseyStyle {
  return JERSEY_STYLES.some((style) => style.id === value);
}

export function parseRiderLook(raw: unknown): RiderLook | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (!isJerseyStyle(value.jerseyStyle)) return null;
  const helmet = String(value.helmet || '');
  const bike = String(value.bike || '');
  const shorts = String(value.shorts || '');
  const jersey = String(value.jersey || '');
  if (![helmet, bike, shorts, jersey].every((color) => HEX.test(color))) return null;
  return { jerseyStyle: value.jerseyStyle, helmet, bike, shorts, jersey };
}

export function lookFromKit(kit: RiderKit): RiderLook {
  return {
    jerseyStyle: kit.jerseyStyle,
    helmet: kit.cap,
    bike: kit.frame,
    shorts: kit.shorts,
    jersey: kit.jersey,
  };
}

export function defaultLook(kitIndex = 0): RiderLook {
  return lookFromKit(kitForIndex(kitIndex));
}

function contrast(hex: string): string {
  const n = hex.replace('#', '');
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.62 ? '#161616' : '#f7f5ef';
}

function mixWhite(hex: string, amount: number): string {
  const n = hex.replace('#', '');
  const mix = (part: number) => Math.round(part + (255 - part) * amount);
  const r = mix(parseInt(n.slice(0, 2), 16));
  const g = mix(parseInt(n.slice(2, 4), 16));
  const b = mix(parseInt(n.slice(4, 6), 16));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function kitFromLook(look: RiderLook, id = 'custom'): RiderKit {
  const accent = contrast(look.jersey) === '#161616' ? look.jersey : look.bike;
  return {
    id,
    jerseyStyle: look.jerseyStyle,
    jersey: look.jersey,
    shorts: look.shorts,
    cap: look.helmet,
    socks: '#f4f4f2',
    sleeve: look.jerseyStyle === 'azure' ? mixWhite(look.jersey, 0.35) : look.jersey,
    accent,
    frame: look.bike,
    rainbow: look.jerseyStyle === 'rainbow',
    chestBand: look.jerseyStyle === 'teal' ? contrast(look.jersey) : undefined,
    pattern: look.jerseyStyle === 'stripes' || look.jerseyStyle === 'dots' || look.jerseyStyle === 'split'
      ? contrast(look.jersey)
      : undefined,
  };
}

export function kitForRider(look: unknown, kitIndex: number): RiderKit {
  const parsed = parseRiderLook(look);
  return parsed ? kitFromLook(parsed, `look-${kitIndex}`) : kitForIndex(kitIndex);
}

export function lookKey(kit: RiderKit): string {
  return [kit.jerseyStyle, kit.jersey, kit.shorts, kit.cap, kit.frame, kit.sleeve, kit.chestBand || '', kit.pattern || ''].join('|');
}
