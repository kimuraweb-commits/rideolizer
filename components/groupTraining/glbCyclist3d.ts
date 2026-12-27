/**
 * A feltöltött "racing position" GLB kerékpáros cel-shaded, animált változata.
 * A modellben nincs csontváz: a lábakat betöltéskor saját csontokra kötjük,
 * a hajtókart, a pedálokat és a kerekeket pedig a hálóból szétválogatva forgatjuk.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type RiderKit } from './celShadedCyclist3d';
import { lookKey } from '../../utils/riderLook';

const MODEL_URL = '/group-game/cyclist.glb?v=1';
const MODEL_SCALE = 0.195;
const GROUND_Y = -1.486;
const WHEEL_RATIO = 2.6;
const OUTLINE = '#2a1d14';

const BB = new THREE.Vector2(-0.2405, -0.6505);
const REAR_HUB = new THREE.Vector3(-1.457, -0.488, 0);
const FRONT_HUB = new THREE.Vector3(1.468, -0.488, 0);

type LegSpec = {
  hip: THREE.Vector2;
  knee: THREE.Vector2;
  ankle: THREE.Vector2;
  toe: THREE.Vector2;
  pedal: THREE.Vector2;
  z: number;
};

const LEG_R: LegSpec = {
  hip: new THREE.Vector2(-0.75, 1.6),
  knee: new THREE.Vector2(0.27, 1.32),
  ankle: new THREE.Vector2(-0.27, 0.38),
  toe: new THREE.Vector2(0.2, -0.06),
  pedal: new THREE.Vector2(-0.155, -0.118),
  z: 0.47,
};

const LEG_L: LegSpec = {
  hip: new THREE.Vector2(-0.75, 1.6),
  knee: new THREE.Vector2(-0.55, 0.55),
  ankle: new THREE.Vector2(-0.58, -0.62),
  toe: new THREE.Vector2(-0.06, -1.1),
  pedal: new THREE.Vector2(-0.326, -1.183),
  z: -0.45,
};

type Segment = { a: THREE.Vector3; b: THREE.Vector3; bone: number };

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function legSegments(leg: LegSpec, boneBase: number): Segment[] {
  const hip = v3(leg.hip.x, leg.hip.y, leg.z);
  const knee = v3(leg.knee.x, leg.knee.y, leg.z);
  const ankle = v3(leg.ankle.x, leg.ankle.y, leg.z);
  const toe = v3(leg.toe.x, leg.toe.y, leg.z);
  return [
    { a: hip.clone().lerp(knee, 0.2), b: knee, bone: boneBase },
    { a: knee, b: ankle, bone: boneBase + 1 },
    { a: ankle, b: toe, bone: boneBase + 2 },
  ];
}

const STATIC_SEGMENTS: Segment[] = [
  { a: v3(-0.9, 1.7, 0), b: v3(0.45, 2.35, 0), bone: 0 },
  { a: v3(-0.9, 1.75, 0.4), b: v3(-0.2, 2.15, 0.35), bone: 0 },
  { a: v3(-0.9, 1.75, -0.4), b: v3(-0.2, 2.15, -0.35), bone: 0 },
  { a: v3(0.5, 2.4, 0), b: v3(0.95, 2.85, 0), bone: 0 },
  { a: v3(0.45, 2.25, 0.6), b: v3(1.0, 1.75, 0.75), bone: 0 },
  { a: v3(1.0, 1.75, 0.75), b: v3(1.6, 1.2, 0.7), bone: 0 },
  { a: v3(0.45, 2.25, -0.6), b: v3(1.0, 1.75, -0.75), bone: 0 },
  { a: v3(1.0, 1.75, -0.75), b: v3(1.6, 1.2, -0.7), bone: 0 },
];

const SEGMENTS: Segment[] = [
  ...STATIC_SEGMENTS,
  ...legSegments(LEG_R, 1),
  ...legSegments(LEG_L, 4),
];

const RAINBOW_BANDS = ['#3f6fb0', '#b8402f', '#2a2420', '#e2b53c', '#4f8a4a'];

type GltfCache = {
  scene: THREE.Group;
  skinPixels: ImageData | null;
};

let gltfPromise: Promise<GltfCache> | null = null;

function loadModel(): Promise<GltfCache> {
  if (!gltfPromise) {
    gltfPromise = new GLTFLoader().loadAsync(MODEL_URL).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      let skinPixels: ImageData | null = null;
      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || skinPixels || !mesh.name.startsWith('UMesh_Figure')) return;
        const map = (mesh.material as THREE.MeshStandardMaterial).map;
        const img = map?.image as CanvasImageSource & { width: number; height: number } | undefined;
        if (!img || !img.width) return;
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const cx = c.getContext('2d', { willReadFrequently: true });
        if (!cx) return;
        cx.drawImage(img, 0, 0);
        skinPixels = cx.getImageData(0, 0, c.width, c.height);
      });
      return { scene: gltf.scene, skinPixels };
    });
    gltfPromise.catch(() => { gltfPromise = null; });
  }
  return gltfPromise;
}

function makeGradientMap(): THREE.DataTexture {
  const data = new Uint8Array([
    118, 104, 92, 255,
    190, 178, 160, 255,
    255, 250, 238, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function outlineMaterial(width: number): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
#ifdef USE_SKINNING
  transformed += normalize(objectNormal) * ${width.toFixed(4)};
#else
  transformed += normalize(normal) * ${width.toFixed(4)};
#endif`
    );
  };
  mat.customProgramCacheKey = () => `outline-${width.toFixed(4)}`;
  return mat;
}

function distToSegment(p: THREE.Vector3, s: Segment, tmp: THREE.Vector3): number {
  const ab = tmp.subVectors(s.b, s.a);
  const lenSq = ab.lengthSq();
  const t = lenSq > 0 ? THREE.MathUtils.clamp(
    ((p.x - s.a.x) * ab.x + (p.y - s.a.y) * ab.y + (p.z - s.a.z) * ab.z) / lenSq, 0, 1
  ) : 0;
  const dx = p.x - (s.a.x + ab.x * t);
  const dy = p.y - (s.a.y + ab.y * t);
  const dz = p.z - (s.a.z + ab.z * t);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function dist2d(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const t = THREE.MathUtils.clamp(((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby), 0, 1);
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

/** Háromszögenkénti szétválogatás: ugyanazokat az attribútumokat használja, csak az index más. */
function splitByTriangle(
  geo: THREE.BufferGeometry,
  groups: number,
  classify: (cx: number, cy: number, cz: number) => number
): THREE.BufferGeometry[] {
  const pos = geo.attributes.position;
  const index = geo.index;
  const triCount = index ? index.count / 3 : pos.count / 3;
  const lists: number[][] = Array.from({ length: groups }, () => []);
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
    lists[classify(cx, cy, cz)].push(i0, i1, i2);
  }
  return lists.map((list) => {
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(geo.attributes)) g.setAttribute(name, geo.attributes[name]);
    g.setIndex(list);
    return g;
  });
}

