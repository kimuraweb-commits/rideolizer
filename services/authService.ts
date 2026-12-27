import { User, UserSession } from '../types/user';

// API base – böngészőben relatív útvonal (fetch('/api/...') → same origin, Vite proxy)
const getApiBaseUrl = (): string => {
  try {
    const viteEnv = (import.meta as any)?.env;
    const fromEnv = viteEnv?.VITE_API_BASE_URL as string | undefined;
    if (fromEnv && typeof fromEnv === 'string') {
      return fromEnv.replace(/\/api\/?$/, '').replace(/\/$/, '');
    }
  } catch {}
  if (typeof window !== 'undefined') {
    return ''; // Relatív: /api/... mindig a jelenlegi originra megy
  }
  return (process.env.VITE_API_BASE_URL || process.env.API_BASE_URL || 'http://localhost:3001').replace(/\/api\/?$/, '').replace(/\/$/, '');
};

const API_BASE_URL = getApiBaseUrl();

// Debug: logoljuk az API base URL-t indításkor (csak fejlesztésben)
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  console.log(`[authService] API_BASE_URL = ${API_BASE_URL}`);
}

const SESSION_KEY = 'userSession';
const TOKEN_KEY = 'authToken';

// Legacy token helpers (megosztási linkekhez / lokális userService-hez)
const generateToken = (): string => {
  return (
    (typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2)) +
    '-' +
    Date.now().toString(36)
  );
};

const getTokenExpiry = (): number => {
  return Date.now() + 365 * 24 * 60 * 60 * 1000;
};

