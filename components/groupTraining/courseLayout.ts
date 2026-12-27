/**
 * Pályaelemek mérete és gyakorisága.
 * A szorzó 1 a mai kinézet. A mentett értékek a public/course-layout.json fájlban vannak.
 */

export type CourseDesignId = 'tuscan' | 'forest' | 'coast' | 'velodrome' | 'cyclocross' | 'classics';

export type LayoutChoice = { id: string; weight: number };

export type LayoutElement = {
  id: string;
  label: string;
};

export type LayoutLayer = {
  id: string;
  label: string;
  elements: LayoutElement[];
};

export type LayoutTune = {
  scale: number;
  density: number;
  overlap: boolean;
  margin: number;
};

type LayoutFile = Partial<Record<CourseDesignId, Record<string, Record<string, Partial<LayoutTune>>>>>;

const listeners = new Set<() => void>();
let tunes: LayoutFile = {};
let loadPromise: Promise<void> | null = null;
let activeWorld: CourseDesignId = 'tuscan';
let activeLayer = '';
let highlightLayer = '';
let marks: Array<{ x: number; y: number; w: number; h: number; element: string; layer: string }> = [];
type PropJob = { size: number; draw: () => void };
let propJobs: PropJob[] | null = null;
let paintedElement = '';
let previewLayer = '';
let previewElement = '';
let previewForce = false;
let previewSampleSeen = false;
let previewViewW = 960;
let previewViewH = 540;
const capHits = new Set<string>();
type OccupiedProp = { x: number; y: number; w: number; h: number; layer: string; margin: number };
let occupied: OccupiedProp[] = [];
let viewK = 1;

