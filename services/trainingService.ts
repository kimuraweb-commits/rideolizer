import { authService } from './authService';
import type { WorkoutPlan } from '../utils/parsers/tpWorkoutParser';

function apiBase(): string {
  try {
    const viteEnv = (import.meta as any)?.env;
    const fromEnv = viteEnv?.VITE_API_BASE_URL as string | undefined;
    if (fromEnv) return fromEnv.replace(/\/$/, '');
  } catch { /* */ }
  if (typeof window !== 'undefined') return '';
  return 'http://localhost:3001';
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

export type TrainingRoomDto = {
  id: string;
  name: string;
  scheduledAt: string;
  workoutName: string | null;
  hostUserId: string;
  memberCount?: number;
  plan?: WorkoutPlan | null;
  members?: Array<{ userId: string; name: string }>;
  eventId?: string | null;
  startMode?: string | null;
  rideMode?: string | null;
  routeId?: string | null;
  status?: string | null;
};

export async function fetchConsent(): Promise<{ liveAllowed: boolean; coachId: string | null }> {
  return readJson(await fetch(`${apiBase()}/api/training/consent`, { headers: authHeaders() }));
}

export async function saveConsent(liveAllowed: boolean) {
  return readJson(await fetch(`${apiBase()}/api/training/consent`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ liveAllowed }),
  }));
}

export async function fetchRooms(): Promise<TrainingRoomDto[]> {
  return readJson(await fetch(`${apiBase()}/api/training/rooms`, { headers: authHeaders() }));
}

export async function createRoom(input: { name: string; scheduledAt: string; plan: WorkoutPlan | null }): Promise<TrainingRoomDto> {
  return readJson(await fetch(`${apiBase()}/api/training/rooms`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      name: input.name,
      scheduledAt: input.scheduledAt,
      workoutName: input.plan?.name || null,
      plan: input.plan,
    }),
  }));
}

export async function fetchRoom(id: string): Promise<TrainingRoomDto> {
  return readJson(await fetch(`${apiBase()}/api/training/rooms/${id}`, { headers: authHeaders() }));
}

export async function joinRoom(id: string) {
  return readJson(await fetch(`${apiBase()}/api/training/rooms/${id}/join`, {
    method: 'POST',
    headers: authHeaders(),
  }));
}

export async function createRoomToken(roomId: string, hours = 48) {
  return readJson(await fetch(`${apiBase()}/api/training/rooms/${roomId}/tokens`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ hours }),
  }));
}

export async function fetchRoomTokens(roomId: string) {
  return readJson(await fetch(`${apiBase()}/api/training/rooms/${roomId}/tokens`, { headers: authHeaders() }));
}

export async function revokeRoomToken(id: string) {
  return readJson(await fetch(`${apiBase()}/api/training/tokens/${id}/revoke`, {
    method: 'POST',
    headers: authHeaders(),
  }));
}

export async function resolveRoomToken(token: string) {
  return readJson(await fetch(`${apiBase()}/api/training/join/${encodeURIComponent(token)}`, { headers: authHeaders() }));
}

export async function acceptRoomToken(token: string) {
  return readJson(await fetch(`${apiBase()}/api/training/join/${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: authHeaders(),
  }));
}

export function trainingLiveUrl(roomId: string): string {
  const token = authService.getAuthToken() || '';
  const base = apiBase();
  const origin = base || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173');
  const wsOrigin = origin.replace(/^http/, 'ws');
  return `${wsOrigin}/api/training/live?token=${encodeURIComponent(token)}&roomId=${encodeURIComponent(roomId)}`;
}
