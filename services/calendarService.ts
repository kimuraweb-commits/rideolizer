import { authService } from './authService';
import type { WorkoutPlan } from '../utils/parsers/tpWorkoutParser';

function apiBase(): string {
  try {
    const viteEnv = (import.meta as any)?.env;
    const fromEnv = viteEnv?.VITE_API_BASE_URL as string | undefined;
    if (fromEnv) return fromEnv.replace(/\/$/, '');
  } catch { /* */ }
  if (typeof window !== 'undefined') return '';
  return 'http://localhost:3002';
}

function authHeaders(): HeadersInit {
  const token = authService.getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function readJson(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'A kérés nem sikerült.');
  return body;
}

export type StartMode = 'local' | 'online' | 'scheduled' | 'day';
export type RideMode = 'freeride' | 'workout';

export type CalendarParticipant = {
  riderId: string;
  userId: string | null;
  status: string;
  name: string | null;
};

export type CalendarEvent = {
  id: string;
  title: string;
  notes: string | null;
  scheduledAt: string;
  durationMin: number | null;
  createdByUserId: string;
  hostUserId: string;
  startMode: StartMode;
  rideMode: RideMode;
  routeId: string | null;
  routeName: string | null;
  plan: WorkoutPlan | null;
  roomId: string | null;
  status: string;
  participants: CalendarParticipant[];
};

export type CalendarWorkout = {
  id: string;
  kidId: string;
  kidName: string | null;
  startedAt: string;
  durationSec: number;
  avgPower: number | null;
  avgHr: number | null;
  maxPower: number | null;
  fileName: string | null;
  eventId: string | null;
};

export type CoachAthlete = {
  id: string;
  userId: string | null;
  name: string;
  email: string | null;
  ftp: number | null;
  weightKg: number | null;
  maxHr: number | null;
};

export type PendingLink = {
  id: string;
  athleteUserId: string;
  riderId: string;
  name: string;
  email: string | null;
};

export type AppNotice = {
  id: string;
  type: string;
  title: string;
  body: string;
  eventId: string | null;
  roomId: string | null;
  readAt: string | null;
  createdAt: string;
};

export async function fetchCalendar(from: string, to: string, riderId?: string | null) {
  const params = new URLSearchParams({ from, to });
  if (riderId) params.set('riderId', riderId);
  return readJson(await fetch(`${apiBase()}/api/calendar?${params}`, { headers: authHeaders() })) as Promise<{
    events: CalendarEvent[];
    workouts: CalendarWorkout[];
  }>;
}

export async function createCalendarEvent(input: {
  title: string;
  notes?: string;
  scheduledAt: string;
  durationMin?: number | null;
  startMode: StartMode;
  rideMode: RideMode;
  routeId?: string | null;
  routeName?: string | null;
  plan?: WorkoutPlan | null;
  riderIds?: string[];
  createRoom?: boolean;
}) {
  return readJson(await fetch(`${apiBase()}/api/calendar`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(input),
  })) as Promise<{ event: CalendarEvent; roomId: string | null; token: string | null; path: string | null }>;
}

export async function shareCalendarEvent(id: string) {
  return readJson(await fetch(`${apiBase()}/api/calendar/${id}/share`, {
    method: 'POST',
    headers: authHeaders(),
  })) as Promise<{ roomId: string; token: string; path: string }>;
}

export async function fetchCoachAthletes() {
  return readJson(await fetch(`${apiBase()}/api/coach/athletes`, { headers: authHeaders() })) as Promise<{
    athletes: CoachAthlete[];
    pending: PendingLink[];
  }>;
}

export async function createCoachAthlete(input: { name: string; email: string; password: string; ftp?: number | null }) {
  return readJson(await fetch(`${apiBase()}/api/coach/athletes`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(input),
  }));
}

export async function acceptCoachLink(id: string) {
  return readJson(await fetch(`${apiBase()}/api/coach/links/${id}/accept`, { method: 'POST', headers: authHeaders() }));
}

export async function rejectCoachLink(id: string) {
  return readJson(await fetch(`${apiBase()}/api/coach/links/${id}/reject`, { method: 'POST', headers: authHeaders() }));
}

export async function fetchMyCoaches() {
  return readJson(await fetch(`${apiBase()}/api/me/coaches`, { headers: authHeaders() })) as Promise<Array<{
    id: string;
    status: string;
    coach: { id: string; name: string | null; email: string; role: string } | null;
  }>>;
}

export async function requestCoach(email: string) {
  return readJson(await fetch(`${apiBase()}/api/me/coaches`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ email }),
  }));
}

export async function fetchNotifications() {
  return readJson(await fetch(`${apiBase()}/api/notifications`, { headers: authHeaders() })) as Promise<AppNotice[]>;
}

export async function markNotificationRead(id: string) {
  return readJson(await fetch(`${apiBase()}/api/notifications/${id}/read`, { method: 'POST', headers: authHeaders() }));
}

export function roomLink(path: string): string {
  return `${window.location.origin}${path}`;
}
