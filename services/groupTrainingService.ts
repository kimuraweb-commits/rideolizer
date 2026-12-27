import { GroupKid, GroupWorkoutSave, ManualZone } from '../types/groupTraining';
import { authService } from './authService';
import { buildGroupTcxXml, buildStoreZip } from '../utils/groupTcx';
import { isTestRideEventId } from '../utils/testRide';

const KIDS_KEY = 'velonizer_group_kids_v2';
const WORKOUTS_KEY = 'velonizer_group_workouts_v2';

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

function uid(): string {
  return `gk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeKid(raw: any): GroupKid {
  return {
    id: String(raw.id),
    name: String(raw.name || ''),
    weightKg: raw.weightKg ?? null,
    heightCm: raw.heightCm ?? null,
    test10minWatt: raw.test10minWatt ?? null,
    test1minWatt: raw.test1minWatt ?? null,
    thresholdHr: raw.thresholdHr ?? null,
    maxHr: raw.maxHr ?? null,
    ftp: raw.ftp ?? null,
    powerZones: (raw.powerZones as ManualZone[] | null) ?? null,
    hrZones: (raw.hrZones as ManualZone[] | null) ?? null,
    lastTestFileName: raw.lastTestFileName ?? null,
    lastTestAt: raw.lastTestAt ? String(raw.lastTestAt) : null,
    coachId: raw.coachId ?? null,
    userId: raw.userId ?? null,
    avatarLook: raw.avatarLook ?? null,
    tpAthleteId: raw.tpAthleteId ?? null,
    syncStatus: raw.syncStatus ?? null,
    createdAt: String(raw.createdAt || new Date().toISOString()),
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
  };
}

function normalizeWorkout(raw: any): GroupWorkoutSave {
  return {
    id: String(raw.id),
    kidId: String(raw.kidId),
    kidName: String(raw.kidName || ''),
    startedAt: typeof raw.startedAt === 'string' ? raw.startedAt : new Date(raw.startedAt).toISOString(),
    endedAt: typeof raw.endedAt === 'string' ? raw.endedAt : new Date(raw.endedAt).toISOString(),
    durationSec: Number(raw.durationSec) || 0,
    ftp: Number(raw.ftp) || 0,
    maxHr: Number(raw.maxHr) || 0,
    trainerKind: (raw.trainerKind as GroupWorkoutSave['trainerKind']) || 'dumb',
    avgPower: Number(raw.avgPower) || 0,
    avgHr: Number(raw.avgHr) || 0,
    maxPower: Number(raw.maxPower) || 0,
    maxHrReached: Number(raw.maxHrReached) || 0,
    track: Array.isArray(raw.track) ? raw.track : [],
    workoutPlan: raw.workoutPlan ?? null,
    fileName: raw.fileName ?? null,
    filePath: raw.filePath ?? null,
    eventId: raw.eventId ?? null,
  };
}

function mergeWorkouts(server: GroupWorkoutSave[], local: GroupWorkoutSave[]): GroupWorkoutSave[] {
  const map = new Map<string, GroupWorkoutSave>();
  for (const w of local) map.set(w.id, w);
  for (const w of server) {
    const prev = map.get(w.id);
    map.set(w.id, prev ? { ...prev, ...w, track: w.track?.length ? w.track : prev.track } : w);
  }
  // Dedup by kidId+startedAt when ids differ (local fallback vs server)
  const byKey = new Map<string, GroupWorkoutSave>();
  for (const w of map.values()) {
    const key = `${w.kidId}|${w.startedAt.slice(0, 19)}`;
    const existing = byKey.get(key);
    if (!existing || (w.fileName && !existing.fileName) || w.id.length > existing.id.length) {
      byKey.set(key, w);
    }
  }
  return [...byKey.values()]
    .filter((w) => !isTestRideEventId(w.eventId))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function loadGroupKidsLocal(): GroupKid[] {
  try {
    const raw = localStorage.getItem(KIDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeKid) : [];
  } catch {
    return [];
  }
}

function saveKidsLocal(kids: GroupKid[]): void {
  localStorage.setItem(KIDS_KEY, JSON.stringify(kids));
}

export async function loadGroupKids(): Promise<GroupKid[]> {
  try {
    const res = await fetch(`${apiBase()}/api/group-kids`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const data = await res.json();
      const kids = Array.isArray(data) ? data.map(normalizeKid) : [];
      saveKidsLocal(kids);
      return kids;
    }
  } catch { /* fallback */ }
  return loadGroupKidsLocal();
}

export type GroupKidInput = {
  id?: string;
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
  email?: string | null;
  password?: string | null;
};

export type GroupKidSave = GroupKid & {
  loginEmail?: string | null;
  loginPassword?: string | null;
};

export async function saveSelfRiderMetrics(input: {
  ftp?: number | null;
  weightKg?: number | null;
  maxHr?: number | null;
}): Promise<GroupKid> {
  const res = await fetch(`${apiBase()}/api/group-kids/self`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(input),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'A saját adatok nem menthetők.');
  const kid = normalizeKid(body);
  const kids = loadGroupKidsLocal();
  const idx = kids.findIndex((item) => item.id === kid.id);
  if (idx >= 0) kids[idx] = kid;
  else kids.push(kid);
  saveKidsLocal(kids);
  return kid;
}

export async function ensureSelfRider(user: { id: string; name?: string | null }): Promise<GroupKid> {
  try {
    const res = await fetch(`${apiBase()}/api/group-kids/self`, {
      method: 'POST',
      headers: authHeaders(),
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const kid = normalizeKid(await res.json());
      const kids = loadGroupKidsLocal();
      const idx = kids.findIndex((item) => item.id === kid.id || item.userId === user.id || item.id === `self-${user.id}`);
      if (idx >= 0) kids[idx] = { ...kid, userId: kid.userId || user.id };
      else kids.push({ ...kid, userId: kid.userId || user.id });
      saveKidsLocal(kids);
      return { ...kid, userId: kid.userId || user.id };
    }
  } catch { /* fallback */ }

  const kids = loadGroupKidsLocal();
  const existing = kids.find((item) => item.userId === user.id || item.id === `self-${user.id}`);
  if (existing) return existing;
  const now = new Date().toISOString();
  const kid: GroupKid = {
    id: `self-${user.id}`,
    userId: user.id,
    name: String(user.name || 'Admin').trim() || 'Admin',
    weightKg: 75,
    heightCm: null,
    test10minWatt: null,
    test1minWatt: null,
    thresholdHr: null,
    maxHr: 185,
    ftp: 200,
    powerZones: null,
    hrZones: null,
    lastTestFileName: null,
    lastTestAt: null,
    createdAt: now,
    updatedAt: now,
  };
  kids.push(kid);
  saveKidsLocal(kids);
  return kid;
}

export async function upsertGroupKid(input: GroupKidInput): Promise<GroupKidSave> {
  const payload = {
    ...input,
    name: input.name.trim(),
  };

  try {
    const res = await fetch(`${apiBase()}/api/group-kids`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      const kid = {
        ...normalizeKid(body),
        loginEmail: body.loginEmail ?? null,
        loginPassword: body.loginPassword ?? null,
      };
      const kids = loadGroupKidsLocal();
      const idx = kids.findIndex((k) => k.id === kid.id);
      if (idx >= 0) kids[idx] = kid;
      else kids.push(kid);
      saveKidsLocal(kids);
      return kid;
    }
    if (res.status >= 400 && res.status < 500) {
      throw new Error(body.error || 'A résztvevő nem menthető.');
    }
  } catch (err) {
    if (err instanceof Error && err.message && err.message !== 'Failed to fetch') throw err;
  }

  const kids = loadGroupKidsLocal();
  const now = new Date().toISOString();
  if (input.id) {
    const idx = kids.findIndex((k) => k.id === input.id);
    if (idx >= 0) {
      kids[idx] = { ...kids[idx], ...payload, updatedAt: now } as GroupKid;
      saveKidsLocal(kids);
      return kids[idx];
    }
  }
  const kid: GroupKid = {
    id: uid(),
    name: payload.name,
    weightKg: payload.weightKg ?? null,
    heightCm: payload.heightCm ?? null,
    test10minWatt: payload.test10minWatt ?? null,
    test1minWatt: payload.test1minWatt ?? null,
    thresholdHr: payload.thresholdHr ?? null,
    maxHr: payload.maxHr ?? null,
    ftp: payload.ftp ?? null,
    powerZones: payload.powerZones ?? null,
    hrZones: payload.hrZones ?? null,
    lastTestFileName: payload.lastTestFileName ?? null,
    lastTestAt: payload.lastTestAt ?? null,
    createdAt: now,
    updatedAt: now,
  };
  kids.push(kid);
  saveKidsLocal(kids);
  return kid;
}

export async function deleteGroupKid(id: string): Promise<void> {
  try {
    await fetch(`${apiBase()}/api/group-kids/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
  } catch { /* */ }
  saveKidsLocal(loadGroupKidsLocal().filter((k) => k.id !== id));
}

