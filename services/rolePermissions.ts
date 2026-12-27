import { UserRole } from '../types/user';

export interface RolePermissions {
  canSeeAllAthletes: boolean;
  canCreateAthlete: boolean;
  canDeleteAthlete: boolean;
  canStartTests: boolean;
  canStartHRVTest: boolean;
  canUploadMeasurements: boolean;
  canInviteAthlete: boolean;
  canExportData: boolean;
  canManageUsers: boolean;
  canSeeRoadmap: boolean;
}

const base: RolePermissions = {
  canSeeAllAthletes: false,
  canCreateAthlete: false,
  canDeleteAthlete: false,
  canStartTests: false,
  canStartHRVTest: false,
  canUploadMeasurements: false,
  canInviteAthlete: false,
  canExportData: false,
  canManageUsers: false,
  canSeeRoadmap: false,
};

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  admin: {
    ...base,
    canSeeAllAthletes: true,
    canCreateAthlete: true,
    canDeleteAthlete: true,
    canStartTests: true,
    canStartHRVTest: true,
    canUploadMeasurements: true,
    canInviteAthlete: true,
    canExportData: true,
    canManageUsers: true,
    canSeeRoadmap: true,
  },
  coach: {
    ...base,
    canSeeAllAthletes: true,
    canCreateAthlete: true,
    canDeleteAthlete: true,
    canStartTests: true,
    canStartHRVTest: true,
    canUploadMeasurements: true,
    canInviteAthlete: true,
    canExportData: false,
    canManageUsers: false,
    canSeeRoadmap: false,
  },
  athlete: {
    ...base,
    canStartHRVTest: true,
  },
  organizer: {
    ...base,
  },
};

/** Case-insensitive check if role is admin or coach */
export const isAdminOrCoach = (role: string | null | undefined): boolean =>
  /^(admin|coach)$/i.test(String(role || ''));

/** Case-insensitive role checks */
export const isAdmin = (r: string | null | undefined) => /^admin$/i.test(String(r || ''));
export const isCoach = (r: string | null | undefined) => /^coach$/i.test(String(r || ''));
export const isAthlete = (r: string | null | undefined) => /^athlete$/i.test(String(r || ''));
export const isOrganizer = (r: string | null | undefined) => /^organizer$/i.test(String(r || ''));

export const getPermissionsForRole = (role: UserRole | string | null | undefined): RolePermissions => {
  if (!role) return ROLE_PERMISSIONS.athlete;
  const normalized = (typeof role === 'string' ? role : '').toLowerCase();
  if (normalized === 'admin') return ROLE_PERMISSIONS.admin;
  if (normalized === 'coach') return ROLE_PERMISSIONS.coach;
  if (normalized === 'athlete') return ROLE_PERMISSIONS.athlete;
  if (normalized === 'organizer') return ROLE_PERMISSIONS.organizer;
  return ROLE_PERMISSIONS.athlete;
};

