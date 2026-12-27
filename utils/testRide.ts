import { isCourseDesignId, type CourseDesignId } from '../components/groupTraining/courseDesigns';
import type { UserSession } from '../types/user';
import { CYCLOCROSS_WORKOUT_CHOICES } from './cyclocrossWorkouts';
import { STARTER_WORKOUTS } from './starterWorkouts';
import { VELODROME_EVENTS } from './velodromeEvents';

export type TestRideWorkout = {
  id: string;
  label: string;
  blurb: string;
};

export const TEST_RIDE_FREERIDE_ID = 'freeride';

const ALIASES: Record<string, CourseDesignId> = {
  tuscan: 'tuscan',
  toszkan: 'tuscan',
  'toszkán': 'tuscan',
  forest: 'forest',
  erdo: 'forest',
  'erdő': 'forest',
  coast: 'coast',
  tengerpart: 'coast',
  velodrome: 'velodrome',
  velodrom: 'velodrome',
  cyclocross: 'cyclocross',
  classics: 'classics',
  klasszikusok: 'classics',
  klasszikus: 'classics',
};

export const TEST_RIDE_LINKS: Array<{ design: CourseDesignId; slug: string; label: string }> = [
  { design: 'tuscan', slug: 'toszkan', label: 'Toszkán' },
  { design: 'forest', slug: 'erdo', label: 'Erdő' },
  { design: 'coast', slug: 'tengerpart', label: 'Tengerpart' },
  { design: 'velodrome', slug: 'velodrom', label: 'Velodrom' },
  { design: 'cyclocross', slug: 'cyclocross', label: 'Cyclocross' },
  { design: 'classics', slug: 'klasszikusok', label: 'Klasszikusok' },
];

export function parseTestRideDesign(value: string | null | undefined): CourseDesignId | null {
  if (!value) return null;
  const key = value.trim().toLowerCase();
  if (isCourseDesignId(key)) return key;
  return ALIASES[key] || null;
}

export function readTestRideFromLocation(location: Pick<Location, 'search' | 'pathname'> = window.location): CourseDesignId | null {
  const params = new URLSearchParams(location.search);
  const fromQuery = parseTestRideDesign(params.get('teszt') || params.get('test'));
  if (fromQuery) return fromQuery;
  const path = location.pathname.replace(/\/+$/, '');
  const match = path.match(/\/teszt\/([^/]+)$/i);
  return parseTestRideDesign(match?.[1] ? decodeURIComponent(match[1]) : null);
}

export function testRideWorkouts(design: CourseDesignId): TestRideWorkout[] {
  if (design === 'velodrome') {
    return VELODROME_EVENTS.map((event) => ({
      id: event.id,
      label: event.name,
      blurb: event.blurb,
    }));
  }
  if (design === 'cyclocross') return CYCLOCROSS_WORKOUT_CHOICES;
  return [
    {
      id: TEST_RIDE_FREERIDE_ID,
      label: 'Szabad menet',
      blurb: 'A világ saját profilján, célwatt nélkül.',
    },
    ...STARTER_WORKOUTS.map((item) => ({
      id: item.id,
      label: item.plan.name,
      blurb: item.plan.description,
    })),
  ];
}

export function defaultTestRideWorkoutId(design: CourseDesignId): string {
  return testRideWorkouts(design)[0]?.id || TEST_RIDE_FREERIDE_ID;
}

export function normalizeTestRideWorkoutId(design: CourseDesignId, value: string | null | undefined): string {
  const id = String(value || '').trim();
  if (testRideWorkouts(design).some((item) => item.id === id)) return id;
  const key = id.toLowerCase();
  if (design !== 'velodrome' && design !== 'cyclocross' && (!key || key === 'szabad' || key === 'freeride' || key === 'szabadmenet')) {
    return TEST_RIDE_FREERIDE_ID;
  }
  if (design === 'cyclocross' && (!key || key === 'kor' || key === 'kör' || key === 'cx-loop')) {
    return defaultTestRideWorkoutId(design);
  }
  return defaultTestRideWorkoutId(design);
}

export function readTestRideWorkoutFromLocation(
  location: Pick<Location, 'search' | 'pathname'> = window.location,
): string | null {
  const design = readTestRideFromLocation(location);
  if (!design) return null;
  const params = new URLSearchParams(location.search);
  return normalizeTestRideWorkoutId(
    design,
    params.get('edzes') || params.get('edzés') || params.get('tipus') || params.get('workout'),
  );
}

export function testRideUrl(design: CourseDesignId, workoutId?: string | null, origin = ''): string {
  const slug = TEST_RIDE_LINKS.find((item) => item.design === design)?.slug || design;
  const resolved = workoutId ? normalizeTestRideWorkoutId(design, workoutId) : defaultTestRideWorkoutId(design);
  const extra = workoutId && resolved !== defaultTestRideWorkoutId(design)
    ? `&edzes=${encodeURIComponent(resolved)}`
    : '';
  return `${origin}/?teszt=${slug}${extra}`;
}

export function guestTestSession(): UserSession {
  return {
    isAuthenticated: true,
    user: {
      id: 'teszt-guest',
      email: 'teszt@rideolizer.local',
      name: 'Teszt',
      role: 'admin',
      createdAt: new Date().toISOString(),
    },
  };
}

export function isTestRideEventId(eventId: string | null | undefined): boolean {
  return String(eventId || '').startsWith('teszt_');
}

export function testRideRouteId(design: CourseDesignId): string | null {
  if (design === 'tuscan') return 'builtin-strade-medio';
  if (design === 'forest') return 'builtin-matra-kozep';
  if (design === 'classics') return 'builtin-rvv-blue';
  return null;
}
