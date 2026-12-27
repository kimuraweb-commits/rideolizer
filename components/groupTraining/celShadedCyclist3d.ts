/**
 * Cell-shaded 3D miniatűr bringás a csoportos játékhoz.
 * A három referenciafigura meze / sapkája: fehér-szivárvány, kék-lila, türkiz.
 */
import * as THREE from 'three';

export type JerseyStyle = 'rainbow' | 'azure' | 'teal' | 'solid' | 'stripes' | 'dots' | 'split';
export type RiderKitId = string;

export interface RiderKit {
  id: RiderKitId;
  jerseyStyle: JerseyStyle;
  jersey: string;
  shorts: string;
  cap: string;
  socks: string;
  sleeve: string;
  accent: string;
  frame: string;
  rainbow?: boolean;
  chestBand?: string;
  pattern?: string;
}

export const RIDER_KITS: RiderKit[] = [
  {
    id: 'rainbow',
    jerseyStyle: 'rainbow',
    jersey: '#f3f1ea',
    shorts: '#1c1c1c',
    cap: '#f7f5ef',
    socks: '#f4f4f2',
    sleeve: '#f3f1ea',
    accent: '#f8fafc',
    frame: '#a63d2f',
    rainbow: true,
  },
  {
    id: 'azure',
    jerseyStyle: 'azure',
    jersey: '#2d6adf',
    shorts: '#8fd0f0',
    cap: '#8fd4f5',
    socks: '#f4f4f2',
    sleeve: '#c084fc',
    accent: '#60a5fa',
    frame: '#e0c36a',
  },
  {
    id: 'teal',
    jerseyStyle: 'teal',
    jersey: '#34b3ad',
    shorts: '#1a1a1a',
    cap: '#f4f2ec',
    socks: '#f4f4f2',
    sleeve: '#f2f2f0',
    accent: '#2dd4bf',
    frame: '#efe6cf',
    chestBand: '#f3f1ea',
  },
];

export function kitForIndex(i: number): RiderKit {
  return RIDER_KITS[i % RIDER_KITS.length];
}

type Limb = {
  upper: THREE.Group;
  lower: THREE.Group;
  shoe?: THREE.Mesh;
};

const THIGH_LEN = 0.285;
const SHIN_LEN = 0.280;
const UPPER_ARM = 0.172;
const FOREARM = 0.168;
const CRANK_LEN = 0.092;
const WHEEL_R = 0.195;
const TIRE_TUBE = 0.011;
const BB_Y = 0.156;

function makeGradientMap(): THREE.DataTexture {
  const data = new Uint8Array([
    90, 90, 90, 255,
    170, 170, 170, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function toon(color: string, gradient: THREE.DataTexture): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: gradient,
  });
}

function addOutline(mesh: THREE.Mesh, thickness = 1.07): void {
  const outline = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color: 0x111827, side: THREE.BackSide })
  );
  outline.scale.setScalar(thickness);
  outline.raycast = () => {};
  mesh.add(outline);
}

function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  outline = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  if (outline) addOutline(m, 1.09);
  return m;
}

function cyl(
  rTop: number,
  rBot: number,
  h: number,
  mat: THREE.Material,
  radial = 10
): THREE.Mesh {
  return mesh(new THREE.CylinderGeometry(rTop, rBot, h, radial), mat);
}

/** Könyök / térd a két csontsíkban. bendSign: +1 előre, -1 lefelé. */
function twoBoneJoint(
  root: THREE.Vector3,
  target: THREE.Vector3,
  len1: number,
  len2: number,
  bendSign: number
): THREE.Vector3 {
  const delta = new THREE.Vector3().subVectors(target, root);
  let dist = delta.length();
  const maxD = len1 + len2 - 0.001;
  const minD = Math.abs(len1 - len2) + 0.001;
  dist = THREE.MathUtils.clamp(dist, minD, maxD);
  if (delta.lengthSq() < 1e-8) delta.set(1, 0, 0);
  else delta.normalize();
  const a = (len1 * len1 - len2 * len2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, len1 * len1 - a * a));
  const mid = root.clone().addScaledVector(delta, a);
  const perp = new THREE.Vector3(-delta.y, delta.x, 0);
  if (perp.lengthSq() < 1e-8) perp.set(0, 1, 0);
  else perp.normalize();
  return mid.addScaledVector(perp, h * bendSign);
}

