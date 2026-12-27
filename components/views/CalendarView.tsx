import React, { useEffect, useMemo, useState } from 'react';
import type { UserSession } from '../../types/user';
import {
  BUILTIN_ROUTE,
  listUploadedRoutes,
  loadBuiltinRoutes,
} from '../../services/groupRouteLibraryService';
import { listLibraryWorkouts, type LibraryWorkout } from '../../services/groupWorkoutLibraryService';
import { downloadWorkoutJson, downloadWorkoutTcx, fetchWorkoutsForKid } from '../../services/groupTrainingService';
import { trainingLiveUrl } from '../../services/trainingService';
import { STARTER_WORKOUTS } from '../../utils/starterWorkouts';
import { WorkoutProfile } from '../groupTraining/WorkoutProfile';
import {
  acceptCoachLink,
  createCalendarEvent,
  createCoachAthlete,
  fetchCalendar,
  fetchCoachAthletes,
  rejectCoachLink,
  roomLink,
  shareCalendarEvent,
  type CalendarEvent,
  type CalendarWorkout,
  type CoachAthlete,
  type PendingLink,
  type RideMode,
  type StartMode,
} from '../../services/calendarService';
import type { GpxRoute } from '../../utils/parsers/gpxRouteParser';
import { dayPlanIsPast, dayPlanStartIso, isDayPlan, localDayInputValue } from '../../utils/dayPlan';

const WEEKDAYS = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];

