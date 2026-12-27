import React, { useEffect, useState } from 'react';
import { UserSession } from '../../types/user';
import { authService } from '../../services/authService';
import { loadBuiltinRouteById } from '../../services/groupRouteLibraryService';
import { RiderAvatar } from '../groupTraining/RiderAvatar';
import { courseIsFlat, type CourseDesignId } from '../groupTraining/courseDesigns';
import { RouteProfile } from '../groupTraining/RouteProfile';
import { WorkoutProfile } from '../groupTraining/WorkoutProfile';
import { defaultLook, parseRiderLook, type RiderLook } from '../../utils/riderLook';
import type { RideNav } from '../layout/Header';
import type { GpxRoute } from '../../utils/parsers/gpxRouteParser';
import { CYCLOCROSS_LOOP_ID, loadCyclocrossWorkouts, type CyclocrossWorkout } from '../../utils/cyclocrossWorkouts';
import { starterWorkoutById } from '../../utils/starterWorkouts';
import { testRideRouteId } from '../../utils/testRide';
import { velodromeEventById, type VelodromeEventId } from '../../utils/velodromeEvents';
import { velodromeEventRoute, worldProfileRoute } from '../../utils/worldRoute';
import { fetchCalendar, type CalendarEvent } from '../../services/calendarService';
import { isAdmin } from '../../services/rolePermissions';
import { isDayPlan } from '../../utils/dayPlan';
import {
  defaultTestRideWorkoutId,
  TEST_RIDE_FREERIDE_ID,
  TEST_RIDE_LINKS,
  testRideUrl,
  testRideWorkouts,
} from '../../utils/testRide';

const HOME_ART: Partial<Record<RideNav, string>> = {
  workouts: '/home/calendar.png',
  start: '/home/start.png',
  group: '/home/today.png',
};

function HomeArt({ src, className }: { src: string; className: string }) {
  return <img src={src} alt="" aria-hidden className={`pointer-events-none select-none object-contain ${className}`} />;
}

const LOOK_STORE = 'rideolizer_avatar_';

function readLocalLook(userId: string): RiderLook | null {
  try {
    return parseRiderLook(JSON.parse(localStorage.getItem(LOOK_STORE + userId) || 'null'));
  } catch {
    return null;
  }
}

function dayBounds(date: Date): { from: Date; to: Date } {
  const from = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  to.setMilliseconds(-1);
  return { from, to };
}