/** Csont: local -Y a `from` → `to` irányba néz. */
function aimNegY(group: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
  const dir = new THREE.Vector3().subVectors(to, from);
  if (dir.lengthSq() < 1e-8) return;
  dir.normalize();
  group.position.copy(from);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
}

function poseLimb(
  limb: Limb,
  root: THREE.Vector3,
  target: THREE.Vector3,
  len1: number,
  len2: number,
  bendSign: number
): void {
  const joint = twoBoneJoint(root, target, len1, len2, bendSign);
  aimNegY(limb.upper, root, joint);
  limb.upper.updateWorldMatrix(true, false);

  const dir = new THREE.Vector3().subVectors(target, joint);
  if (dir.lengthSq() < 1e-8) return;
  dir.normalize();
  const worldQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  const parentQuat = new THREE.Quaternion();
  limb.upper.getWorldQuaternion(parentQuat);
  limb.lower.position.set(0, -len1, 0);
  limb.lower.quaternion.copy(parentQuat.invert().multiply(worldQuat));
}

export class CelShadedCyclist3D {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private gradient: THREE.DataTexture;
  private root = new THREE.Group();
  private crank = new THREE.Group();
  private rearWheel = new THREE.Group();
  private frontWheel = new THREE.Group();
  private leftLeg: Limb;
  private rightLeg: Limb;
  private leftArm: Limb;
  private rightArm: Limb;
  private leftPedal = new THREE.Object3D();
  private rightPedal = new THREE.Object3D();
  private handleL = new THREE.Vector3(0.345, 0.498, 0.042);
  private handleR = new THREE.Vector3(0.345, 0.498, -0.042);
  private shoulderL = new THREE.Vector3(0.115, 0.698, 0.048);
  private shoulderR = new THREE.Vector3(0.115, 0.698, -0.048);
  private hipL = new THREE.Vector3(-0.10, 0.608, 0.036);
  private hipR = new THREE.Vector3(-0.10, 0.608, -0.036);
  private jerseyMats: THREE.MeshToonMaterial[] = [];
  private shortsMats: THREE.MeshToonMaterial[] = [];
  private capMats: THREE.MeshToonMaterial[] = [];
  private sockMats: THREE.MeshToonMaterial[] = [];
  private sleeveMats: THREE.MeshToonMaterial[] = [];
  private rainbowGroup = new THREE.Group();
  private stripeGroup = new THREE.Group();
  private chestBand: THREE.Mesh;
  private frameMats: THREE.MeshToonMaterial[] = [];
  private disposed = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 280;
    this.canvas.height = 220;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(280, 220, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-0.72, 0.72, 0.62, -0.42, 0.1, 10);
    this.camera.position.set(0.04, 0.38, 2.4);
    this.camera.lookAt(0.02, 0.34, 0);

    this.gradient = makeGradientMap();
    const hemi = new THREE.HemisphereLight(0xf2f7ff, 0x6b7280, 1.05);
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(1.4, 2.2, 2.4);
    const fill = new THREE.DirectionalLight(0xdbeafe, 0.35);
    fill.position.set(-1.6, 0.8, 1.2);
    this.scene.add(hemi, key, fill, this.root);