function numbered(prefix: string, label: string, count: number): LayoutElement[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${index + 1}`,
    label: `${label} ${index + 1}`,
  }));
}

export const COURSE_LAYOUT_CATALOG: Record<CourseDesignId, LayoutLayer[]> = {
  tuscan: [
    { id: 'far', label: 'Távoli domb', elements: [
      { id: 'hillTown', label: 'Dombtetői házak' },
      { id: 'cypress', label: 'Ciprus' },
    ] },
    { id: 'mid', label: 'Középső domb', elements: [
      ...numbered('house', 'Ház', 8),
      { id: 'bridge', label: 'Híd' },
      { id: 'vineyard', label: 'Szőlő' },
      { id: 'cypress', label: 'Ciprus' },
      { id: 'stream', label: 'Patak' },
      { id: 'hay', label: 'Szénabála' },
    ] },
    { id: 'near', label: 'Közeli domb', elements: [
      ...numbered('house', 'Ház', 8),
      { id: 'cypress', label: 'Ciprus a háznál' },
      { id: 'bridge', label: 'Híd' },
      { id: 'vineyard', label: 'Szőlő' },
      { id: 'pine', label: 'Ernyőfenyő' },
      { id: 'olive', label: 'Olajfa' },
      { id: 'stream', label: 'Patak' },
    ] },
    { id: 'roadside', label: 'Út fölött', elements: [
      { id: 'wall', label: 'Kőfal' },
      { id: 'cypress', label: 'Ciprus' },
      { id: 'pine', label: 'Ernyőfenyő' },
      ...numbered('house', 'Ház', 8),
      ...numbered('car', 'Autó', 5),
      ...numbered('spectator', 'Szurkoló', 6),
    ] },
    { id: 'flowers', label: 'Előtér, virág', elements: [
      { id: 'poppy', label: 'Pipacs' },
      { id: 'sunflower', label: 'Napraforgó' },
    ] },
    { id: 'frontTrees', label: 'Előtér, fák', elements: [
      { id: 'pine', label: 'Ernyőfenyő' },
      { id: 'cypress', label: 'Ciprus' },
    ] },
    { id: 'bushes', label: 'Előtér, bokor', elements: numbered('bush', 'Bokor', 8) },
    { id: 'crowd', label: 'Előtér, szurkoló', elements: numbered('spectator', 'Szurkoló', 6) },
    { id: 'frontCars', label: 'Előtér, autó', elements: numbered('car', 'Autó', 5) },
  ],
  forest: [
    { id: 'far', label: 'Távoli domb', elements: numbered('tree', 'Fa', 12) },
    { id: 'mid', label: 'Középső domb', elements: [
      ...numbered('tree', 'Fa', 12),
    ] },
    { id: 'near', label: 'Közeli domb', elements: [
      ...numbered('tree', 'Fa', 12),
      { id: 'grove', label: 'Facsoport' },
      { id: 'mound', label: 'Bucka' },
    ] },
    { id: 'roadTrees', label: 'Út fölött, fák', elements: numbered('tree', 'Fa', 12) },
    { id: 'roadside', label: 'Út fölött', elements: [
      { id: 'cheer', label: 'Ujjongó szurkolók' },
      { id: 'railGold', label: 'Sárga korlát' },
      { id: 'railRed', label: 'Piros korlát' },
      { id: 'kids', label: 'Gyerekek' },
      { id: 'flags', label: 'Zászlós szurkolók' },
      { id: 'bench', label: 'Pad' },
      { id: 'treeFolk', label: 'Fa melletti szurkolók' },
      ...numbered('stag', 'Szarvas', 4),
      ...numbered('roe', 'Őz', 5),
      { id: 'mound', label: 'Bucka' },
    ] },
    { id: 'frontMid', label: 'Előtér, bucka és fa', elements: [
      { id: 'mound', label: 'Bucka' },
      ...numbered('tree', 'Fa', 12),
    ] },
    { id: 'frontLife', label: 'Előtér', elements: [
      { id: 'crowd', label: 'Szurkolók' },
      ...numbered('stag', 'Szarvas', 4),
      ...numbered('roe', 'Őz', 5),
      { id: 'mound', label: 'Bucka' },
    ] },
    { id: 'frontTrees', label: 'Előtér, közeli fák', elements: [
      ...numbered('tree', 'Nagy fa', 12),
    ] },
  ],
  coast: [
    { id: 'islands', label: 'Tenger, sziget', elements: numbered('island', 'Sziget', 3) },
    { id: 'boats', label: 'Tenger, hajó', elements: [
      ...numbered('sail', 'Vitorlás', 3),
      ...numbered('boat', 'Hajó', 7),
    ] },
    { id: 'farPalms', label: 'Távoli part, pálma', elements: numbered('palm', 'Pálma', 3) },
    { id: 'rocks', label: 'Part, szikla', elements: numbered('rock', 'Szikla', 3) },
    { id: 'bays', label: 'Part, öböl', elements: [{ id: 'bay', label: 'Öböl' }] },
    { id: 'shore', label: 'Part', elements: [
      { id: 'tunnel', label: 'Alagút' },
      { id: 'cliff', label: 'Sziklafal' },
      ...numbered('cafe', 'Kávézó', 3),
      ...numbered('palm', 'Pálma', 3),
      ...numbered('bush', 'Bokor', 8),
      ...numbered('scooter', 'Robogó', 8),
    ] },
    { id: 'foreground', label: 'Előtér', elements: [
      ...numbered('bush', 'Bokor', 8),
      ...numbered('palm', 'Pálma', 3),
      ...numbered('scooter', 'Robogó', 8),
      ...numbered('cafe', 'Kávézó', 3),
    ] },
  ],
  velodrome: [
    { id: 'stand0', label: 'Lelátó, hátsó sor', elements: numbered('spectator', 'Szurkoló', 6) },
    { id: 'stand1', label: 'Lelátó, középső sor', elements: numbered('spectator', 'Szurkoló', 6) },
    { id: 'stand2', label: 'Lelátó, első sor', elements: numbered('spectator', 'Szurkoló', 6) },
  ],
  cyclocross: [
    { id: 'mid', label: 'Középső domb', elements: [{ id: 'pine', label: 'Fenyő' }] },
    { id: 'near', label: 'Közeli domb', elements: [{ id: 'pine', label: 'Fenyő' }] },
    { id: 'pits', label: 'Út fölött, depó', elements: [
      { id: 'motorhome', label: 'Lakóautó' },
      { id: 'camper', label: 'Lakókocsi' },
      { id: 'caravan', label: 'Utánfutó' },
      { id: 'tentRed', label: 'Piros sátor' },
      { id: 'tentBlue', label: 'Kék sátor' },
      { id: 'booth', label: 'Kommentátorfülke' },
      { id: 'pa', label: 'Hangosítás' },
      { id: 'horns', label: 'Tölcséres hangszórók' },
      { id: 'frites', label: 'Sültkrumpli' },
      { id: 'barrel', label: 'Hordós asztal' },
      { id: 'picnic', label: 'Piknikasztal' },
      { id: 'fenceHorns', label: 'Kerítéses hangszórók' },
    ] },
    { id: 'roadside', label: 'Út mellett', elements: [
      { id: 'tape', label: 'Szalag' },
      { id: 'crowd', label: 'Szurkolók' },
      { id: 'flags', label: 'Zászlós szurkolók' },
      { id: 'snacks', label: 'Sör és sültkrumpli' },
      { id: 'woodCrowd', label: 'Palánkos szurkolók' },
      { id: 'plank', label: 'Palánk' },
      { id: 'hay', label: 'Szalmabála' },
      { id: 'mega', label: 'Hangszórós szurkoló' },
    ] },
    { id: 'frontCrowd', label: 'Előtér', elements: [
      { id: 'tape', label: 'Szalag' },
      { id: 'crowd', label: 'Szurkolók' },
      { id: 'flags', label: 'Zászlós szurkolók' },
      { id: 'plank', label: 'Palánk' },
      { id: 'hay', label: 'Szalmabála' },
      { id: 'wash', label: 'Mosófelszerelés' },
      { id: 'drinks', label: 'Sörök' },
      { id: 'snacks', label: 'Sör és sültkrumpli' },
    ] },
    { id: 'frontPits', label: 'Előtér, depó', elements: [
      { id: 'motorhome', label: 'Lakóautó' },
      { id: 'camper', label: 'Lakókocsi' },
      { id: 'frites', label: 'Sültkrumpli' },
      { id: 'wash', label: 'Bringamosó' },
      { id: 'tent', label: 'Sátor' },
      { id: 'booth', label: 'Kommentátorfülke' },
    ] },
  ],
  classics: [
    { id: 'near', label: 'Közeli domb', elements: [
      { id: 'church', label: 'Templom' },
      { id: 'mill', label: 'Szélmalom' },
      { id: 'tree', label: 'Fa' },
    ] },
    { id: 'fields', label: 'Napraforgómező', elements: [{ id: 'field', label: 'Napraforgómező' }] },
    { id: 'backCrowd', label: 'Út fölött, szurkoló', elements: [
      { id: 'crowdKorlat', label: 'Szurkolók korlátnál' },
      { id: 'crowdCsengo', label: 'Szurkolók csengővel' },
      { id: 'crowdUlo', label: 'Ülő szurkolók' },
      { id: 'crowdGyerek', label: 'Ujjongó gyerekek' },
      { id: 'spectator1', label: 'Szurkoló 1' },
      { id: 'spectator2', label: 'Szurkoló 2' },
      { id: 'flag', label: 'Zászló' },
    ] },
    { id: 'backFence', label: 'Út fölött, kerítés', elements: [
      { id: 'fence', label: 'Kerítés' },
      { id: 'flag', label: 'Zászló' },
    ] },
    { id: 'frontFence', label: 'Előtér, kerítés', elements: [{ id: 'fence', label: 'Kerítés' }] },
    { id: 'frontCrowd', label: 'Előtér, szurkoló', elements: [
      { id: 'crowdKorlat', label: 'Szurkolók korlátnál' },
      { id: 'crowdCsengo', label: 'Szurkolók csengővel' },
      { id: 'spectator3', label: 'Szurkoló 3' },
      { id: 'spectator4', label: 'Szurkoló 4' },
      { id: 'crowdGyerek', label: 'Ujjongó gyerekek' },
      { id: 'flag', label: 'Zászló' },
    ] },
    { id: 'frontFlowers', label: 'Előtér, napraforgó', elements: [
      { id: 'flower1', label: 'Napraforgó 1' },
      { id: 'flower3', label: 'Napraforgó 2' },
      { id: 'flower4', label: 'Napraforgó 3' },
      { id: 'flower2', label: 'Kisebb napraforgó' },
    ] },
  ],
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function parentElementId(element: string) {
  const match = element.match(/^(.*?)(\d+)$/);
  return match ? match[1] : '';
}

const FOREGROUND_LAYERS = new Set([
  'flowers', 'frontTrees', 'bushes', 'crowd', 'frontCars',
  'frontMid', 'frontLife', 'foreground', 'frontCrowd', 'frontPits',
  'frontFence', 'frontFlowers',
]);

const SPECTATOR_ELEMENTS = /^(spectator|crowd|cheer|kids|flags|railGold|railRed|treeFolk|woodCrowd|mega)/;

export function layoutScaleMax(layer: string, element: string) {
  if (FOREGROUND_LAYERS.has(layer) || layer.startsWith('stand') || SPECTATOR_ELEMENTS.test(element)) return 8;
  return 4;
}

export function layoutCanvasCap(foot: number, heightAt1: number, inset = 8) {
  return Math.max(0.2, (foot - inset) / Math.max(1, heightAt1));
}

/** Ha a szurkoló a pálya fölött áll, nagyobb méretnél a lába a pályára kerül. */
export function layoutHangFoot(foot: number, roadTop: number, roadBot: number, scale: number) {
  if (!(scale > 1) || foot > roadTop + 4) return foot;
  const t = Math.min(1, (scale - 1) / 7);
  return foot + Math.max(0, roadBot - foot) * t;
}

function tuneOf(world: CourseDesignId, layer: string, element: string): LayoutTune {
  const saved = tunes[world]?.[layer]?.[element] || tunes[world]?.[layer]?.[parentElementId(element)];
  return {
    scale: clamp(Number(saved?.scale ?? 1) || 1, 0.2, layoutScaleMax(layer, element)),
    density: clamp(saved?.density == null ? 1 : Number(saved.density), 0, 3),
    overlap: saved?.overlap !== false,
    margin: clamp(saved?.margin == null ? 0 : Number(saved.margin) || 0, 0, 80),
  };
}

export function courseLayoutTune(world: CourseDesignId, layer: string, element: string): LayoutTune {
  return tuneOf(world, layer, element);
}

export function setCourseLayoutTune(world: CourseDesignId, layer: string, element: string, patch: Partial<LayoutTune>) {
  const current = tuneOf(world, layer, element);
  const next = {
    scale: patch.scale == null ? current.scale : clamp(patch.scale, 0.2, layoutScaleMax(layer, element)),
    density: patch.density == null ? current.density : clamp(patch.density, 0, 3),
    overlap: patch.overlap == null ? current.overlap : Boolean(patch.overlap),
    margin: patch.margin == null ? current.margin : clamp(Number(patch.margin) || 0, 0, 80),
  };
  tunes = {
    ...tunes,
    [world]: {
      ...(tunes[world] || {}),
      [layer]: {
        ...(tunes[world]?.[layer] || {}),
        [element]: next,
      },
    },
  };
  listeners.forEach((listener) => listener());
}

export function courseLayoutFile(): LayoutFile {
  const out: LayoutFile = {};
  (Object.keys(COURSE_LAYOUT_CATALOG) as CourseDesignId[]).forEach((world) => {
    const layers: Record<string, Record<string, LayoutTune>> = {};
    COURSE_LAYOUT_CATALOG[world].forEach((layer) => {
      const elements: Record<string, LayoutTune> = {};
      layer.elements.forEach((element) => {
        const tune = tuneOf(world, layer.id, element.id);
        if (tune.scale !== 1 || tune.density !== 1 || !tune.overlap || tune.margin !== 0) elements[element.id] = tune;
      });
      if (Object.keys(elements).length) layers[layer.id] = elements;
    });
    if (Object.keys(layers).length) out[world] = layers;
  });
  return out;
}

export function onCourseLayoutChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function preloadCourseLayout(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = fetch('/course-layout.json', { cache: 'no-store' })
    .then((response) => (response.ok ? response.json() : {}))
    .then((data) => {
      tunes = data && typeof data === 'object' ? data as LayoutFile : {};
      listeners.forEach((listener) => listener());
    })
    .catch(() => {
      loadPromise = null;
    });
  return loadPromise;
}

export function beginCourseWorld(world: CourseDesignId, viewH = 540) {
  activeWorld = world;
  occupied = [];
  viewK = Math.max(0.75, Math.min(1.35, viewH / 760));
}

function previewKeepsProp(x: number, y: number, w: number, h: number) {
  return previewForce && !previewSampleSeen && previewLayer === activeLayer && paintedElement === previewElement && previewMarkVisible({ x, y, w, h }, previewViewW, previewViewH);
}

/** Ha a rálógás ki van kapcsolva, a margón belül nem kerülhet másik elem mellé ugyanazon a rétegen. */
export function layoutPropFits(x: number, y: number, w: number, h: number) {
  const tune = tuneOf(activeWorld, activeLayer, paintedElement);
  if (tune.overlap || previewKeepsProp(x, y, w, h)) return true;
  const gap = tune.margin * viewK;
  return !occupied.some((item) => {
    if (item.layer !== activeLayer) return false;
    const separated = x + w + gap <= item.x - item.margin || item.x + item.w + item.margin <= x - gap;
    const apart = y + h <= item.y || item.y + item.h <= y;
    return !separated && !apart;
  });
}

function occupyCourseProp(x: number, y: number, w: number, h: number) {
  const tune = tuneOf(activeWorld, activeLayer, paintedElement);
  occupied.push({ x, y, w, h, layer: activeLayer, margin: tune.margin * viewK });
}

export function setCoursePaintLayer(layer: string) {
  activeLayer = layer;
}

export function beginCoursePropLayer(layer: string) {
  activeLayer = layer;
  propJobs = [];
}

export function queueCourseProp(size: number, draw: () => void) {
  const layer = activeLayer;
  const element = paintedElement;
  const run = () => {
    activeLayer = layer;
    paintedElement = element;
    draw();
  };
  if (!propJobs) {
    run();
    return;
  }
  propJobs.push({ size, draw: run });
}

export function flushCoursePropLayer() {
  const jobs = propJobs || [];
  propJobs = null;
  jobs.sort((a, b) => b.size - a.size);
  jobs.forEach((job) => job.draw());
}

export function courseHighlightHit(x: number, y: number) {
  let best: (typeof marks)[number] | null = null;
  for (let index = marks.length - 1; index >= 0; index--) {
    const mark = marks[index];
    if (x < mark.x || x > mark.x + mark.w || y < mark.y || y > mark.y + mark.h) continue;
    if (!best || mark.w * mark.h < best.w * best.h) best = mark;
  }
  return best;
}

export function setCourseHighlight(layer: string) {
  highlightLayer = layer;
  if (layer) {
    marks = [];
    capHits.clear();
  }
}

export function courseHighlightMarks() {
  return marks;
}

export function setCoursePreviewFocus(layer: string, element: string, force: boolean, viewW = 960, viewH = 540) {
  previewLayer = layer;
  previewElement = element;
  previewForce = force;
  previewSampleSeen = false;
  previewViewW = viewW;
  previewViewH = viewH;
  paintedElement = '';
}

function previewMarkVisible(mark: { x: number; y: number; w: number; h: number }, viewW: number, viewH: number) {
  const fullyInside = mark.x >= 48 && mark.x + mark.w <= viewW - 36 && mark.y >= 2 && mark.y + mark.h <= viewH - 2;
  if (fullyInside) return true;
  const cx = mark.x + mark.w / 2;
  const cy = mark.y + mark.h / 2;
  return mark.w > viewW * 0.45 && cx > 40 && cx < viewW - 40 && cy > 12 && cy < viewH - 8;
}

export function coursePreviewHasVisible(element: string, viewW: number, viewH: number) {
  return marks.some((mark) => mark.element === element && previewMarkVisible(mark, viewW, viewH));
}

function notePainted(element: string) {
  paintedElement = element;
}

function previewWants(element: string) {
  return previewForce && !previewSampleSeen && previewElement === element && previewLayer === activeLayer;
}

export function coursePreviewForces(element: string) {
  return previewWants(element);
}

function previewPickId(choices: LayoutChoice[]) {
  if (!previewForce || previewSampleSeen || previewLayer !== activeLayer || !previewElement) return '';
  if (choices.some((choice) => choice.id === previewElement)) return previewElement;
  const parent = parentElementId(previewElement);
  if (parent && choices.some((choice) => choice.id === parent)) return parent;
  if (previewElement === 'hay' && choices.some((choice) => choice.id === 'stream')) return 'stream';
  return '';
}

export function layoutPickVariant(prefix: string, count: number, seed: number): string | null {
  const unit = Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1;
  return layoutPick(unit, Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index + 1}`, weight: 1 })));
}