export function loadGroupWorkoutsLocal(): GroupWorkoutSave[] {
  try {
    const raw = localStorage.getItem(WORKOUTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveGroupWorkout(
  workout: Omit<GroupWorkoutSave, 'id'>
): Promise<GroupWorkoutSave> {
  try {
    const res = await fetch(`${apiBase()}/api/group-workouts`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(workout),
    });
    if (res.ok) {
      const saved = await res.json();
      const full: GroupWorkoutSave = {
        ...workout,
        id: saved.id || uid(),
        fileName: saved.fileName ?? null,
        filePath: saved.filePath ?? null,
      };
      const all = loadGroupWorkoutsLocal();
      all.unshift(full);
      localStorage.setItem(WORKOUTS_KEY, JSON.stringify(all.slice(0, 500)));
      return full;
    }
  } catch { /* fallback */ }

  const full: GroupWorkoutSave = { ...workout, id: uid() };
  const all = loadGroupWorkoutsLocal();
  all.unshift(full);
  localStorage.setItem(WORKOUTS_KEY, JSON.stringify(all.slice(0, 500)));
  return full;
}

export function getWorkoutsForKidLocal(kidId: string): GroupWorkoutSave[] {
  return loadGroupWorkoutsLocal().filter((w) => w.kidId === kidId);
}

/** Szerver + localStorage merge, duplikációmentesen */
export async function fetchWorkoutsForKid(kidId: string): Promise<GroupWorkoutSave[]> {
  const local = getWorkoutsForKidLocal(kidId).filter((w) => !isTestRideEventId(w.eventId));
  try {
    const res = await fetch(
      `${apiBase()}/api/group-workouts?kidId=${encodeURIComponent(kidId)}`,
      { headers: authHeaders() }
    );
    if (res.ok) {
      const data = await res.json();
      const server = Array.isArray(data) ? data.map(normalizeWorkout) : [];
      const merged = mergeWorkouts(server, local);
      const all = loadGroupWorkoutsLocal().filter((w) => w.kidId !== kidId).concat(merged);
      localStorage.setItem(WORKOUTS_KEY, JSON.stringify(all.slice(0, 500)));
      return merged;
    }
  } catch { /* */ }
  return local;
}

/** @deprecated use fetchWorkoutsForKid */
export function getWorkoutsForKid(kidId: string): GroupWorkoutSave[] {
  return getWorkoutsForKidLocal(kidId);
}

export function downloadWorkoutJson(workout: GroupWorkoutSave): void {
  const blob = new Blob([JSON.stringify(workout, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `group-workout_${workout.kidName.replace(/\s+/g, '_')}_${workout.startedAt.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** TrainingPeaks-kompatibilis TCX – először szerverről, fallback helyi trackből */
export async function downloadWorkoutTcx(workout: GroupWorkoutSave): Promise<void> {
  const safe = (workout.kidName || 'kid').replace(/\s+/g, '_');
  const day = workout.startedAt.slice(0, 10);
  const filename = workout.fileName || `group-workout_${safe}_${day}.tcx`;

  try {
    const res = await fetch(
      `${apiBase()}/api/group-workouts/${encodeURIComponent(workout.id)}/tcx`,
      { headers: authHeaders() }
    );
    if (res.ok) {
      const text = await res.text();
      triggerDownload(new Blob([text], { type: 'application/vnd.garmin.tcx+xml' }), filename);
      return;
    }
  } catch { /* fallback */ }

  const xml = buildGroupTcxXml(workout);
  triggerDownload(new Blob([xml], { type: 'application/vnd.garmin.tcx+xml' }), filename);
}

/** Egy nap összes gyerekének TCX-e ZIP-ben (vagy egyenként ha üres track) */
export async function downloadWorkoutsZipForDay(day: string, workouts: GroupWorkoutSave[]): Promise<void> {
  const ofDay = workouts.filter((w) => w.startedAt.slice(0, 10) === day);
  if (!ofDay.length) return;

  const files: Array<{ name: string; content: string }> = [];
  for (const w of ofDay) {
    const safe = (w.kidName || 'kid').replace(/[^\w\-]+/g, '_');
    let content = '';
    try {
      const res = await fetch(
        `${apiBase()}/api/group-workouts/${encodeURIComponent(w.id)}/tcx`,
        { headers: authHeaders() }
      );
      if (res.ok) content = await res.text();
    } catch { /* */ }
    if (!content) content = buildGroupTcxXml(w);
    files.push({ name: `${safe}_${day}.tcx`, content });
  }

  const zip = buildStoreZip(files);
  triggerDownload(zip, `group-workouts_${day}.zip`);
}
