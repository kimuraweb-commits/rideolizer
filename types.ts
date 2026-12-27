export type * from './types/user';

export interface TrackPoint {
  time: number;
  heartRate: number;
  power: number;
  cadence: number;
  altitude?: number;
}

export interface TrainingZone {
  id: string;
  name: string;
  description: string;
  powerRange: [number, number];
  hrRange: [number, number];
  colorClass: string;
  wKgRange: [number, number];
  wattMin?: number;
  wattMax?: number;
  hrMin?: number;
  hrMax?: number;
  color?: string;
  hrRangeStr?: string;
  wattRangeStr?: string;
  wkgRangeStr?: string;
}

declare global {
  interface Window {
    electronAPI?: {
      isDesktop?: boolean;
    };
  }
}