type Region = 'jersey' | 'sleeve' | 'shorts' | 'helmet' | 'socks' | 'shoe' | 'keep';

function classifyRegion(r: number, g: number, b: number, x: number, y: number, z: number): Region {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max / 255;
  const s = max > 0 ? (max - min) / max : 0;
  let hue = 0;
  if (max !== min) {
    if (max === r) hue = ((g - b) / (max - min)) * 60;
    else if (max === g) hue = (2 + (b - r) / (max - min)) * 60;
    else hue = (4 + (r - g) / (max - min)) * 60;
    if (hue < 0) hue += 360;
  }
  if (v < 0.12) return 'keep';
  if (s < 0.16 && v > 0.68) {
    if (y < 1.0) return 'shoe';
    return x > 0.3 && Math.abs(z) > 0.45 ? 'sleeve' : 'jersey';
  }
  if (hue > 165 && hue < 235 && s > 0.2) {
    if (y > 2.3) return 'helmet';
    if (y < 1.0) return 'socks';
  }
  if (hue > 5 && hue < 45 && (s > 0.52 || v < 0.72) && y < 2.3 && y > 0.75) return 'shorts';
  return 'keep';
}

/** Többségi szavazás a szomszédok között: eltünteti a festett textúra apró pöttyeit. */
function smoothRegions(regions: Region[], index: THREE.BufferAttribute | null, passes = 2): void {
  if (!index) return;
  const neighbors: number[][] = Array.from({ length: regions.length }, () => []);
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t);
    const b = index.getX(t + 1);
    const c = index.getX(t + 2);
    neighbors[a].push(b, c);
    neighbors[b].push(a, c);
    neighbors[c].push(a, b);
  }
  const counts = new Map<Region, number>();
  for (let pass = 0; pass < passes; pass++) {
    const next = regions.slice();
    for (let i = 0; i < regions.length; i++) {
      const list = neighbors[i];
      if (list.length < 3) continue;
      counts.clear();
      for (const n of list) counts.set(regions[n], (counts.get(regions[n]) || 0) + 1);
      let best = regions[i];
      let bestCount = 0;
      counts.forEach((cnt, r) => { if (cnt > bestCount) { best = r; bestCount = cnt; } });
      if (best !== regions[i] && bestCount >= list.length * 0.6) next[i] = best;
    }
    for (let i = 0; i < regions.length; i++) regions[i] = next[i];
  }
}

