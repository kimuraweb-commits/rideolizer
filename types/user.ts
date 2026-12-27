export type UserRole = 'admin' | 'coach' | 'athlete' | 'organizer';

/** User context for storage/API operations (multi-tenant). */
export interface StorageContext {
  userId: string;
  userRole: UserRole;
  coachId?: string; // For athletes
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  locale?: string; // hu | en
  createdAt: string;
  // Coach specific
  athletes?: string[]; // Array of athlete IDs
  // Athlete specific
  coachId?: string; // ID of the coach
  token?: string; // Access token for athletes
  tokenExpiry?: number; // Token expiry timestamp
  impersonating?: boolean; // Admin belépett egy másik felhasználóként
}

export interface UserSession {
  user: User;
  isAuthenticated: boolean;
}