function startOfWeek(date: Date): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const mondayOffset = (next.getDay() + 6) % 7;
  next.setDate(next.getDate() - mondayOffset);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date: Date, count: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + count);
  return next;
}

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function weekCells(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

function formatRideDuration(sec: number): string {
  const total = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} ó ${m} p`;
  if (m > 0) return `${m} perc ${s} mp`;
  return `${s} mp`;
}

function localInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function eventIsPast(event: CalendarEvent, now = Date.now()): boolean {
  if (isDayPlan(event.startMode)) return dayPlanIsPast(event.scheduledAt, now);
  return new Date(event.scheduledAt).getTime() <= now;
}

function eventIsDone(event: CalendarEvent, workouts: CalendarWorkout[]): boolean {
  if (event.status === 'done' || event.status === 'completed') return true;
  if (workouts.some((workout) => workout.eventId === event.id)) return true;
  return event.participants.length > 0 && event.participants.every((participant) => participant.status === 'completed');
}

function workoutForEvent(event: CalendarEvent, workouts: CalendarWorkout[]): CalendarWorkout | undefined {
  return workouts.find((workout) => workout.eventId === event.id);
}

export const CalendarView: React.FC<{
  session: UserSession;
  onStartEvent: (event: CalendarEvent) => void;
}> = ({ session, onStartEvent }) => {
  const staff = !/^athlete$/i.test(session.user.role);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [selected, setSelected] = useState(() => new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [workouts, setWorkouts] = useState<CalendarWorkout[]>([]);
  const [athletes, setAthletes] = useState<CoachAthlete[]>([]);
  const [pending, setPending] = useState<PendingLink[]>([]);
  const [routes, setRoutes] = useState<GpxRoute[]>([]);
  const [library, setLibrary] = useState<LibraryWorkout[]>([]);
  const [filterRiderId, setFilterRiderId] = useState('');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('Edzés');
  const [when, setWhen] = useState(() => localInputValue(new Date()));
  const [rideMode, setRideMode] = useState<RideMode>('freeride');
  const [startMode, setStartMode] = useState<StartMode>('scheduled');
  const [routeId, setRouteId] = useState(BUILTIN_ROUTE.id);
  const [planId, setPlanId] = useState('');
  const [riderIds, setRiderIds] = useState<string[]>([]);
  const [shareOwn, setShareOwn] = useState(false);
  const [dayOnly, setDayOnly] = useState(false);
  const [dayValue, setDayValue] = useState(() => localDayInputValue());
  const [sharePath, setSharePath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [watchRoomId, setWatchRoomId] = useState<string | null>(null);
  const [liveRiders, setLiveRiders] = useState<Array<{
    userId: string;
    name: string;
    elapsedSec: number;
    connected: boolean;
    healthHidden?: boolean;
    power?: number | null;
    heartRate?: number | null;
    cadence?: number | null;
    routeDistanceM?: number | null;
    routeSpeedKmh?: number | null;
  }>>([]);

  const cells = useMemo(() => weekCells(weekStart), [weekStart]);
  const selectedKey = dayKey(selected);

  const reload = async () => {
    const from = addDays(weekStart, -1);
    const to = addDays(weekStart, 8);
    const data = await fetchCalendar(from.toISOString(), to.toISOString(), filterRiderId || null);
    setEvents(data.events);
    setWorkouts(data.workouts);
    if (staff) {
      const roster = await fetchCoachAthletes();
      setAthletes(roster.athletes);
      setPending(roster.pending);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void reload()
      .then(() => { if (!cancelled) setError(null); })
      .catch((err: Error) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart, filterRiderId, session.user.id]);

  useEffect(() => {
    Promise.all([loadBuiltinRoutes(), listUploadedRoutes(), listLibraryWorkouts()])
      .then(([builtins, uploaded, plans]) => {
        const builtinIds = new Set(builtins.map((route) => route.id));
        setRoutes([...builtins, ...uploaded.filter((route) => !builtinIds.has(route.id))]);
        const starters = STARTER_WORKOUTS.map((item) => ({
          id: item.id,
          name: item.plan.name,
          savedAt: '',
          plan: item.plan,
          sourceFileName: item.plan.sourceFileName,
        }));
        setLibrary([...starters, ...plans]);
        setPlanId((prev) => prev || starters[0]?.id || plans[0]?.id || '');
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!watchRoomId) {
      setLiveRiders([]);
      return undefined;
    }
    let closed = false;
    let socket: WebSocket | null = null;
    let timer = 0;
    const open = () => {
      socket = new WebSocket(trainingLiveUrl(watchRoomId));
      socket.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'room') setLiveRiders(Array.isArray(msg.riders) ? msg.riders : []);
        } catch { /* */ }
      };
      socket.onclose = () => {
        if (closed) return;
        timer = window.setTimeout(open, 1200);
      };
    };
    open();
    return () => {
      closed = true;
      window.clearTimeout(timer);
      socket?.close();
    };
  }, [watchRoomId]);

  const dayEvents = events.filter((event) => dayKey(new Date(event.scheduledAt)) === selectedKey);
  const dayWorkouts = workouts.filter((workout) => dayKey(new Date(workout.startedAt)) === selectedKey);

  const selectDay = (day: Date) => {
    setSelected(day);
    setCreating(false);
    setSharePath(null);
    setError(null);
  };

  const openCreate = () => {
    const next = new Date(selected);
    next.setHours(18, 0, 0, 0);
    setWhen(localInputValue(next));
    setDayValue(localDayInputValue(selected));
    setDayOnly(false);
    setCreating(true);
    setSharePath(null);
    setError(null);
  };

  const saveEvent = async () => {
    setError(null);
    setNotice(null);
    try {
      const route = routes.find((item) => item.id === routeId) || routes[0];
      const plan = rideMode === 'workout' ? library.find((item) => item.id === planId)?.plan || null : null;
      if (rideMode === 'workout' && !plan) throw new Error('Válassz ERG edzéstervet.');
      const athleteDay = !staff && dayOnly;
      const staffDay = staff && startMode === 'day';
      const created = await createCalendarEvent({
        title: title.trim() || 'Edzés',
        scheduledAt: athleteDay || staffDay ? dayPlanStartIso(dayValue) : new Date(when).toISOString(),
        startMode: staff ? startMode : (athleteDay ? 'day' : shareOwn ? 'online' : 'scheduled'),
        rideMode,
        routeId: route?.id || null,
        routeName: route?.name || null,
        plan,
        riderIds: staff ? riderIds : undefined,
        createRoom: staff ? startMode !== 'local' : (athleteDay || shareOwn),
      });
      setCreating(false);
      if (created.path) setSharePath(created.path);
      setNotice(created.path ? 'Az edzés bekerült a naptárba, a token elkészült.' : 'Az edzés bekerült a naptárba.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Az edzés nem menthető.');
    }
  };

  return (
    <div className="nb-page nb-page-wide space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <div className="nb-kicker">Edzések</div>
          <h1 className="nb-title text-3xl sm:text-4xl">Naptár</h1>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex items-center gap-2">
            <button type="button" className="nb-btn nb-btn-ghost text-xs" onClick={() => {
              const next = addDays(weekStart, -7);
              setWeekStart(next);
              setSelected(next);
            }}>Előző</button>
            <div className="nb-title min-w-0 flex-1 whitespace-nowrap text-center text-base sm:flex-none sm:text-2xl">
              {weekStart.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })}
              {' – '}
              {addDays(weekStart, 6).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })}
            </div>
            <button type="button" className="nb-btn nb-btn-ghost text-xs" onClick={() => {
              const next = addDays(weekStart, 7);
              setWeekStart(next);
              setSelected(next);
            }}>Következő</button>
          </div>
          <button type="button" className="nb-btn w-full text-xs sm:w-auto" onClick={openCreate}>Új edzés</button>
        </div>
      </div>

      {staff && (
        <label className="block w-full max-w-xs text-sm font-black uppercase">
          Sportoló
          <select className="nb-select mt-1" value={filterRiderId} onChange={(e) => setFilterRiderId(e.target.value)}>
            <option value="">Összes kapcsolt</option>
            {athletes.map((athlete) => <option key={athlete.id} value={athlete.id}>{athlete.name}</option>)}
          </select>
        </label>
      )}

      {error && <div className="nb-card px-4 py-3 text-sm font-bold text-white" style={{ background: '#f07167' }}>{error}</div>}
      {notice && <div className="nb-card px-4 py-3 text-sm font-bold" style={{ background: '#3ec6b0' }}>{notice}</div>}
      {sharePath && (
        <div className="nb-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="text-sm font-bold break-all">{roomLink(sharePath)}</div>
          <button type="button" className="nb-btn text-xs" onClick={() => void navigator.clipboard.writeText(roomLink(sharePath))}>Token másolása</button>
        </div>
      )}

      <section className="nb-card p-3">
        <div className="mb-2 grid grid-cols-7 gap-0.5 text-center text-[10px] font-black uppercase sm:gap-1 sm:text-xs">
          {WEEKDAYS.map((day) => <div key={day}>{day}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {cells.map((day) => {
            const key = dayKey(day);
            const dayEventList = events.filter((event) => dayKey(new Date(event.scheduledAt)) === key);
            const planned = dayEventList.length;
            const done = workouts.filter((workout) => dayKey(new Date(workout.startedAt)) === key).length;
            const missed = dayEventList.some((event) => eventIsPast(event) && !eventIsDone(event, workouts));
            const finished = dayEventList.some((event) => eventIsPast(event) && eventIsDone(event, workouts));
            const tone = missed
              ? '#f07167'
              : finished || planned > 0
                ? '#4ec4e0'
                : done > 0
                  ? '#3ec6b0'
                  : '#fffdf8';
            return (
              <button
                key={key}
                type="button"
                onClick={() => selectDay(day)}
                className={`min-h-[44px] rounded-lg border-black p-1 text-left sm:min-h-[52px] sm:rounded-xl ${key === selectedKey ? 'border-[3px] ring-2 ring-black ring-offset-1' : 'border-[2px] sm:border-[3px]'}`}
                style={{ background: key === selectedKey && planned === 0 && done === 0 ? '#f6c945' : tone }}
              >
                <div className="text-xs font-black sm:text-sm">{day.getDate()}</div>
                <div className="mt-1 flex gap-1">
                  {planned > 0 && <span className="h-2 w-2 rounded-full border border-black bg-[#161616]" title={`${planned} terv`} />}
                  {done > 0 && <span className="h-2 w-2 rounded-full border border-black bg-white" title={`${done} kész`} />}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 space-y-3 rounded-xl border-[3px] border-black bg-[#fffdf8] p-3 sm:p-4">
          <div className="nb-title text-xl sm:text-2xl">{selected.toLocaleDateString('hu-HU')}</div>
          {dayEvents.length === 0 && dayWorkouts.length === 0 && <p className="text-sm font-bold">Erre a napra még nincs edzés. Az Új edzés gombbal vehetsz fel egyet.</p>}
            {dayEvents.map((event) => {
              const past = eventIsPast(event);
              const done = eventIsDone(event, workouts);
              const ride = workoutForEvent(event, workouts);
              const missed = past && !done;
              return (
              <div
                key={event.id}
                className={`rounded-xl border-[3px] border-black p-3 ${missed ? 'text-white' : ''}`}
                style={{ background: missed ? '#f07167' : '#4ec4e0' }}
              >
                <div className="font-black">{event.title}</div>
                <div className="text-xs font-bold">
                  {isDayPlan(event.startMode)
                    ? 'Aznap bármikor'
                    : new Date(event.scheduledAt).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}
                  {' · '}{event.rideMode === 'workout' ? 'ERG' : 'Freeride'}
                  {event.routeName ? ` · ${event.routeName}` : ''}
                </div>
                {past && done && ride && (
                  <>
                    <div className="mt-1 text-xs font-bold">
                      {formatRideDuration(ride.durationSec)}
                      {' · avg '}{ride.avgPower ?? '—'} W
                      {ride.maxPower != null ? ` · max ${ride.maxPower} W` : ''}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        className="nb-btn nb-btn-ghost text-xs"
                        onClick={() => {
                          void fetchWorkoutsForKid(ride.kidId).then((rows) => {
                            const full = rows.find((row) => row.id === ride.id);
                            if (full) return downloadWorkoutTcx(full);
                            return undefined;
                          });
                        }}
                      >
                        TCX
                      </button>
                      <button
                        type="button"
                        className="nb-btn nb-btn-ghost text-xs"
                        onClick={() => {
                          void fetchWorkoutsForKid(ride.kidId).then((rows) => {
                            const full = rows.find((row) => row.id === ride.id);
                            if (full) downloadWorkoutJson(full);
                          });
                        }}
                      >
                        JSON
                      </button>
                    </div>
                  </>
                )}
                {!(past && done) && !(isDayPlan(event.startMode) && past) && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="nb-btn text-xs" onClick={() => onStartEvent(event)}>
                    {new Date(event.scheduledAt).getTime() > Date.now() ? 'Belépés' : 'Indítás'}
                  </button>
                  {staff && event.roomId && (
                    <button
                      type="button"
                      className="nb-btn nb-btn-ghost text-xs"
                      onClick={() => setWatchRoomId((current) => current === event.roomId ? null : event.roomId)}
                    >
                      {watchRoomId === event.roomId ? 'Figyelés vége' : 'Élő figyelés'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="nb-btn nb-btn-ghost text-xs"
                    onClick={() => {
                      void shareCalendarEvent(event.id).then(async (share) => {
                        setSharePath(share.path);
                        setNotice('A token elkészült.');
                        await reload();
                      }).catch((err: Error) => setError(err.message));
                    }}
                  >
                    {staff ? 'Token' : 'Token megosztása'}
                  </button>
                </div>
                )}
              </div>
              );
            })}
            {dayWorkouts.filter((workout) => !dayEvents.some((event) => event.id === workout.eventId && eventIsPast(event) && eventIsDone(event, workouts))).map((workout) => (
              <div key={workout.id} className="rounded-xl border-[3px] border-black p-3" style={{ background: '#3ec6b0' }}>
                <div className="font-black">{workout.kidName || 'Menet'}</div>
                <div className="text-xs font-bold">
                  {formatRideDuration(workout.durationSec)}
                  {' · avg '}{workout.avgPower ?? '—'} W
                  {workout.maxPower != null ? ` · max ${workout.maxPower} W` : ''}
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="nb-btn nb-btn-ghost text-xs"
                    onClick={() => {
                      void fetchWorkoutsForKid(workout.kidId).then((rows) => {
                        const full = rows.find((row) => row.id === workout.id);
                        if (full) return downloadWorkoutTcx(full);
                        return undefined;
                      });
                    }}
                  >
                    TCX
                  </button>
                  <button
                    type="button"
                    className="nb-btn nb-btn-ghost text-xs"
                    onClick={() => {
                      void fetchWorkoutsForKid(workout.kidId).then((rows) => {
                        const full = rows.find((row) => row.id === workout.id);
                        if (full) downloadWorkoutJson(full);
                      });
                    }}
                  >
                    JSON
                  </button>
                </div>
              </div>
            ))}
        </div>

          {creating && (
            <div className="mt-3 space-y-3 rounded-xl border-[3px] border-black p-4">
              <h2 className="nb-title text-2xl">Új edzés</h2>
              <input className="nb-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cím" />
              {(!staff && dayOnly) || (staff && startMode === 'day') ? (
                <input className="nb-input" type="date" value={dayValue} onChange={(e) => setDayValue(e.target.value)} />
              ) : (
                <input className="nb-input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              )}
              <select className="nb-select" value={rideMode} onChange={(e) => setRideMode(e.target.value as RideMode)}>
                <option value="freeride">Freeride</option>
                <option value="workout">ERG edzés</option>
              </select>
              <select className="nb-select" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
                {routes.map((route) => <option key={route.id} value={route.id}>{route.name}</option>)}
              </select>
              {rideMode === 'workout' && (
                <>
                  <select className="nb-select" value={planId} onChange={(e) => setPlanId(e.target.value)}>
                    <option value="">ERG terv</option>
                    {library.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                  {library.find((item) => item.id === planId)?.plan && (
                    <div className="overflow-hidden rounded-xl border-[3px] border-black bg-white">
                      <WorkoutProfile plan={library.find((item) => item.id === planId)!.plan} height={56} />
                    </div>
                  )}
                </>
              )}
              {staff ? (
                <>
                  <select className="nb-select" value={startMode} onChange={(e) => setStartMode(e.target.value as StartMode)}>
                    <option value="scheduled">Időzített, tokennel</option>
                    <option value="day">Csak a nap, aznap bármikor indítható</option>
                    <option value="online">Azonnali online, tokennel</option>
                    <option value="local">Helyi, egy gépen</option>
                  </select>
                  <div className="max-h-40 space-y-1 overflow-auto">
                    {athletes.map((athlete) => (
                      <label key={athlete.id} className="flex items-center gap-2 text-sm font-bold">
                        <input
                          type="checkbox"
                          checked={riderIds.includes(athlete.id)}
                          onChange={() => setRiderIds((prev) => prev.includes(athlete.id) ? prev.filter((id) => id !== athlete.id) : [...prev, athlete.id])}
                        />
                        {athlete.name}
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <label className="flex items-start gap-2 text-sm font-bold">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={dayOnly}
                      onChange={(e) => setDayOnly(e.target.checked)}
                    />
                    <span>Csak a nap van megadva. Aznap bármikor elindíthatod a tokent.</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm font-bold">
                    <input type="checkbox" checked={shareOwn} onChange={(e) => setShareOwn(e.target.checked)} />
                    Szoba és token másoknak
                  </label>
                </>
              )}
              <div className="flex gap-2">
                <button type="button" className="nb-btn" onClick={() => void saveEvent()}>Mentés</button>
                <button type="button" className="nb-btn nb-btn-ghost" onClick={() => setCreating(false)}>Mégse</button>
              </div>
            </div>
          )}
      </section>

      {staff && watchRoomId && (
        <section className="nb-card space-y-3 p-4">
          <h2 className="nb-title text-2xl">Élő felügyelet</h2>
          {liveRiders.length === 0 && <p className="text-sm font-bold">Még senki nincs a szobában.</p>}
          {liveRiders.map((rider) => (
            <div key={rider.userId} className="rounded-xl border-[3px] border-black p-3 text-sm font-bold">
              <div>{rider.name} · {rider.connected ? 'kapcsolódva' : 'nincs kapcsolat'} · {Math.floor((rider.elapsedSec || 0) / 60)} perc</div>
              <div>
                Táv {Math.round(rider.routeDistanceM || 0)} m · {Math.round(rider.routeSpeedKmh || 0)} km/h
              </div>
              {rider.healthHidden ? (
                <div>Az élő watt és pulzus rejtve, amíg a sportoló nem járul hozzá.</div>
              ) : (
                <div>{rider.power ?? '—'} W · {rider.heartRate ?? '—'} bpm · {rider.cadence ?? '—'} rpm</div>
              )}
            </div>
          ))}
        </section>
      )}

      {staff && (
        <section className="nb-card space-y-4 p-4">
          <h2 className="nb-title text-2xl">Sportolók</h2>
          {pending.map((link) => (
            <div key={link.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-[3px] border-black p-3">
              <div className="font-bold">{link.name} · {link.email} · kérés</div>
              <div className="flex gap-2">
                <button type="button" className="nb-btn text-xs" onClick={() => void acceptCoachLink(link.id).then(() => reload())}>Elfogadás</button>
                <button type="button" className="nb-btn nb-btn-ghost text-xs" onClick={() => void rejectCoachLink(link.id).then(() => reload())}>Elutasítás</button>
              </div>
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-2">
            {athletes.map((athlete) => (
              <div key={athlete.id} className="rounded-xl border-[3px] border-black p-3 font-bold">
                {athlete.name}
                <div className="text-xs">{athlete.email || 'Nincs belépés'} · FTP {athlete.ftp ?? '—'}</div>
              </div>
            ))}
          </div>
          <div className="grid gap-2 md:grid-cols-4">
            <input className="nb-input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Név" />
            <input className="nb-input" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="E-mail" />
            <input className="nb-input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Kezdő jelszó" />
            <button
              type="button"
              className="nb-btn"
              onClick={() => {
                void createCoachAthlete({ name: newName, email: newEmail, password: newPassword })
                  .then(() => {
                    setNewName('');
                    setNewEmail('');
                    setNewPassword('');
                    setNotice('A sportoló belépéssel létrejött.');
                    return reload();
                  })
                  .catch((err: Error) => setError(err.message));
              }}
            >
              Sportoló létrehozása
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
