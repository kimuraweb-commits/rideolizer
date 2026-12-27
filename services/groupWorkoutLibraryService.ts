import { WorkoutPlan } from '../utils/parsers/tpWorkoutParser';
import { authService } from './authService';

export interface LibraryWorkout {
  id: string;
  name: string;
  savedAt: string;
  plan: WorkoutPlan;
  sourceFileName?: string | null;
}

const LOCAL_KEY = 'velonizer_group_workout_library_v1';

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

function loadLocal(): LibraryWorkout[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocal(items: LibraryWorkout[]): void {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(items.slice(0, 100)));
}

function uid(): string {
  return `lib_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export async function listLibraryWorkouts(): Promise<LibraryWorkout[]> {
  try {
    const res = await fetch(`${apiBase()}/api/group-workout-library`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        saveLocal(data);
        return data;
      }
    }
  } catch { /* */ }
  return loadLocal();
}

export async function saveLibraryWorkout(plan: WorkoutPlan, name?: string): Promise<LibraryWorkout> {
  const item: LibraryWorkout = {
    id: uid(),
    name: (name || plan.name || 'Edzés').trim(),
    savedAt: new Date().toISOString(),
    plan,
    sourceFileName: plan.sourceFileName || null,
  };

  try {
    const res = await fetch(`${apiBase()}/api/group-workout-library`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(item),
    });
    if (res.ok) {
      const saved = await res.json();
      const next = [saved, ...loadLocal().filter((x) => x.id !== saved.id)];
      saveLocal(next);
      return saved;
    }
  } catch { /* */ }

  const next = [item, ...loadLocal()];
  saveLocal(next);
  return item;
}

export async function deleteLibraryWorkout(id: string): Promise<void> {
  try {
    await fetch(`${apiBase()}/api/group-workout-library/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
  } catch { /* */ }
  saveLocal(loadLocal().filter((x) => x.id !== id));
}