export function courseLayoutCapHit(world: CourseDesignId, layer: string, element: string) {
  return capHits.has(`${world}/${layer}/${element}`);
}

export function layoutScale(element: string, base: number) {
  notePainted(element);
  return base * tuneOf(activeWorld, activeLayer, element).scale;
}

export function layoutCappedScale(element: string, base: number, cap: number) {
  notePainted(element);
  const tuned = base * tuneOf(activeWorld, activeLayer, element).scale;
  if (tuned > cap + 0.001) capHits.add(`${activeWorld}/${activeLayer}/${element}`);
  return Math.min(tuned, cap);
}

export function layoutDensity(element: string) {
  return tuneOf(activeWorld, activeLayer, element).density;
}

/** hash alatt a skipChance kimarad. A gyakoriság a megjelenés esélyét szorozza. */
export function layoutSkip(element: string, hashValue: number, skipChance: number) {
  notePainted(element);
  if (previewWants(element) || (previewForce && !previewSampleSeen && previewLayer === activeLayer && (parentElementId(previewElement) === element || previewElement.startsWith(element)))) return false;
  const appear = clamp((1 - skipChance) * layoutDensity(element), 0, 1);
  return hashValue >= appear;
}

export function layoutAppearAbove(element: string, hashValue: number, baseAppear: number) {
  notePainted(element);
  if (previewWants(element)) return true;
  const appear = clamp(baseAppear * layoutDensity(element), 0, 1);
  return hashValue > 1 - appear;
}