function formatRemain(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} óra ${m} perc`;
  if (m > 0) return `${m} perc ${String(s).padStart(2, '0')} mp`;
  return `${s} mp`;
}

function eventTiming(event: CalendarEvent, now: number): { timeLabel: string | null; remainLabel: string | null; startable: boolean } {
  const start = new Date(event.scheduledAt).getTime();
  if (Number.isNaN(start)) return { timeLabel: null, remainLabel: null, startable: true };
  if (isDayPlan(event.startMode)) {
    const end = start + 24 * 60 * 60 * 1000;
    const dayLabel = new Date(start).toLocaleDateString('hu-HU');
    if (now < start) return { timeLabel: dayLabel, remainLabel: `még ${formatRemain(start - now)}`, startable: false };
    if (now < end) return { timeLabel: dayLabel, remainLabel: 'aznap bármikor indítható', startable: true };
    return { timeLabel: dayLabel, remainLabel: 'a nap lejárt', startable: false };
  }
  const timeLabel = new Date(start).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
  if (now < start) return { timeLabel, remainLabel: `még ${formatRemain(start - now)}`, startable: false };
  const durationMs = event.durationMin != null ? event.durationMin * 60_000 : null;
  if (durationMs != null && now < start + durationMs) {
    return { timeLabel, remainLabel: `folyamatban · még ${formatRemain(start + durationMs - now)}`, startable: true };
  }
  return { timeLabel, remainLabel: 'az időpontja elérkezett', startable: true };
}

export const HomeView: React.FC<{
  session: UserSession;
  onNavigate: (nav: RideNav) => void;
  onStartEvent?: (event: CalendarEvent) => void;
}> = ({ session, onNavigate, onStartEvent }) => {
  const athlete = /^athlete$/i.test(session.user.role);
  const admin = isAdmin(session.user.role);
  const [look, setLook] = useState<RiderLook>(() => readLocalLook(session.user.id) || defaultLook(0));
  const [testDesign, setTestDesign] = useState<CourseDesignId>('tuscan');
  const [testWorkout, setTestWorkout] = useState(() => defaultTestRideWorkoutId('tuscan'));
  const testWorkouts = testRideWorkouts(testDesign);
  const [cycloWorkouts, setCycloWorkouts] = useState<CyclocrossWorkout[]>([]);
  const [builtinRoutes, setBuiltinRoutes] = useState<Partial<Record<CourseDesignId, GpxRoute>>>({});
  const [todayEvents, setTodayEvents] = useState<CalendarEvent[]>([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!admin) return undefined;
    let cancelled = false;
    void loadCyclocrossWorkouts().then((items) => {
      if (!cancelled) setCycloWorkouts(items);
    }).catch(() => {
      if (!cancelled) setCycloWorkouts([]);
    });
    void Promise.all((['tuscan', 'forest', 'classics'] as CourseDesignId[]).map(async (design) => {
      const routeId = testRideRouteId(design);
      const route = routeId ? await loadBuiltinRouteById(routeId).catch(() => null) : null;
      return [design, route] as const;
    })).then((rows) => {
      if (cancelled) return;
      const next: Partial<Record<CourseDesignId, GpxRoute>> = {};
      for (const [design, route] of rows) {
        if (route) next[design] = route;
      }
      setBuiltinRoutes(next);
    });
    return () => { cancelled = true; };
  }, [admin]);

  useEffect(() => {
    let cancelled = false;
    const local = readLocalLook(session.user.id);
    authService.getAvatarLook().then((remote) => {
      if (!cancelled) setLook(parseRiderLook(remote) || local || defaultLook(0));
    }).catch(() => {
      if (!cancelled) setLook(local || defaultLook(0));
    });
    return () => { cancelled = true; };
  }, [session.user.id]);

  useEffect(() => {
    if (!athlete) {
      setTodayEvents([]);
      return undefined;
    }
    let cancelled = false;
    const { from, to } = dayBounds(new Date());
    void fetchCalendar(from.toISOString(), to.toISOString())
      .then((data) => {
        if (cancelled) return;
        const events = (data.events || [])
          .filter((event) => {
            const at = new Date(event.scheduledAt);
            return at >= from && at <= to && event.status !== 'cancelled';
          })
          .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
        setTodayEvents(events);
      })
      .catch(() => {
        if (!cancelled) setTodayEvents([]);
      });
    return () => { cancelled = true; };
  }, [athlete, session.user.id]);

  useEffect(() => {
    if (!todayEvents.length) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [todayEvents.length]);

  const tiles: Array<{
    id: RideNav;
    title: string;
    subtitle: string;
    color: string;
    ink?: string;
    wide?: boolean;
  }> = athlete
    ? (todayEvents.length > 0
      ? [
          {
            id: 'workouts',
            title: 'Naptár',
            subtitle: 'Időzített és mentett menetek',
            color: '#4ec4e0',
          },
          {
            id: 'start',
            title: 'Edzés indítása',
            subtitle: 'Világ, szabad menet vagy ERG',
            color: '#f6c945',
          },
        ]
      : [
          {
            id: 'start',
            title: 'Edzés indítása',
            subtitle: 'Világ, szabad menet vagy ERG',
            color: '#f6c945',
            wide: true,
          },
          {
            id: 'workouts',
            title: 'Naptár',
            subtitle: 'Időzített és mentett menetek',
            color: '#4ec4e0',
          },
        ])
    : [
        {
          id: 'group',
          title: 'Közös edzés',
          subtitle: 'Résztvevők, helyi menet, token',
          color: '#f6c945',
          wide: true,
        },
        {
          id: 'routes',
          title: 'Pályák',
          subtitle: 'Világok, saját GPX, saját menet',
          color: '#f07167',
          ink: '#fff',
        },
        {
          id: 'workouts',
          title: 'Naptár',
          subtitle: 'Időzített és mentett menetek',
          color: '#4ec4e0',
        },
      ];

  return (
    <div className="nb-page nb-page-wide">
      <div className="mb-4">
        <div className="nb-kicker">Főoldal</div>
        <h1 className="nb-title text-3xl sm:text-5xl">{session.user.name}</h1>
      </div>

      <div className="grid items-stretch gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,38%)]">
        <div className={`grid gap-3 sm:gap-4 ${athlete && todayEvents.length > 0 ? '' : 'auto-rows-[minmax(160px,1fr)] sm:auto-rows-[minmax(210px,1fr)] sm:grid-cols-2'}`}>
          {athlete && todayEvents.map((event) => {
            const timing = eventTiming(event, now);
            return (
              <div
                key={event.id}
                className="nb-card relative flex min-h-[220px] flex-col justify-end overflow-hidden p-4 sm:min-h-[240px] sm:p-5"
                style={{ background: '#3ec6b0' }}
              >
                <HomeArt src="/home/today.png" className="mx-auto mb-2 h-28 w-auto max-w-full sm:absolute sm:right-3 sm:top-3 sm:mb-0 sm:h-[78%] sm:max-w-[46%]" />
                <div className="relative z-10 sm:max-w-[54%]">
                  <div className="nb-kicker">Mai edzés</div>
                  <div className="nb-title mt-1 text-2xl sm:text-3xl">{event.title}</div>
                  <div className="mt-1 text-sm font-bold">
                    {event.rideMode === 'workout' ? 'ERG' : 'Freeride'}
                    {event.routeName ? ` · ${event.routeName}` : ''}
                    {event.durationMin != null ? ` · ${event.durationMin} perc` : ''}
                    {event.plan?.name ? ` · ${event.plan.name}` : ''}
                  </div>
                  {timing.timeLabel && (
                    <div className="mt-2 text-base font-black">
                      {isDayPlan(event.startMode) ? `Nap ${timing.timeLabel}` : `Kezdés ${timing.timeLabel}`}
                      {timing.remainLabel ? ` · ${timing.remainLabel}` : ''}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {onStartEvent && timing.startable !== false && (
                      <button type="button" className="nb-btn text-xs" onClick={() => onStartEvent(event)}>
                        {timing.remainLabel?.startsWith('még ') ? 'Belépés' : 'Indítás'}
                      </button>
                    )}
                    {onStartEvent && timing.startable === false && timing.remainLabel?.startsWith('még ') && (
                      <button type="button" className="nb-btn text-xs" onClick={() => onStartEvent(event)}>
                        Belépés
                      </button>
                    )}
                    <button type="button" className="nb-btn nb-btn-ghost text-xs" onClick={() => onNavigate('workouts')}>
                      Naptár
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          <div className={athlete && todayEvents.length > 0 ? 'grid grid-cols-2 gap-3 sm:gap-4' : 'contents'}>
            {tiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => onNavigate(tile.id)}
                className={`nb-card relative flex min-h-[200px] flex-col justify-end overflow-hidden p-4 text-left sm:min-h-[210px] sm:p-5 ${tile.wide ? 'sm:col-span-2 sm:min-h-[240px]' : ''}`}
                style={{ background: tile.color, color: tile.ink || '#161616' }}
              >
                {HOME_ART[tile.id] && (
                  <HomeArt
                    src={HOME_ART[tile.id] as string}
                    className={`mx-auto mb-2 h-16 w-auto object-contain sm:absolute sm:right-3 sm:top-3 sm:mb-0 sm:h-[62%] ${tile.wide ? 'max-w-[70%] sm:max-w-[42%]' : 'max-w-[78%] sm:max-w-[58%]'}`}
                  />
                )}
                <div className="relative z-10">
                  <div className="nb-title text-2xl sm:text-3xl">{tile.title}</div>
                  <div className="mt-1 text-sm font-bold">{tile.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="nb-card flex min-h-[280px] flex-col overflow-hidden p-3 text-center sm:min-h-[360px] lg:min-h-[520px]"
          style={{ background: '#d7eef6' }}
        >
          <div className="min-h-0 flex-1">
            <RiderAvatar kitIndex={0} look={look} large />
          </div>
          <div className="nb-title mt-2 text-2xl sm:text-3xl">Profil</div>
          <div className="mt-1 pb-2 text-sm font-bold">{session.user.name}</div>
        </button>
      </div>

      {admin && (
      <div className="nb-card mt-4 p-4">
        <div className="nb-title text-xl sm:text-2xl">Tesztmenetek</div>
        <p className="mt-1 text-sm font-bold">Válaszd ki a pályát és az edzéstípust. A tesztedzés azonnal elindul.</p>
        <div className="mt-3 text-xs font-black uppercase">Pálya</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {TEST_RIDE_LINKS.map((item) => (
            <button
              key={item.design}
              type="button"
              aria-pressed={testDesign === item.design}
              className={`nb-btn text-xs ${testDesign === item.design ? '' : 'nb-btn-ghost'}`}
              onClick={() => {
                setTestDesign(item.design);
                setTestWorkout(defaultTestRideWorkoutId(item.design));
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-4 text-xs font-black uppercase">Edzéstípus</div>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {testWorkouts.map((item) => {
            const starter = starterWorkoutById(item.id);
            const cyclo = cycloWorkouts.find((workout) => workout.id === item.id) || null;
            const velo = testDesign === 'velodrome' ? velodromeEventById(item.id) : null;
            const freerideRoute = item.id === TEST_RIDE_FREERIDE_ID || item.id === CYCLOCROSS_LOOP_ID
              ? (builtinRoutes[testDesign] || worldProfileRoute(testDesign))
              : null;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={testWorkout === item.id}
                className={`nb-card p-3 text-left ${testWorkout === item.id ? 'ring-[3px] ring-black bg-[#f6c945]' : 'bg-white'}`}
                onClick={() => setTestWorkout(item.id)}
              >
                <div className="nb-title text-xl">{item.label}</div>
                <div className="mt-1 text-xs font-bold">{item.blurb}</div>
                <div className="mt-2 overflow-hidden rounded-xl border-[3px] border-black bg-white">
                  {starter && <WorkoutProfile plan={starter} height={56} />}
                  {cyclo && <WorkoutProfile plan={cyclo.plan} height={56} />}
                  {velo && <RouteProfile route={velodromeEventRoute(velo.id as VelodromeEventId)} height={56} flat />}
                  {freerideRoute && <RouteProfile route={freerideRoute} height={56} flat={courseIsFlat(testDesign)} />}
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-3">
          <a className="nb-btn w-full text-xs sm:w-auto" href={testRideUrl(testDesign, testWorkout)}>
            Tesztmenet indítása
          </a>
        </div>
      </div>
      )}
    </div>
  );
};