export const authService = {
  // Get current session from localStorage
  getCurrentSession: (): UserSession | null => {
    if (typeof window === 'undefined') return null;
    
    const sessionStr = localStorage.getItem(SESSION_KEY);
    if (!sessionStr) return null;
    
    try {
      const session = JSON.parse(sessionStr);
      // Kis normalizálás: régi nagybetűs role-ok (ADMIN/COACH/ATHLETE) mappolása
      if (session?.user?.role === 'ADMIN') session.user.role = 'admin';
      if (session?.user?.role === 'COACH') session.user.role = 'coach';
      if (session?.user?.role === 'ATHLETE') session.user.role = 'athlete';
      if (session?.user?.role === 'ORGANIZER') session.user.role = 'organizer';
      // Check if session is still valid
      if (session.user && session.isAuthenticated) {
        return session;
      }
    } catch (e) {
      console.error('Error parsing session:', e);
    }
    
    return null;
  },

  // Set current session – normalize role before persisting so localStorage always has lowercase
  setCurrentSession: (session: UserSession): void => {
    if (typeof window === 'undefined') return;
    if (session?.user?.role) {
      const r = String(session.user.role).toUpperCase();
      if (r === 'ADMIN') session.user.role = 'admin';
      else if (r === 'COACH') session.user.role = 'coach';
      else if (r === 'ATHLETE') session.user.role = 'athlete';
      else if (r === 'ORGANIZER') session.user.role = 'organizer';
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  },

  // Clear session (logout)
  clearSession: (): void => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TOKEN_KEY);
  },

  // Store auth token from backend
  setAuthToken: (token: string) => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(TOKEN_KEY, token);
  },

  getAuthToken: (): string | null => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(TOKEN_KEY);
  },

  register: async (input: { name: string; email: string; password: string; role: 'athlete' | 'organizer' }): Promise<UserSession> => {
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'A regisztráció nem sikerült.');
    }
    const data = await res.json();
    const user = data.user as User;
    const role = (user.role as string).toUpperCase();
    if (role === 'ADMIN') user.role = 'admin';
    if (role === 'COACH') user.role = 'coach';
    if (role === 'ATHLETE') user.role = 'athlete';
    if (role === 'ORGANIZER') user.role = 'organizer';
    const session: UserSession = { user, isAuthenticated: true };
    authService.setAuthToken(data.token);
    authService.setCurrentSession(session);
    return session;
  },

  // Login against backend API
  login: async (email: string, password: string): Promise<UserSession> => {
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Hibás email vagy jelszó');
    }
    const data = await res.json();
    const user = data.user as User;
    const role = (user.role as string).toUpperCase();
    if (role === 'ADMIN') user.role = 'admin';
    if (role === 'COACH') user.role = 'coach';
    if (role === 'ATHLETE') user.role = 'athlete';
    if (role === 'ORGANIZER') user.role = 'organizer';
    const session: UserSession = { user, isAuthenticated: true };
    authService.setAuthToken(data.token);
    authService.setCurrentSession(session);
    return session;
  },

  listDevSwitchUsers: async (): Promise<Array<Pick<User, 'id' | 'name' | 'email' | 'role'>>> => {
    const token = authService.getAuthToken();
    if (!token) return [];
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/dev/switch-users`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },

  switchDevUser: async (userId: string): Promise<UserSession> => {
    const token = authService.getAuthToken();
    if (!token) throw new Error('Nincs bejelentkezett felhasználó');
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/dev/switch-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'A felhasználóváltás nem sikerült');
    }
    const data = await res.json();
    const user = data.user as User;
    const role = String(user.role || '').toUpperCase();
    if (role === 'ADMIN') user.role = 'admin';
    if (role === 'COACH') user.role = 'coach';
    if (role === 'ATHLETE') user.role = 'athlete';
    if (role === 'ORGANIZER') user.role = 'organizer';
    user.impersonating = Boolean(user.impersonating);
    const session: UserSession = { user, isAuthenticated: true };
    authService.setAuthToken(data.token);
    authService.setCurrentSession(session);
    return session;
  },

  // Fetch current user from backend (optional sync)
  refreshSessionFromBackend: async (): Promise<UserSession | null> => {
    const token = authService.getAuthToken();
    if (!token) return null;
    try {
      const base = API_BASE_URL ? `${API_BASE_URL}` : '';
      const res = await fetch(`${base}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const user = (await res.json()) as User;
      const r = (user.role as string)?.toUpperCase?.();
      if (r === 'ADMIN') user.role = 'admin';
      else if (r === 'COACH') user.role = 'coach';
      else if (r === 'ATHLETE') user.role = 'athlete';
      else if (r === 'ORGANIZER') user.role = 'organizer';
      user.impersonating = Boolean(user.impersonating);
      const session: UserSession = { user, isAuthenticated: true };
      authService.setCurrentSession(session);
      return session;
    } catch {
      return null;
    }
  },

  getAvatarLook: async (): Promise<unknown> => {
    const token = authService.getAuthToken();
    if (!token) return null;
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/me/avatar`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.look ?? null;
  },

  saveAvatarLook: async (look: unknown): Promise<void> => {
    const token = authService.getAuthToken();
    if (!token) throw new Error('Nincs bejelentkezett felhasználó');
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/me/avatar`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(look),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Az avatar nem menthető');
    }
  },

  forgotPassword: async (email: string): Promise<{ message: string; resetUrl?: string }> => {
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'A jelszó-visszaállítás nem indítható.');
    return { message: data.message || 'Ha van ilyen fiók, elküldtük a visszaállító linket.', resetUrl: data.resetUrl };
  },

  resetPassword: async (token: string, password: string): Promise<void> => {
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'A jelszó nem állítható vissza.');
  },

  // Change password
  changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
    const token = authService.getAuthToken();
    if (!token) throw new Error('Nincs bejelentkezett felhasználó');
    const base = API_BASE_URL ? `${API_BASE_URL}` : '';
    const res = await fetch(`${base}/api/me/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Hiba a jelszó módosításakor');
    }
  },

  // Legacy helpers – a meglévő lokális userService miatt meghagyva
  generateAthleteToken: (): { token: string; expiry: number } => {
    return {
      token: generateToken(),
      expiry: getTokenExpiry(),
    };
  },

  isTokenValid: (expiry?: number): boolean => {
    if (!expiry) return false;
    return Date.now() < expiry;
  },
};