export function layoutPick(hashValue: number, choices: LayoutChoice[]): string | null {
  const forced = previewPickId(choices);
  if (forced) {
    notePainted(forced === 'stream' && previewElement === 'hay' ? 'hay' : forced);
    return forced;
  }
  const weighted = choices.map((choice) => ({
    id: choice.id,
    weight: Math.max(0, choice.weight) * layoutDensity(choice.id),
  }));
  const sum = weighted.reduce((total, choice) => total + choice.weight, 0);
  if (sum <= 0) return null;
  let cursor = hashValue * sum;
  for (const choice of weighted) {
    cursor -= choice.weight;
    if (cursor <= 0) {
      notePainted(choice.id);
      return choice.id;
    }
  }
  const last = weighted[weighted.length - 1]?.id ?? null;
  if (last) notePainted(last);
  return last;
}

export function markCourseProp(x: number, y: number, w: number, h: number) {
  occupyCourseProp(x, y, w, h);
  if (previewElement && paintedElement === previewElement && previewMarkVisible({ x, y, w, h }, previewViewW, previewViewH)) {
    previewSampleSeen = true;
  }
  if (!highlightLayer || (highlightLayer !== '*' && highlightLayer !== activeLayer)) return;
  marks.push({ x, y, w, h, element: paintedElement, layer: activeLayer });
}

export async function saveCourseLayout(): Promise<void> {
  const body = JSON.stringify(courseLayoutFile());
  const endpoints = ['/course-layout', '/api/course-layout'];
  let lastError = 'A mentés nem sikerült.';
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (response.ok) return;
      lastError = await response.text() || lastError;
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  throw new Error(lastError);
}