function kitColorArray(
  kit: RiderKit,
  regions: Region[],
  samples: Float32Array,
  positions: THREE.BufferAttribute | THREE.InterleavedBufferAttribute
): Float32Array {
  const out = new Float32Array(regions.length * 3);
  const c = new THREE.Color();
  const palette: Record<Exclude<Region, 'keep'>, THREE.Color> = {
    jersey: new THREE.Color(kit.jersey),
    sleeve: new THREE.Color(kit.sleeve),
    shorts: new THREE.Color(kit.shorts),
    helmet: new THREE.Color(kit.cap),
    socks: new THREE.Color(kit.socks),
    shoe: new THREE.Color('#efe6d2'),
  };
  const bands = RAINBOW_BANDS.map((h) => new THREE.Color(h));
  const chest = kit.chestBand ? new THREE.Color(kit.chestBand) : null;
  const sx = 1.35;
  const sy = 0.62;
  const sLen = Math.hypot(sx, sy);
  for (let i = 0; i < regions.length; i++) {
    const region = regions[i];
    if (region === 'keep') {
      c.setRGB(samples[i * 3], samples[i * 3 + 1], samples[i * 3 + 2], THREE.SRGBColorSpace);
    } else {
      c.copy(palette[region]);
      if (region === 'jersey') {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const s = ((x + 0.9) * sx + (y - 1.7) * sy) / (sLen * sLen);
        const style = kit.jerseyStyle || (kit.rainbow ? 'rainbow' : kit.chestBand ? 'teal' : 'solid');
        if ((style === 'rainbow' || kit.rainbow) && s > 0.5 && s < 0.7) {
          c.copy(bands[Math.min(bands.length - 1, Math.floor(((s - 0.5) / 0.2) * bands.length))]);
        } else if ((style === 'teal' || chest) && chest && s > 0.48 && s < 0.68) {
          c.copy(chest);
        } else if (style === 'stripes' && kit.pattern && Math.floor((s + 1) * 7) % 2 === 0) {
          c.set(kit.pattern);
        } else if (style === 'dots' && kit.pattern && Math.sin(x * 38) * Math.cos(y * 34) > 0.55) {
          c.set(kit.pattern);
        } else if (style === 'split' && kit.pattern && x > -0.15) {
          c.set(kit.pattern);
        }
      }
    }
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  }
  return out;
}

type LegRig = {
  spec: LegSpec;
  thigh: number;
  shin: number;
  footLen: number;
  footAngle0: number;
  thighAngle0: number;
  shinAngle0: number;
  crankRadius: number;
  crankAngle0: number;
  hipBone: THREE.Bone;
  kneeBone: THREE.Bone;
  ankleBone: THREE.Bone;
};

export class GlbCyclist3D {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private gradient = makeGradientMap();
  private model = new THREE.Group();
  private crank = new THREE.Group();
  private pedalR = new THREE.Group();
  private pedalL = new THREE.Group();
  private rearWheel = new THREE.Group();
  private frontWheel = new THREE.Group();
  private frameMat: THREE.MeshToonMaterial;
  private riderMesh: THREE.SkinnedMesh | null = null;
  private riderRegions: Region[] = [];
  private riderSamples = new Float32Array();
  private riderPositions: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null = null;
  private appliedKitKey = '';
  private legs: LegRig[] = [];
  private upAngle: number;
  private downAngle: number;
  private upHeight: number;
  private downHeight: number;
  private disposed = false;

  static async load(width = 560, height = 440): Promise<GlbCyclist3D> {
    const cache = await loadModel();
    return new GlbCyclist3D(cache, width, height);
  }

