/** Fitness Machine (FTMS) vezérlés. A Cycling Power csak mérés. */

export const FITNESS_MACHINE_SERVICE = 0x1826;
export const FITNESS_MACHINE_CONTROL = 0x2ad9;
export const INDOOR_BIKE_DATA = 0x2ad2;

export const TRAINER_OPTIONAL_SERVICES: Array<number | string> = [
  FITNESS_MACHINE_SERVICE,
  0x1818,
  0x180d,
  0x1816,
  'fitness_machine',
  'cycling_power',
  'heart_rate',
  'cycling_speed_and_cadence',
];

export type TrainerGattServices = {
  fitness?: any;
  power?: any;
  heartRate?: any;
  cadence?: any;
};

export async function writeGatt(characteristic: any, buffer: ArrayBuffer): Promise<void> {
  if (typeof characteristic.writeValueWithResponse === 'function') {
    try {
      await characteristic.writeValueWithResponse(buffer);
      return;
    } catch { /* következő írási mód */ }
  }
  if (typeof characteristic.writeValue === 'function') {
    try {
      await characteristic.writeValue(buffer);
      return;
    } catch { /* következő írási mód */ }
  }
  if (typeof characteristic.writeValueWithoutResponse === 'function') {
    await characteristic.writeValueWithoutResponse(buffer);
    return;
  }
  throw new Error('A vezérlőpont nem írható.');
}

export async function discoverTrainerServices(server: any): Promise<TrainerGattServices> {
  const services: TrainerGattServices = {};
  try { services.fitness = await server.getPrimaryService(FITNESS_MACHINE_SERVICE); } catch { /* */ }
  try { services.power = await server.getPrimaryService(0x1818); } catch { /* */ }
  try { services.heartRate = await server.getPrimaryService(0x180d); } catch { /* */ }
  try { services.cadence = await server.getPrimaryService(0x1816); } catch { /* */ }
  return services;
}

export function trainerDeviceKind(services: TrainerGattServices): 'power' | 'hr' | 'both' | 'cadence' | 'unknown' {
  const hasPower = Boolean(services.power || services.fitness);
  if (hasPower && services.heartRate) return 'both';
  if (hasPower) return 'power';
  if (services.heartRate) return 'hr';
  if (services.cadence) return 'cadence';
  return 'unknown';
}

async function fitnessControlPoint(services: TrainerGattServices | undefined): Promise<any> {
  if (!services?.fitness) throw new Error('Nincs Fitness Machine szolgáltatás. Az okosgörgőt FTMS-sel párosítsd.');
  return services.fitness.getCharacteristic(FITNESS_MACHINE_CONTROL);
}

export async function requestFitnessControl(services: TrainerGattServices | undefined): Promise<void> {
  const controlPoint = await fitnessControlPoint(services);
  try {
    if (typeof controlPoint.startNotifications === 'function') await controlPoint.startNotifications();
  } catch { /* az indikáció nem minden görgőn kötelező */ }
  const request = new ArrayBuffer(1);
  new DataView(request).setUint8(0, 0x00);
  await writeGatt(controlPoint, request);
  const start = new ArrayBuffer(1);
  new DataView(start).setUint8(0, 0x07);
  try { await writeGatt(controlPoint, start); } catch { /* néhány görgő már fut */ }
}

export async function setFitnessTargetPower(services: TrainerGattServices | undefined, watt: number): Promise<void> {
  const controlPoint = await fitnessControlPoint(services);
  const buffer = new ArrayBuffer(3);
  const view = new DataView(buffer);
  view.setUint8(0, 0x05);
  view.setUint16(1, Math.max(0, Math.round(watt)), true);
  await writeGatt(controlPoint, buffer);
}

export async function setFitnessSimulation(services: TrainerGattServices | undefined, gradePct: number): Promise<void> {
  const controlPoint = await fitnessControlPoint(services);
  const buffer = new ArrayBuffer(7);
  const view = new DataView(buffer);
  view.setUint8(0, 0x11);
  view.setInt16(1, 0, true);
  view.setInt16(3, Math.round(Math.max(-15, Math.min(15, gradePct)) * 100), true);
  view.setUint8(5, 40);
  view.setUint8(6, 51);
  await writeGatt(controlPoint, buffer);
}

/** Indoor Bike Data (0x2AD2): sebesség, pedálfordulat, watt. */
export function parseIndoorBikeData(view: DataView): { power: number | null; cadence: number | null; speedKmh: number | null } {
  if (view.byteLength < 2) return { power: null, cadence: null, speedKmh: null };
  const flags = view.getUint16(0, true);
  let offset = 2;
  let speedKmh: number | null = null;
  let cadence: number | null = null;
  let power: number | null = null;

  const takeUint16 = () => {
    if (view.byteLength < offset + 2) return null;
    const value = view.getUint16(offset, true);
    offset += 2;
    return value;
  };
  const takeInt16 = () => {
    if (view.byteLength < offset + 2) return null;
    const value = view.getInt16(offset, true);
    offset += 2;
    return value;
  };

  if ((flags & 0x01) === 0) {
    const raw = takeUint16();
    if (raw != null) speedKmh = raw / 100;
  }
  if (flags & 0x02) takeUint16();
  if (flags & 0x04) {
    const raw = takeUint16();
    if (raw != null) cadence = raw / 2;
  }
  if (flags & 0x08) takeUint16();
  if (flags & 0x10) offset += 3;
  if (flags & 0x20) takeInt16();
  if (flags & 0x40) {
    const raw = takeInt16();
    if (raw != null) power = raw;
  }
  return { power, cadence, speedKmh };
}

export function lapDistanceM(track: Array<{ distanceM?: number } | null | undefined>): number {
  let max = 0;
  for (const point of track) {
    const value = Number(point?.distanceM);
    if (Number.isFinite(value) && value > max) max = value;
  }
  return Math.round(max);
}
