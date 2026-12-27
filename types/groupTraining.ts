import type { TrainingZone } from '../types';
import type { WorkoutPlan } from '../utils/parsers/tpWorkoutParser';

export type TrainerKind = 'dumb' | 'semi' | 'smart';

/** Okosgörgő ERG / FTMS írási állapot */
export type ErgWriteStatus = 'n/a' | 'idle' | 'sending' | 'ok' | 'error' | 'virtual';

export interface ManualZone {
  id: string;
  name: string;
  min: number;
  max: number;
}

export interface GroupKid {
  id: string;
  athleteId?: string | null;
  name: string;
  weightKg?: number | null;
  heightCm?: number | null;
  test10minWatt?: number | null;
  test1minWatt?: number | null;
  thresholdHr?: number | null;
  maxHr?: number | null;
  ftp?: number | null;
  powerZones?: ManualZone[] | null;
  hrZones?: ManualZone[] | null;
  lastTestFileName?: string | null;
  lastTestAt?: string | null;
  coachId?: string | null;
  userId?: string | null;
  avatarLook?: unknown;
  /** Jövőbeli TP API – nincs élő szinkron */
  tpAthleteId?: string | null;
  syncStatus?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GroupDeviceLive {
  power?: number;
  heartRate?: number;
  cadence?: number;
}

export interface GroupSessionSlot {
  kidId: string;
  kidName: string;
  ftp: number;
  maxHr: number;
  weightKg?: number;
  trainerKind: TrainerKind;
  powerDeviceId?: string;
  hrDeviceId?: string;
  cadenceDeviceId?: string;
  healthHidden?: boolean;
  /** Virtuális eszköz szimuláció */
  virtual?: boolean;
  ergStatus?: ErgWriteStatus;
  ergError?: string | null;
  lastErgWatt?: number | null;
  targetWatt: number | null;
  targetHr: number | null;
  live: GroupDeviceLive;
  track: GroupTrackPoint[];
  zones: TrainingZone[];
  /** Megtett táv a kiválasztott GPX pályán */
  routeDistanceM?: number;
  routeSpeedKmh?: number;
  /** A 3D mez és bringa színe, a lista sorrendje szerint */
  kitIndex?: number;
  avatarLook?: unknown;
}

export interface GroupTrackPoint {
  time: number;
  power: number;
  heartRate: number;
  cadence: number;
  targetWatt: number | null;
  targetHr?: number | null;
  stepIndex?: number;
  distanceM?: number;
}

export interface GroupWorkoutSave {
  id: string;
  kidId: string;
  kidName: string;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  ftp: number;
  maxHr: number;
  trainerKind: TrainerKind;
  avgPower: number;
  avgHr: number;
  maxPower: number;
  maxHrReached: number;
  track: GroupTrackPoint[];
  workoutPlan?: WorkoutPlan | null;
  fileName?: string | null;
  filePath?: string | null;
  eventId?: string | null;
}

export interface ConnectedBtDevice {
  id: string;
  name: string;
  kind: 'power' | 'hr' | 'both' | 'cadence' | 'unknown';
  device?: any;
  server?: any;
  services?: {
    fitness?: any;
    power?: any;
    heartRate?: any;
    cadence?: any;
  };
  data?: GroupDeviceLive;
  virtual?: boolean;
  connected?: boolean;
}