  private constructor(cache: GltfCache, width = 560, height = 440) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.OrthographicCamera(-0.64, 0.66, 0.985, -0.035, 0.1, 10);
    this.camera.position.set(0, 0, 3);
    this.camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight(0xf6e7c4, 0x6b5a3a, 1.1);
    const key = new THREE.DirectionalLight(0xfff0d0, 1.25);
    key.position.set(1.2, 2.4, 2.6);
    const rim = new THREE.DirectionalLight(0xd9e6d8, 0.3);
    rim.position.set(-1.8, 0.6, 1.0);
    this.scene.add(hemi, key, rim);

    this.model.scale.setScalar(MODEL_SCALE);
    this.model.position.set(0.01, -GROUND_Y * MODEL_SCALE, 0);
    this.model.rotation.set(0.06, -0.16, 0);
    this.scene.add(this.model);

    this.frameMat = this.toon('#a63d2f');
    const baked = new Map<string, THREE.BufferGeometry[]>();
    cache.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const key = mesh.name.split('_')[0];
      const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      baked.set(key, [...(baked.get(key) || []), g]);
    });

    this.buildBike(baked);
    const legsReady = this.buildRider(baked, cache.skinPixels);
    this.legs = legsReady;

    const rLeg = this.legs[0];
    const lLeg = this.legs[1];
    this.upAngle = rLeg.footAngle0;
    this.downAngle = lLeg.footAngle0;
    this.upHeight = (Math.sin(rLeg.crankAngle0) + 1) / 2;
    this.downHeight = (Math.sin(lLeg.crankAngle0) + 1) / 2;
  }

  render(kit: RiderKit, crankAngle: number): HTMLCanvasElement {
    if (this.disposed) return this.canvas;
    const key = lookKey(kit);
    if (this.riderMesh && this.riderPositions && key !== this.appliedKitKey) {
      const colors = kitColorArray(kit, this.riderRegions, this.riderSamples, this.riderPositions);
      this.riderMesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      this.appliedKitKey = key;
    }
    this.frameMat.color.set(kit.frame);
    this.pose(crankAngle);
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) geos.add(m.geometry);
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => mats.add(x));
      else if (mat) mats.add(mat);
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    this.gradient.dispose();
    this.renderer.dispose();
  }

  private toon(color: string): THREE.MeshToonMaterial {
    return new THREE.MeshToonMaterial({ color, gradientMap: this.gradient });
  }

  private part(geo: THREE.BufferGeometry, mat: THREE.Material, outlineWidth = 0): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    if (outlineWidth > 0) {
      const o = new THREE.Mesh(geo, outlineMaterial(outlineWidth));
      o.frustumCulled = false;
      m.add(o);
    }
    return m;
  }

  private pivot(group: THREE.Group, at: THREE.Vector3, ...meshes: THREE.Mesh[]): void {
    group.position.copy(at);
    meshes.forEach((m) => {
      m.position.copy(at).negate();
      group.add(m);
    });
    this.model.add(group);
  }

  private buildBike(baked: Map<string, THREE.BufferGeometry[]>): void {
    const one = (key: string) => {
      const list = baked.get(key) || [];
      return list.length > 1 ? mergeGeometries(list) ?? list[0] : list[0];
    };
    const frame = one('Frame');
    const saddle = one('Saddle');
    const bars = one('Handlebars');
    if (frame) this.model.add(this.part(frame, this.frameMat, 0.03));
    if (saddle) this.model.add(this.part(saddle, this.toon('#4a3122'), 0.03));
    if (bars) this.model.add(this.part(bars, this.toon('#d9ccab'), 0.028));

    const tyreMat = this.toon('#2f2620');
    const rimMat = this.toon('#cfc6b2');
    const spokeMat = this.toon('#8d8676');
    const wheelParts = (key: string, mat: THREE.Material, outline: number) => {
      const geo = one(key);
      if (!geo) return [null, null] as const;
      const [rear, front] = splitByTriangle(geo, 2, (cx) => (cx < 0 ? 0 : 1));
      return [this.part(rear, mat, outline), this.part(front, mat, outline)] as const;
    };
    const tyres = wheelParts('Tyres', tyreMat, 0.03);
    const rims = wheelParts('Rims', rimMat, 0);
    const spokes = wheelParts('Spokes', spokeMat, 0);
    const pick = (i: 0 | 1) => [tyres[i], rims[i], spokes[i]].filter((m): m is THREE.Mesh => Boolean(m));
    this.pivot(this.rearWheel, REAR_HUB, ...pick(0));
    this.pivot(this.frontWheel, FRONT_HUB, ...pick(1));

    const chain = one('Chain');
    if (chain) {
      const pr = LEG_R.pedal;
      const [links, crank, pedalR, pedalL] = splitByTriangle(chain, 4, (cx, cy, cz) => {
        if (cz > 0.3) return 2;
        if (cz < -0.3) return 3;
        if (cz < -0.1) return 1;
        const d = Math.hypot(cx - BB.x, cy - BB.y);
        if (d < 0.4) return 1;
        if (d < 0.62 && dist2d(cx, cy, BB.x, BB.y, pr.x, pr.y) < 0.07) return 1;
        return 0;
      });
      const metal = this.toon('#6f665a');
      const pedalMat = this.toon('#2f2620');
      this.model.add(this.part(links, this.toon('#4a4038')));
      this.pivot(this.crank, v3(BB.x, BB.y, 0), this.part(crank, metal, 0.02));
      this.pivot(this.pedalR, v3(LEG_R.pedal.x, LEG_R.pedal.y, 0), this.part(pedalR, pedalMat, 0.02));
      this.pivot(this.pedalL, v3(LEG_L.pedal.x, LEG_L.pedal.y, 0), this.part(pedalL, pedalMat, 0.02));
    }

    const eyes = one('eyeball1');
    if (eyes) this.model.add(this.part(eyes, this.toon('#f2ead8')));
  }

  private buildRider(baked: Map<string, THREE.BufferGeometry[]>, pixels: ImageData | null): LegRig[] {
    const parts = (baked.get('UMesh') || []).map((g) => {
      const clean = new THREE.BufferGeometry();
      clean.setAttribute('position', g.attributes.position);
      clean.setAttribute('normal', g.attributes.normal);
      if (g.attributes.uv) clean.setAttribute('uv', g.attributes.uv);
      if (g.index) clean.setIndex(g.index);
      return clean;
    });
    const base = parts.length > 1 ? mergeGeometries(parts) : parts[0];
    if (!base) return [];

    const pos = base.attributes.position;
    const uv = base.attributes.uv;
    const count = pos.count;

    const skinIndex = new Uint16Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    const regions: Region[] = new Array(count);
    const samples = new Float32Array(count * 3);
    const p = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const boneW = new Float32Array(7);
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(pos, i);
      boneW.fill(0);
      for (const seg of SEGMENTS) {
        const d = distToSegment(p, seg, tmp);
        const w = 1 / Math.pow(d * d + 1e-4, 4);
        if (w > boneW[seg.bone]) boneW[seg.bone] = w;
      }
      const order = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => boneW[b] - boneW[a]).slice(0, 4);
      const sum = order.reduce((s, b) => s + boneW[b], 0) || 1;
      order.forEach((b, k) => {
        skinIndex[i * 4 + k] = b;
        skinWeight[i * 4 + k] = boneW[b] / sum;
      });

      let r = 200;
      let g = 160;
      let b = 130;
      if (pixels && uv) {
        const px = Math.min(pixels.width - 1, Math.max(0, Math.floor(uv.getX(i) * pixels.width)));
        const py = Math.min(pixels.height - 1, Math.max(0, Math.floor(uv.getY(i) * pixels.height)));
        const o = (py * pixels.width + px) * 4;
        r = pixels.data[o];
        g = pixels.data[o + 1];
        b = pixels.data[o + 2];
      }
      samples[i * 3] = r / 255;
      samples[i * 3 + 1] = g / 255;
      samples[i * 3 + 2] = b / 255;
      regions[i] = classifyRegion(r, g, b, p.x, p.y, p.z);
    }
    smoothRegions(regions, base.index, 3);
    base.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
    base.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
    base.deleteAttribute('uv');

    const root = new THREE.Bone();
    const makeLegBones = (leg: LegSpec) => {
      const hip = new THREE.Bone();
      hip.position.set(leg.hip.x, leg.hip.y, leg.z);
      const knee = new THREE.Bone();
      knee.position.set(leg.knee.x - leg.hip.x, leg.knee.y - leg.hip.y, 0);
      const ankle = new THREE.Bone();
      ankle.position.set(leg.ankle.x - leg.knee.x, leg.ankle.y - leg.knee.y, 0);
      root.add(hip);
      hip.add(knee);
      knee.add(ankle);
      return { hip, knee, ankle };
    };
    const rb = makeLegBones(LEG_R);
    const lb = makeLegBones(LEG_L);
    this.model.add(root);
    this.scene.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton([root, rb.hip, rb.knee, rb.ankle, lb.hip, lb.knee, lb.ankle]);

    const addSkinned = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.frustumCulled = false;
      this.model.add(m);
      m.updateMatrixWorld(true);
      m.bind(skeleton);
      return m;
    };

    this.riderRegions = regions;
    this.riderSamples = samples;
    this.riderPositions = pos;
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(base.attributes)) g.setAttribute(name, base.attributes[name]);
    g.setIndex(base.index);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(regions.length * 3), 3));
    const mat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: this.gradient });
    this.riderMesh = addSkinned(g, mat);
    addSkinned(base, outlineMaterial(0.032));

    const rig = (spec: LegSpec, bones: { hip: THREE.Bone; knee: THREE.Bone; ankle: THREE.Bone }): LegRig => {
      const foot = new THREE.Vector2().subVectors(spec.ankle, spec.pedal);
      const crank = new THREE.Vector2().subVectors(spec.pedal, BB);
      return {
        spec,
        thigh: spec.hip.distanceTo(spec.knee),
        shin: spec.knee.distanceTo(spec.ankle),
        footLen: foot.length(),
        footAngle0: Math.atan2(foot.y, foot.x),
        thighAngle0: Math.atan2(spec.knee.y - spec.hip.y, spec.knee.x - spec.hip.x),
        shinAngle0: Math.atan2(spec.ankle.y - spec.knee.y, spec.ankle.x - spec.knee.x),
        crankRadius: crank.length(),
        crankAngle0: Math.atan2(crank.y, crank.x),
        hipBone: bones.hip,
        kneeBone: bones.knee,
        ankleBone: bones.ankle,
      };
    };
    return [rig(LEG_R, rb), rig(LEG_L, lb)];
  }

  private pose(angle: number): void {
    this.crank.rotation.z = -angle;
    this.rearWheel.rotation.z = -angle * WHEEL_RATIO;
    this.frontWheel.rotation.z = -angle * WHEEL_RATIO;

    this.legs.forEach((leg, i) => {
      const theta = leg.crankAngle0 - angle;
      const px = BB.x + Math.cos(theta) * leg.crankRadius;
      const py = BB.y + Math.sin(theta) * leg.crankRadius;
      (i === 0 ? this.pedalR : this.pedalL).position.set(px, py, 0);

      const height = (Math.sin(theta) + 1) / 2;
      const t = THREE.MathUtils.clamp(
        (height - this.downHeight) / (this.upHeight - this.downHeight || 1), 0, 1
      );
      const footAngle = this.downAngle + (this.upAngle - this.downAngle) * t;
      const ax = px + Math.cos(footAngle) * leg.footLen;
      const ay = py + Math.sin(footAngle) * leg.footLen;

      const hip = leg.spec.hip;
      const dx = ax - hip.x;
      const dy = ay - hip.y;
      const dist = THREE.MathUtils.clamp(
        Math.hypot(dx, dy),
        Math.abs(leg.thigh - leg.shin) + 1e-3,
        leg.thigh + leg.shin - 1e-3
      );
      const cosA = (leg.thigh * leg.thigh + dist * dist - leg.shin * leg.shin) / (2 * leg.thigh * dist);
      const thighAngle = Math.atan2(dy, dx) + Math.acos(THREE.MathUtils.clamp(cosA, -1, 1));
      const kx = hip.x + Math.cos(thighAngle) * leg.thigh;
      const ky = hip.y + Math.sin(thighAngle) * leg.thigh;
      const shinAngle = Math.atan2(ay - ky, ax - kx);

      const dThigh = thighAngle - leg.thighAngle0;
      const dShin = shinAngle - leg.shinAngle0;
      const dFoot = footAngle - leg.footAngle0;
      leg.hipBone.rotation.z = dThigh;
      leg.kneeBone.rotation.z = dShin - dThigh;
      leg.ankleBone.rotation.z = dFoot - dShin;
    });
  }
}