    this.buildBike();
    this.leftLeg = this.buildLeg();
    this.rightLeg = this.buildLeg();
    this.buildRider();
    this.leftArm = this.buildArm();
    this.rightArm = this.buildArm();
    this.chestBand = this.root.getObjectByName('chestBand') as THREE.Mesh;
  }

  applyKit(kit: RiderKit): void {
    const set = (mats: THREE.MeshToonMaterial[], color: string) => {
      mats.forEach((m) => m.color.set(color));
    };
    set(this.jerseyMats, kit.jersey);
    set(this.shortsMats, kit.shorts);
    set(this.capMats, kit.cap);
    set(this.sockMats, kit.socks);
    set(this.sleeveMats, kit.sleeve);
    set(this.frameMats, kit.frame);
    this.rainbowGroup.visible = kit.jerseyStyle === 'rainbow' || Boolean(kit.rainbow);
    this.stripeGroup.visible = kit.jerseyStyle === 'stripes';
    if (kit.pattern) {
      this.stripeGroup.children.forEach((child) => {
        const mesh = child as THREE.Mesh;
        const mat = mesh.material as THREE.MeshToonMaterial;
        if (mat?.color) mat.color.set(kit.pattern as string);
      });
    }
    if (this.chestBand) {
      this.chestBand.visible = Boolean(kit.chestBand) || kit.jerseyStyle === 'teal';
      const bandMat = this.chestBand.material as THREE.MeshToonMaterial;
      if (kit.chestBand && bandMat?.color) bandMat.color.set(kit.chestBand);
    }
  }

  /**
   * @param crankAngle radián
   * @returns a belső canvas, amit a 2D pályára lehet rajzolni
   */
  render(kit: RiderKit, crankAngle: number): HTMLCanvasElement {
    if (this.disposed) return this.canvas;
    this.applyKit(kit);
    this.setCrank(crankAngle);
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose();
    });
    this.gradient.dispose();
    this.renderer.dispose();
  }

  /** A cipő vízszintesen a pedálon marad, a sípcsont csavarodásától függetlenül. */
  private plantShoe(shin: THREE.Group, shoe: THREE.Mesh | undefined, pedal: THREE.Vector3): void {
    if (!shoe) return;
    shin.updateWorldMatrix(true, false);
    const parentQ = new THREE.Quaternion();
    shin.getWorldQuaternion(parentQ);
    shoe.quaternion.copy(parentQ.invert());
    const planted = pedal.clone();
    planted.x += 0.01;
    planted.y += 0.012;
    shin.worldToLocal(shoe.position.copy(planted));
  }

  private setCrank(angle: number): void {
    // Bal oldalnézet, a bringa jobbra néz: előre hajtás = óramutató = negatív Z.
    this.crank.rotation.z = -angle;
    this.rearWheel.rotation.z = -angle * 2.4;
    this.frontWheel.rotation.z = -angle * 2.4;
    this.root.updateMatrixWorld(true);

    const leftPedal = new THREE.Vector3();
    const rightPedal = new THREE.Vector3();
    this.leftPedal.getWorldPosition(leftPedal);
    this.rightPedal.getWorldPosition(rightPedal);
    poseLimb(this.leftLeg, this.hipL, leftPedal, THIGH_LEN, SHIN_LEN, 1);
    poseLimb(this.rightLeg, this.hipR, rightPedal, THIGH_LEN, SHIN_LEN, 1);
    this.plantShoe(this.leftLeg.lower, this.leftLeg.shoe, leftPedal);
    this.plantShoe(this.rightLeg.lower, this.rightLeg.shoe, rightPedal);
    poseLimb(this.leftArm, this.shoulderL, this.handleL, UPPER_ARM, FOREARM, -1);
    poseLimb(this.rightArm, this.shoulderR, this.handleR, UPPER_ARM, FOREARM, -1);
  }

  private trackJersey(mat: THREE.MeshToonMaterial) { this.jerseyMats.push(mat); return mat; }
  private trackShorts(mat: THREE.MeshToonMaterial) { this.shortsMats.push(mat); return mat; }
  private trackCap(mat: THREE.MeshToonMaterial) { this.capMats.push(mat); return mat; }
  private trackSock(mat: THREE.MeshToonMaterial) { this.sockMats.push(mat); return mat; }
  private trackSleeve(mat: THREE.MeshToonMaterial) { this.sleeveMats.push(mat); return mat; }

  private buildWheel(group: THREE.Group, x: number): void {
    const tireMat = toon('#1a1a1a', this.gradient);
    const rimMat = toon('#d1d5db', this.gradient);
    const hubMat = toon('#9ca3af', this.gradient);
    const tire = mesh(new THREE.TorusGeometry(WHEEL_R, TIRE_TUBE, 8, 28), tireMat);
    const rim = mesh(new THREE.TorusGeometry(WHEEL_R - TIRE_TUBE - 0.006, 0.005, 6, 28), rimMat, false);
    const hub = cyl(0.014, 0.014, 0.032, hubMat, 8);
    hub.rotation.x = Math.PI / 2;
    group.add(tire, rim, hub);
    const spokeLen = (WHEEL_R - TIRE_TUBE - 0.012) * 2;
    for (let i = 0; i < 10; i++) {
      const spoke = cyl(0.0022, 0.0022, spokeLen, rimMat, 5);
      spoke.rotation.z = (i / 10) * Math.PI;
      group.add(spoke);
    }
    group.position.set(x, WHEEL_R, 0);
    this.root.add(group);
  }

  private tube(from: THREE.Vector3, to: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const m = cyl(radius, radius, len, mat, 8);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return m;
  }

  private buildBike(): void {
    const frame = toon('#c5cdd6', this.gradient);
    this.frameMats.push(frame);
    const dark = toon('#4b5563', this.gradient);
    this.buildWheel(this.rearWheel, -0.33);
    this.buildWheel(this.frontWheel, 0.37);

    const bb = new THREE.Vector3(0.0, BB_Y, 0);
    const seat = new THREE.Vector3(-0.085, 0.548, 0);
    const headTop = new THREE.Vector3(0.268, 0.512, 0);
    const headBot = new THREE.Vector3(0.292, 0.392, 0);
    const rear = new THREE.Vector3(-0.33, WHEEL_R, 0);
    const front = new THREE.Vector3(0.37, WHEEL_R, 0);
    const hood = new THREE.Vector3(0.345, 0.498, 0);
    const drop = new THREE.Vector3(0.392, 0.448, 0);
    const dropEnd = new THREE.Vector3(0.352, 0.428, 0);

    this.root.add(
      this.tube(bb, seat, 0.014, frame),
      this.tube(bb, headBot, 0.015, frame),
      this.tube(seat, headTop, 0.013, frame),
      this.tube(headTop, headBot, 0.013, frame),
      this.tube(seat, rear, 0.010, frame),
      this.tube(bb, rear, 0.011, frame),
      this.tube(headBot, front, 0.010, dark),
      this.tube(headTop, hood, 0.009, dark),
      this.tube(hood, drop, 0.008, dark),
      this.tube(drop, dropEnd, 0.008, dark)
    );

    const saddle = mesh(new THREE.BoxGeometry(0.11, 0.022, 0.046), toon('#2a2a2a', this.gradient));
    saddle.position.set(-0.105, 0.572, 0);
    this.root.add(saddle);

    const bottle = mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.07, 8), toon('#e5e7eb', this.gradient));
    bottle.position.set(0.118, 0.268, 0.02);
    bottle.rotation.z = 0.55;
    this.root.add(bottle);

    this.crank.position.copy(bb);
    const armL = cyl(0.009, 0.009, CRANK_LEN, dark, 6);
    armL.position.set(CRANK_LEN / 2, 0, 0.028);
    armL.rotation.z = Math.PI / 2;
    const armR = cyl(0.009, 0.009, CRANK_LEN, dark, 6);
    armR.position.set(-CRANK_LEN / 2, 0, -0.028);
    armR.rotation.z = Math.PI / 2;
    const ring = mesh(new THREE.TorusGeometry(0.055, 0.007, 6, 16), toon('#9ca3af', this.gradient), false);
    const pedalMat = toon('#1f2937', this.gradient);
    const pedalL = mesh(new THREE.BoxGeometry(0.046, 0.012, 0.03), pedalMat);
    const pedalR = mesh(new THREE.BoxGeometry(0.046, 0.012, 0.03), pedalMat);
    this.leftPedal.position.set(CRANK_LEN, 0, 0.038);
    this.rightPedal.position.set(-CRANK_LEN, 0, -0.038);
    this.leftPedal.add(pedalL);
    this.rightPedal.add(pedalR);
    this.crank.add(armL, armR, ring, this.leftPedal, this.rightPedal);
    this.root.add(this.crank);
  }

  private buildLeg(): Limb {
    const skin = toon('#e2b089', this.gradient);
    const shorts = this.trackShorts(toon('#1c1c1c', this.gradient));
    const sock = this.trackSock(toon('#f4f4f2', this.gradient));
    const shoeMat = toon('#1a1a1a', this.gradient);
    const jointMat = toon('#e2b089', this.gradient);

    const thigh = new THREE.Group();
    const thighMesh = cyl(0.036, 0.030, THIGH_LEN, shorts, 8);
    thighMesh.position.y = -THIGH_LEN / 2;
    const knee = mesh(new THREE.SphereGeometry(0.028, 8, 6), jointMat);
    knee.position.y = -THIGH_LEN;
    thigh.add(thighMesh, knee);

    const shin = new THREE.Group();
    shin.position.y = -THIGH_LEN;
    const calf = cyl(0.026, 0.022, SHIN_LEN * 0.72, skin, 8);
    calf.position.y = -SHIN_LEN * 0.36;
    const sockMesh = cyl(0.024, 0.022, SHIN_LEN * 0.28, sock, 8);
    sockMesh.position.y = -SHIN_LEN * 0.78;
    const shoe = mesh(new THREE.BoxGeometry(0.072, 0.024, 0.034), shoeMat);
    shoe.position.set(0.012, -SHIN_LEN, 0);
    shin.add(calf, sockMesh, shoe);
    thigh.add(shin);
    this.root.add(thigh);
    return { upper: thigh, lower: shin, shoe };
  }

  private buildArm(): Limb {
    const skin = toon('#e2b089', this.gradient);
    const sleeve = this.trackSleeve(toon('#f3f1ea', this.gradient));
    const jointMat = toon('#e2b089', this.gradient);

    const upper = new THREE.Group();
    const upperMesh = cyl(0.023, 0.021, UPPER_ARM + 0.012, sleeve, 8);
    upperMesh.position.y = -UPPER_ARM / 2;
    const elbow = mesh(new THREE.SphereGeometry(0.022, 8, 6), jointMat);
    elbow.position.y = -UPPER_ARM;
    upper.add(upperMesh, elbow);

    const lower = new THREE.Group();
    lower.position.y = -UPPER_ARM;
    const fore = cyl(0.019, 0.016, FOREARM + 0.01, skin, 8);
    fore.position.y = -(FOREARM + 0.01) / 2 + 0.006;
    const hand = mesh(new THREE.SphereGeometry(0.018, 8, 6), skin);
    hand.position.y = -FOREARM;
    lower.add(fore, hand);
    upper.add(lower);
    this.root.add(upper);
    return { upper, lower };
  }

  private buildRider(): void {
    const skin = toon('#e2b089', this.gradient);
    const jersey = this.trackJersey(toon('#f3f1ea', this.gradient));
    const shorts = this.trackShorts(toon('#1c1c1c', this.gradient));
    const cap = this.trackCap(toon('#f7f5ef', this.gradient));

    const hips = mesh(new THREE.SphereGeometry(0.070, 10, 8), shorts);
    hips.scale.set(1.2, 0.72, 0.88);
    hips.position.set(-0.10, 0.608, 0);
    this.root.add(hips);

    const torso = mesh(new THREE.CapsuleGeometry(0.064, 0.19, 4, 10), jersey);
    torso.position.set(0.02, 0.688, 0);
    torso.rotation.z = -1.18;
    this.root.add(torso);

    const band = mesh(new THREE.BoxGeometry(0.10, 0.05, 0.125), toon('#f3f1ea', this.gradient));
    band.name = 'chestBand';
    band.position.set(0.05, 0.682, 0);
    band.rotation.z = -1.18;
    band.visible = false;
    this.root.add(band);

    const stripeColors = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#111827'];
    stripeColors.forEach((c, i) => {
      const stripe = mesh(new THREE.BoxGeometry(0.013, 0.072, 0.13), toon(c, this.gradient), false);
      stripe.position.set(-0.03 + i * 0.015, 0.708, 0);
      stripe.rotation.z = -1.18;
      this.rainbowGroup.add(stripe);
    });
    this.root.add(this.rainbowGroup);

    [-0.018, 0.012, 0.042].forEach((x) => {
      const stripe = mesh(new THREE.BoxGeometry(0.012, 0.07, 0.128), toon('#161616', this.gradient), false);
      stripe.position.set(x, 0.7, 0);
      stripe.rotation.z = -1.18;
      this.stripeGroup.add(stripe);
    });
    this.stripeGroup.visible = false;
    this.root.add(this.stripeGroup);

    const neck = cyl(0.024, 0.026, 0.042, skin, 8);
    neck.position.set(0.175, 0.742, 0);
    neck.rotation.z = -0.72;
    this.root.add(neck);

    const head = mesh(new THREE.SphereGeometry(0.056, 12, 10), skin);
    head.position.set(0.225, 0.768, 0);
    this.root.add(head);

    const capMesh = mesh(new THREE.SphereGeometry(0.059, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), cap);
    capMesh.position.set(0.225, 0.786, 0);
    const brim = mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.01, 12), cap);
    brim.position.set(0.275, 0.772, 0);
    brim.rotation.z = -0.18;
    this.root.add(capMesh, brim);
  }
}
