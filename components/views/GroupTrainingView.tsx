import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth, Play, Pause, Download, FlaskConical,
} from 'lucide-react';
import {
  deleteGroupKid, downloadWorkoutJson, downloadWorkoutTcx, downloadWorkoutsZipForDay,
  ensureSelfRider, fetchWorkoutsForKid, loadGroupKids, saveGroupWorkout, upsertGroupKid,
} from '../../services/groupTrainingService';
import {
  ConnectedBtDevice, ErgWriteStatus, GroupKid, GroupSessionSlot, GroupTrackPoint, GroupWorkoutSave, TrainerKind,
} from '../../types/groupTraining';
import { ZoneMeterBar } from '../groupTraining/ZoneMeterBar';
import { KidEditorPanel } from '../groupTraining/KidEditorPanel';
import { KidSelectCard } from '../groupTraining/KidSelectCard';
import { WorkoutProfile } from '../groupTraining/WorkoutProfile';
import { GroupGameView } from '../groupTraining/GroupGameView';
import { RouteWorkoutTab, type RouteRideMode } from '../groupTraining/RouteWorkoutTab';
import type { GpxRoute } from '../../utils/parsers/gpxRouteParser';
import { gradeAt } from '../../utils/parsers/gpxRouteParser';
import { advanceBySpeed, advanceDistanceM, estimateSpeedKmh, median } from '../../utils/routeRide';
import { buildZonesForKid, resolveFtp, resolveMaxHr } from '../../utils/groupZones';
import { applyWattBias, formatStartCountdown, hrOnlySpeedKmh, powerFromHeartRate, resolveEffectiveTargets, scheduledElapsedSec } from '../../utils/groupGameMetrics';
import {
  getPlanStepAt, nextPlanStepStart, WorkoutPlan,
} from '../../utils/parsers/tpWorkoutParser';
import { cadenceFromCrank, parseCscCrank, parseCyclingPowerMeasurement } from '../../utils/cyclingPower';
import { assignExclusiveDevice, devicesAvailableForSlot } from '../../utils/deviceAssignment';
import type { UserSession } from '../../types/user';
import { createCalendarEvent, roomLink, type CalendarEvent, type StartMode } from '../../services/calendarService';
import { fetchConsent, fetchRoom, saveConsent, trainingLiveUrl } from '../../services/trainingService';
import { listUploadedRoutes, loadBuiltinRouteById, loadBuiltinRoutes } from '../../services/groupRouteLibraryService';
import { courseIsFlat, readCourseDesign, saveCourseDesign, type CourseDesignId } from '../groupTraining/courseDesigns';
import { isTestRideEventId, readTestRideWorkoutFromLocation, testRideRouteId } from '../../utils/testRide';
import { dayPlanIsPast, dayPlanStartIso, isDayPlan, localDayInputValue } from '../../utils/dayPlan';
import { isAdmin, isAthlete } from '../../services/rolePermissions';
import { starterWorkoutById } from '../../utils/starterWorkouts';
import { CYCLOCROSS_LOOP_ID, cyclocrossWorkoutById, loadCyclocrossWorkouts } from '../../utils/cyclocrossWorkouts';
import { stepPowerPct } from '../../utils/groupGameMetrics';
import { ERG_SPEED_MS, velodromeEventRoute, workoutDistanceM, workoutWorldRoute, worldGradeFromPower, worldProfileRoute, worldRouteFromId } from '../../utils/worldRoute';
import {
  criteriumStandings,
  nextCritCheckpoint,
  recordCritCrossings,
  recordSprintLaps,
  recordTtSplits,
  sprintCueAt,
  velodromeEventById,
  velodromeEventFromRouteId,
  type CritCrossing,
  type SprintLap,
  type TtSplit,
} from '../../utils/velodromeEvents';
import {
  discoverTrainerServices,
  INDOOR_BIKE_DATA,
  parseIndoorBikeData,
  requestFitnessControl,
  setFitnessSimulation,
  setFitnessTargetPower,
  TRAINER_OPTIONAL_SERVICES,
  trainerDeviceKind,
} from '../../utils/ftmsControl';

export type GroupPhase = 'roster' | 'routes' | 'library' | 'setup' | 'live' | 'history';
type Phase = GroupPhase;

const TRAINER_LABELS: Record<TrainerKind, string> = {
  dumb: 'Buta görgő',
  semi: 'Félokos',
  smart: 'Okosgörgő',
};

const TRAINER_HINTS: Record<TrainerKind, string> = {
  dumb: 'Szóban irányítod – a felület a zónát és a célértéket mutatja.',
  semi: 'Ellenállást kézzel állítod – kövesd a célwattot / pulzust.',
  smart: 'ERG: a célwattot a görgőre küldjük (FTMS).',
};

const ERG_STATUS_LABEL: Record<ErgWriteStatus, string> = {
  'n/a': 'Nincs ERG',
  idle: 'ERG várakozik',
  sending: 'ERG küldés…',
  ok: 'ERG aktív',
  error: 'ERG hiba',
  virtual: 'Virtuális ERG',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function requestFtmsControl(device: ConnectedBtDevice): Promise<void> {
  await requestFitnessControl(device.services);
}

type ErgWriteResult = { ok: boolean; status: ErgWriteStatus; error?: string };

/** FTMS indoor bike simulation: a pálya aktuális meredeksége freeride-ben. */
async function setSimGradeOnDevice(device: ConnectedBtDevice | undefined, gradePct: number): Promise<ErgWriteResult> {
  if (!device) return { ok: false, status: 'error', error: 'Nincs watt eszköz.' };
  if (device.virtual) return { ok: true, status: 'virtual' };
  if (!device.services?.fitness) return { ok: false, status: 'error', error: 'Nincs Fitness Machine szolgáltatás.' };
  try {
    try { await requestFtmsControl(device); } catch { /* lehet, hogy már vezérelt */ }
    await setFitnessSimulation(device.services, gradePct);
    return { ok: true, status: 'ok' };
  } catch (e: any) {
    return { ok: false, status: 'error', error: e?.message ? String(e.message) : 'FTMS grade hiba' };
  }
}

async function setErgOnDevice(device: ConnectedBtDevice | undefined, watt: number): Promise<ErgWriteResult> {
  if (!device) return { ok: false, status: 'error', error: 'Nincs watt eszköz.' };
  if (device.virtual) return { ok: true, status: 'virtual' };
  if (!device.services?.fitness) return { ok: false, status: 'error', error: 'Nincs Fitness Machine szolgáltatás.' };

  const target = Math.max(0, Math.round(watt));
  let lastError = 'ERG írás sikertelen.';

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (attempt === 0) {
        try {
          await requestFtmsControl(device);
        } catch {
          // néhány görgő már vezérelt; a target power írás még sikerülhet
        }
      }
      await setFitnessTargetPower(device.services, target);
      return { ok: true, status: 'ok' };
    } catch (e: any) {
      lastError = e?.message ? String(e.message) : 'FTMS write hiba';
      console.warn('ERG set failed', attempt + 1, lastError);
      await sleep(180 * (attempt + 1));
    }
  }
  return { ok: false, status: 'error', error: lastError };
}

function avg(nums: number[]): number {
  if (!nums.length) return 0;
  return Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);
}

export const GroupTrainingView: React.FC<{
  onBack: () => void;
  session?: UserSession | null;
  solo?: boolean;
  focusAthleteId?: string | null;
  requestedPhase?: Phase;
  phaseNonce?: number;
  onPhaseChange?: (phase: Phase) => void;
  startEvent?: CalendarEvent | null;
  joinToken?: string | null;
  testRide?: CourseDesignId | null;
  onJoinReady?: (token: string) => Promise<{ roomId: string; routeId?: string | null; rideMode?: string | null; plan?: WorkoutPlan | null; eventId?: string | null; name?: string }>;
}> = ({ onBack, session = null, solo = false, focusAthleteId = null, requestedPhase, phaseNonce = 0, onPhaseChange, startEvent = null, joinToken = null, testRide = null, onJoinReady }) => {
  const [phase, setPhase] = useState<Phase>(requestedPhase || (solo ? 'routes' : 'roster'));
  const [personalRide, setPersonalRide] = useState(false);
  const [selfKid, setSelfKid] = useState<GroupKid | null>(null);
  const ridingAlone = solo || personalRide;
  const athleteSession = isAthlete(session?.user.role);
  const phaseReadyRef = useRef(false);
  const [kids, setKids] = useState<GroupKid[]>([]);
  const [editingKid, setEditingKid] = useState<GroupKid | null>(null);
  const [kidFormOpen, setKidFormOpen] = useState(false);
  const [selectedKidIds, setSelectedKidIds] = useState<string[]>([]);
  const [slots, setSlots] = useState<GroupSessionSlot[]>([]);
  const [devices, setDevices] = useState<ConnectedBtDevice[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [wattBias, setWattBias] = useState(0);
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [sessionStartedAt, setSessionStartedAt] = useState<string | null>(null);
  const [historyKidId, setHistoryKidId] = useState<string | null>(null);
  const [historyList, setHistoryList] = useState<GroupWorkoutSave[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyDayFilter, setHistoryDayFilter] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [workoutPlan, setWorkoutPlan] = useState<WorkoutPlan | null>(null);
  const [simMode, setSimMode] = useState(false);
  const [simSpeed, setSimSpeed] = useState(10);
  const [currentStepLabel, setCurrentStepLabel] = useState<string>('');
  const [gameOpen, setGameOpen] = useState(false);
  const [activeRoute, setActiveRoute] = useState<GpxRoute | null>(null);
  const [rideMode, setRideMode] = useState<RouteRideMode | null>(null);
  const [courseDesign, setCourseDesign] = useState<CourseDesignId>(() => readCourseDesign());
  const [referenceFtp, setReferenceFtp] = useState(200);
  const [query, setQuery] = useState('');
  const [startMode, setStartMode] = useState<StartMode>('local');
  const [scheduledAt, setScheduledAt] = useState('');
  const [scheduledDay, setScheduledDay] = useState(() => localDayInputValue());
  const [sharePath, setSharePath] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [eventId, setEventId] = useState<string | null>(null);
  const [remoteSlots, setRemoteSlots] = useState<GroupSessionSlot[]>([]);
  const remoteSlotsRef = useRef<GroupSessionSlot[]>([]);
  const [consentAllowed, setConsentAllowed] = useState(false);
  const [consentCoachId, setConsentCoachId] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const roomIdRef = useRef<string | null>(null);
  const reconnectTimersRef = useRef<Record<string, number>>({});
  const wattBiasRef = useRef(0);
  const pausedForDisconnectRef = useRef(false);
  const afterReconnectRef = useRef<() => void>(() => {});
  const liveWantedRef = useRef(false);
  const preparedRef = useRef<string | null>(null);
  const onPhaseChangeRef = useRef(onPhaseChange);
  onPhaseChangeRef.current = onPhaseChange;

  const runningRef = useRef(false);
  const slotsRef = useRef(slots);
  const devicesRef = useRef(devices);
  const elapsedRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const planRef = useRef<WorkoutPlan | null>(null);
  const simModeRef = useRef(false);
  const simSpeedRef = useRef(10);
  const routeRef = useRef<GpxRoute | null>(null);
  const rideModeRef = useRef<RouteRideMode | null>(null);
  const courseDesignRef = useRef<CourseDesignId>(courseDesign);
  const ergInFlightRef = useRef(false);
  const lastErgSentRef = useRef<Record<string, { watt: number; at: number }>>({});
  const veloHoldRef = useRef(false);
  const startHoldRef = useRef(false);
  const scheduledStartAtRef = useRef<string | null>(null);
  const scheduledClockRef = useRef(false);
  const veloElapsedMsRef = useRef(0);
  const veloCountdownRef = useRef<number | null>(null);
  const startCountdownRef = useRef<number | null>(null);
  const veloSplitsRef = useRef<Record<string, TtSplit[]>>({});
  const veloSprintsRef = useRef<Record<string, SprintLap[]>>({});
  const veloCritRef = useRef<CritCrossing[]>([]);
  const [veloCountdown, setVeloCountdown] = useState<number | null>(null);
  const [startCountdown, setStartCountdown] = useState<string | null>(null);
  const [scheduledStartAt, setScheduledStartAt] = useState<string | null>(null);
  const [veloElapsedMs, setVeloElapsedMs] = useState(0);
  const [veloSplits, setVeloSplits] = useState<Record<string, TtSplit[]>>({});
  const [veloSprints, setVeloSprints] = useState<Record<string, SprintLap[]>>({});
  const [veloCrit, setVeloCrit] = useState<CritCrossing[]>([]);

  useEffect(() => { slotsRef.current = slots; }, [slots]);
  useEffect(() => { remoteSlotsRef.current = remoteSlots; }, [remoteSlots]);

  useEffect(() => {
    if (phase !== 'live') return undefined;
    let raf = 0;
    let last = performance.now();
    let shown = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (runningRef.current && !veloHoldRef.current && !startHoldRef.current) {
        const mul = simModeRef.current ? simSpeedRef.current : 1;
        veloElapsedMsRef.current += dt * 1000 * mul;
        const tickMs = elapsedRef.current * 1000;
        if (veloElapsedMsRef.current < tickMs) veloElapsedMsRef.current = tickMs;
        if (now - shown > 80) {
          shown = now;
          setVeloElapsedMs(veloElapsedMsRef.current);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);
  useEffect(() => { devicesRef.current = devices; }, [devices]);
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { planRef.current = workoutPlan; }, [workoutPlan]);
  useEffect(() => { simModeRef.current = simMode; }, [simMode]);
  useEffect(() => { simSpeedRef.current = simSpeed; }, [simSpeed]);
  useEffect(() => { routeRef.current = activeRoute; }, [activeRoute]);
  useEffect(() => { rideModeRef.current = rideMode; }, [rideMode]);
  useEffect(() => { courseDesignRef.current = courseDesign; }, [courseDesign]);
  useEffect(() => { scheduledStartAtRef.current = scheduledStartAt; }, [scheduledStartAt]);

  const refreshKids = useCallback(async () => {
    if (solo) {
      const list = await loadGroupKids().catch(() => []);
      const own = list[0];
      if (!own) {
        setKids([]);
        return;
      }
      setKids([own]);
      setSelectedKidIds([own.id]);
      setReferenceFtp(own.ftp || 200);
      setPhase((prev) => (prev === 'roster' ? 'routes' : prev));
      return;
    }
    const list = await loadGroupKids().catch(() => []);
    setKids(list);
    if (focusAthleteId) {
      const match = list.find((kid) => kid.id === focusAthleteId);
      if (match) {
        setSelectedKidIds([match.id]);
        setReferenceFtp(match.ftp || 200);
        setPhase('routes');
      }
    }
  }, [solo, focusAthleteId, session?.user.id]);

  useEffect(() => { void refreshKids(); }, [refreshKids]);

  useEffect(() => {
    if (solo || !session) return;
    let cancelled = false;
    void ensureSelfRider(session.user).then((kid) => {
      if (!cancelled) setSelfKid(kid);
    }).catch(() => {
      if (!cancelled) setSelfKid(null);
    });
    return () => { cancelled = true; };
  }, [solo, session?.user.id, session?.user.name]);

  useEffect(() => {
    if (!session) return;
    void fetchConsent()
      .then((row) => {
        setConsentAllowed(Boolean(row.liveAllowed));
        setConsentCoachId(row.coachId);
      })
      .catch(() => {
        setConsentAllowed(false);
        setConsentCoachId(null);
      });
  }, [session?.user.id]);

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

  const loadRouteById = async (routeId?: string | null, plan?: WorkoutPlan | null, rideMode?: string | null) => {
    const design = readCourseDesign();
    if (rideMode === 'workout' && plan) return workoutWorldRoute(design, plan);
    const worldRoute = worldRouteFromId(routeId);
    if (worldRoute) return worldRoute;
    const builtin = routeId ? await loadBuiltinRouteById(routeId) : null;
    if (builtin) return builtin;
    if (!routeId) {
      const builtins = await loadBuiltinRoutes();
      return builtins[0];
    }
    const uploaded = await listUploadedRoutes();
    return uploaded.find((route) => route.id === routeId) || worldProfileRoute(design);
  };

  const gradeForRide = (distanceM: number, elapsed: number) => {
    const design = courseDesignRef.current;
    if (courseIsFlat(design)) return 0;
    if (rideModeRef.current === 'workout') {
      const plan = planRef.current;
      const at = plan ? getPlanStepAt(plan, elapsed) : null;
      return worldGradeFromPower(design, stepPowerPct(at?.step) ?? 0.55);
    }
    const route = routeRef.current;
    return route ? gradeAt(route, distanceM) : 0;
  };

  useEffect(() => {
    const key = joinToken || startEvent?.id || null;
    if (!key || !kids.length || preparedRef.current === key) return;
    preparedRef.current = key;
    void (async () => {
      try {
        if (joinToken && onJoinReady) {
          const info = await onJoinReady(joinToken);
          const room = await fetchRoom(info.roomId);
          const mode = (room.rideMode || info.rideMode) === 'workout' ? 'workout' : 'freeride';
          const planForRoute = (room.plan || info.plan || null) as WorkoutPlan | null;
          const route = await loadRouteById(room.routeId || info.routeId, planForRoute, mode);
          setRoomId(room.id);
          setEventId(room.eventId || info.eventId || null);
          setStartMode(room.startMode === 'scheduled' ? 'scheduled' : room.startMode === 'day' ? 'day' : 'online');
          setScheduledStartAt(room.scheduledAt || null);
          scheduledStartAtRef.current = room.scheduledAt || null;
          scheduledClockRef.current = room.startMode === 'scheduled';
          const own = kids.find((kid) => kid.userId === session?.user.id) || kids[0];
          if (own) setSelectedKidIds([own.id]);
          const plan = (room.plan || info.plan || null) as WorkoutPlan | null;
          setActiveRoute(route);
          setRideMode(mode);
          setWorkoutPlan(mode === 'workout' ? plan : null);
          if (own) {
            const ftp = resolveFtp(own);
            const maxHr = resolveMaxHr(own);
            setSlots([{
              kidId: own.id,
              kidName: own.name,
              kitIndex: Math.max(0, kids.findIndex((row) => row.id === own.id)),
              avatarLook: own.avatarLook ?? null,
              ftp,
              maxHr,
              weightKg: own.weightKg || 45,
              trainerKind: 'dumb',
              routeDistanceM: 0,
              routeSpeedKmh: 0,
              ergStatus: 'n/a',
              ergError: null,
              lastErgWatt: null,
              targetWatt: Math.round(ftp * 0.65),
              targetHr: null,
              live: {},
              track: [],
              zones: buildZonesForKid(own),
            }]);
          }
          setPhase('setup');
          return;
        }
        if (startEvent) {
          const route = await loadRouteById(startEvent.routeId, startEvent.plan, startEvent.rideMode);
          const ids = startEvent.participants.map((p) => p.riderId).filter((id) => kids.some((kid) => kid.id === id));
          if (ids.length) setSelectedKidIds(solo ? [kids[0].id] : ids);
          setRoomId(startEvent.roomId);
          setEventId(startEvent.id);
          setStartMode(startEvent.startMode);
          setScheduledStartAt(startEvent.scheduledAt || null);
          scheduledStartAtRef.current = startEvent.scheduledAt || null;
          scheduledClockRef.current = startEvent.startMode === 'scheduled';
          const present = kids.filter((kid) => (solo ? kid.id === kids[0].id : ids.includes(kid.id) || ids.length === 0));
          const routeMode = startEvent.rideMode === 'workout' ? 'workout' : 'freeride';
          setActiveRoute(route);
          setRideMode(routeMode);
          setWorkoutPlan(routeMode === 'workout' ? startEvent.plan : null);
          setSlots(present.map((k) => {
            const ftp = resolveFtp(k);
            const maxHr = resolveMaxHr(k);
            return {
              kidId: k.id,
              kidName: k.name,
              kitIndex: Math.max(0, kids.findIndex((row) => row.id === k.id)),
              avatarLook: k.avatarLook ?? null,
              ftp,
              maxHr,
              weightKg: k.weightKg || 45,
              trainerKind: 'dumb' as TrainerKind,
              routeDistanceM: 0,
              routeSpeedKmh: 0,
              ergStatus: 'n/a' as ErgWriteStatus,
              ergError: null,
              lastErgWatt: null,
              targetWatt: Math.round(ftp * 0.65),
              targetHr: null,
              live: {},
              track: [],
              zones: buildZonesForKid(k),
            };
          }));
          setPhase('setup');
        }
      } catch (err) {
        setDeviceError(err instanceof Error ? err.message : 'A csatlakozás nem sikerült.');
      }
    })();
    // startSetup is recreated each render; the prepared key prevents repeats.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kids, joinToken, startEvent, onJoinReady, solo]);

  useEffect(() => {
    if (!phaseReadyRef.current) {
      phaseReadyRef.current = true;
      return;
    }
    onPhaseChangeRef.current?.(phase);
  }, [phase]);

  useEffect(() => {
    if (!requestedPhase) return;
    if ((requestedPhase === 'setup' || requestedPhase === 'live') && slots.length === 0) return;
    if (solo && requestedPhase === 'roster') {
      setPhase('routes');
      return;
    }
    setPhase(requestedPhase);
    // phaseNonce lets the header reopen the same screen after an in-page step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseNonce, requestedPhase, solo]);

  const toggleKidPresent = (id: string) => {
    setSelectedKidIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const startSetup = (route: GpxRoute | null = null, mode: RouteRideMode | null = null, plan: WorkoutPlan | null = null, presentKids: GroupKid[] | null = null) => {
    const present = presentKids || kids.filter((k) => selectedKidIds.includes(k.id));
    if (!present.length) {
      alert('Válassz ki legalább egy résztvevőt.');
      return;
    }
    setActiveRoute(route);
    setRideMode(mode);
    if (mode === 'freeride') setWorkoutPlan(null);
    else if (plan) setWorkoutPlan(plan);
    setSlots(present.map((k) => {
      const ftp = resolveFtp(k);
      const maxHr = resolveMaxHr(k);
      return {
        kidId: k.id,
        kidName: k.name,
        kitIndex: Math.max(0, kids.findIndex((row) => row.id === k.id)),
        avatarLook: k.avatarLook ?? null,
        ftp,
        maxHr,
        weightKg: k.weightKg || 45,
        trainerKind: 'dumb' as TrainerKind,
        routeDistanceM: 0,
        routeSpeedKmh: 0,
        ergStatus: 'n/a' as ErgWriteStatus,
        ergError: null,
        lastErgWatt: null,
        targetWatt: Math.round(ftp * 0.65),
        targetHr: null,
        live: {},
        track: [],
        zones: buildZonesForKid(k),
      };
    }));
    setPhase('setup');
  };

  const updateDeviceData = useCallback((deviceId: string, data: Partial<{ power: number; heartRate: number; cadence: number }>) => {
    setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, data: { ...d.data, ...data } } : d)));
  }, []);

  const setupNotifications = useCallback(async (bt: ConnectedBtDevice) => {
    if (bt.virtual) return;
    try {
      if (bt.services?.power) {
        const char = await bt.services.power.getCharacteristic(0x2A63);
        await char.startNotifications();
        let lastCrank: { crankRevs: number; crankEventTime: number } | null = null;
        char.addEventListener('characteristicvaluechanged', (ev: any) => {
          const parsed = parseCyclingPowerMeasurement(ev.target.value as DataView);
          if (parsed.power != null) updateDeviceData(bt.id, { power: parsed.power });
          if (parsed.crankRevs != null && parsed.crankEventTime != null) {
            const next = { crankRevs: parsed.crankRevs, crankEventTime: parsed.crankEventTime };
            const cadence = cadenceFromCrank(lastCrank, next);
            lastCrank = next;
            if (cadence != null) updateDeviceData(bt.id, { cadence });
          }
        });
      } else if (bt.services?.fitness) {
        const char = await bt.services.fitness.getCharacteristic(INDOOR_BIKE_DATA);
        await char.startNotifications();
        char.addEventListener('characteristicvaluechanged', (ev: any) => {
          const parsed = parseIndoorBikeData(ev.target.value as DataView);
          if (parsed.power != null) updateDeviceData(bt.id, { power: parsed.power });
          if (parsed.cadence != null) updateDeviceData(bt.id, { cadence: parsed.cadence });
        });
      }
      if (bt.services?.heartRate) {
        const char = await bt.services.heartRate.getCharacteristic(0x2A37);
        await char.startNotifications();
        char.addEventListener('characteristicvaluechanged', (ev: any) => {
          const v = ev.target.value as DataView;
          const flags = v.getUint8(0);
          const hr = flags & 0x01 ? v.getUint16(1, true) : v.getUint8(1);
          updateDeviceData(bt.id, { heartRate: hr });
        });
      }
      if (bt.services?.cadence) {
        const char = await bt.services.cadence.getCharacteristic(0x2A5B);
        await char.startNotifications();
        let lastCrank: { crankRevs: number; crankEventTime: number } | null = null;
        char.addEventListener('characteristicvaluechanged', (ev: any) => {
          const sample = parseCscCrank(ev.target.value as DataView);
          if (!sample) return;
          const cadence = cadenceFromCrank(lastCrank, sample);
          lastCrank = sample;
          if (cadence != null) updateDeviceData(bt.id, { cadence });
        });
      }
    } catch (e) {
      console.error('Notification setup failed', e);
    }
  }, [updateDeviceData]);

  const scanDevice = async () => {
    if (!(navigator as any).bluetooth) {
      setDeviceError('Web Bluetooth nem elérhető. Chrome vagy Electron kell.');
      return;
    }
    try {
      setIsScanning(true);
      setDeviceError(null);
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: TRAINER_OPTIONAL_SERVICES,
      });
      if (!device) {
        setIsScanning(false);
        return;
      }
      const server = await device.gatt.connect();
      const services = await discoverTrainerServices(server);
      const id = device.id || device.name || `dev_${Date.now()}`;
      device.addEventListener('gattserverdisconnected', () => {
        setDevices((prev) => prev.map((row) => (
          row.id === id ? { ...row, connected: false, server: undefined, data: {} } : row
        )));
        if (runningRef.current) {
          runningRef.current = false;
          setRunning(false);
          pausedForDisconnectRef.current = true;
        }
        setDeviceError(`${device.name || 'Eszköz'} lecsatlakozott. A menet megállt, amíg újra nem kapcsolódik.`);
        void scheduleReconnect(id);
      });
      const kind = trainerDeviceKind(services);
      const bt: ConnectedBtDevice = { id, name: device.name || 'Ismeretlen', kind, device, server, services, data: {}, connected: true };
      setDevices((prev) => (prev.some((d) => d.id === id) ? prev.map((d) => (d.id === id ? bt : d)) : [...prev, bt]));
      await setupNotifications(bt);
    } catch (err: any) {
      if (err?.name === 'AbortError' || /cancelled/i.test(err?.message || '')) {
        setDeviceError(null);
      } else {
        setDeviceError(err?.message || 'Eszköz csatlakozási hiba');
      }
    } finally {
      setIsScanning(false);
    }
  };

  const addVirtualDevices = () => {
    if (athleteSession) return;
    setSimMode(true);
    setDevices((prev) => {
      const next = [...prev];
      for (const s of slots) {
        const pid = `virt_power_${s.kidId}`;
        const hid = `virt_hr_${s.kidId}`;
        if (!next.some((d) => d.id === pid)) {
          next.push({ id: pid, name: `Virtuális görgő – ${s.kidName}`, kind: 'power', virtual: true, data: { power: 0, cadence: 80 } });
        }
        if (!next.some((d) => d.id === hid)) {
          next.push({ id: hid, name: `Virtuális HR – ${s.kidName}`, kind: 'hr', virtual: true, data: { heartRate: 0 } });
        }
      }
      return next;
    });
    setSlots((prev) => prev.map((s) => ({
      ...s,
      virtual: true,
      trainerKind: 'smart',
      ergStatus: 'virtual' as ErgWriteStatus,
      ergError: null,
      powerDeviceId: `virt_power_${s.kidId}`,
      hrDeviceId: `virt_hr_${s.kidId}`,
    })));
    setDeviceError(null);
  };

  const assignDevice = (kidId: string, field: 'powerDeviceId' | 'hrDeviceId' | 'cadenceDeviceId', deviceId: string) => {
    setSlots((prev) => assignExclusiveDevice(prev, kidId, 'kidId', field, deviceId));
  };

  const reconnectDevice = async (deviceId: string) => {
    const current = devicesRef.current.find((d) => d.id === deviceId);
    if (!current?.device?.gatt) return;
    try {
      const server = await current.device.gatt.connect();
      const services = await discoverTrainerServices(server);
      const next = { ...current, server, services, kind: trainerDeviceKind(services), connected: true, data: {} };
      setDevices((prev) => prev.map((d) => (d.id === deviceId ? next : d)));
      await setupNotifications(next);
      setDeviceError(null);
      afterReconnectRef.current();
    } catch (err: any) {
      setDeviceError(err?.message || 'Az újracsatlakozás nem sikerült.');
      throw err;
    }
  };

  const scheduleReconnect = async (deviceId: string, attempt = 0) => {
    if (reconnectTimersRef.current[deviceId]) {
      window.clearTimeout(reconnectTimersRef.current[deviceId]);
    }
    if (attempt >= 8) {
      setDeviceError('Az eszköz nem csatlakozott vissza. Nyomj újracsatlakozást.');
      return;
    }
    reconnectTimersRef.current[deviceId] = window.setTimeout(() => {
      void reconnectDevice(deviceId).catch(() => {
        void scheduleReconnect(deviceId, attempt + 1);
      });
    }, Math.min(8000, 600 * (attempt + 1)));
  };

  const setTrainerKind = (kidId: string, kind: TrainerKind) => {
    setSlots((prev) => prev.map((s) => (
      s.kidId === kidId
        ? {
            ...s,
            trainerKind: kind,
            ergStatus: kind === 'smart' ? (s.virtual ? 'virtual' : 'idle') : 'n/a',
            ergError: null,
          }
        : s
    )));
  };

  // Sync live device data into slots
  useEffect(() => {
    setSlots((prev) => prev.map((s) => {
      const powerDev = s.powerDeviceId ? devices.find((d) => d.id === s.powerDeviceId) : undefined;
      const hrDev = s.hrDeviceId ? devices.find((d) => d.id === s.hrDeviceId) : undefined;
      const cadDev = s.cadenceDeviceId ? devices.find((d) => d.id === s.cadenceDeviceId) : undefined;
      return {
        ...s,
        live: {
          power: powerDev?.data?.power,
          heartRate: hrDev?.data?.heartRate ?? powerDev?.data?.heartRate,
          cadence: powerDev?.data?.cadence ?? cadDev?.data?.cadence,
        },
      };
    }));
  }, [devices]);

  const stopTick = () => {
    if (tickRef.current != null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (veloCountdownRef.current != null) {
      window.clearInterval(veloCountdownRef.current);
      veloCountdownRef.current = null;
    }
    if (startCountdownRef.current != null) {
      window.clearInterval(startCountdownRef.current);
      startCountdownRef.current = null;
    }
  };

  const applyTargetsForElapsed = async (elapsed: number) => {
    const plan = planRef.current;
    const freeride = rideModeRef.current === 'freeride';
    const at = !freeride && plan ? getPlanStepAt(plan, elapsed) : null;
    if (freeride) {
      const route = routeRef.current;
      setCurrentStepLabel(route ? `Freeride · ${route.name}` : 'Freeride');
    } else if (at) {
      setCurrentStepLabel(`${at.index + 1}/${plan!.steps.length}: ${at.step.name} (${at.stepRemaining}s)`);
    } else if (plan) {
      setCurrentStepLabel('Edzés vége');
    }

    setSlots((prev) => prev.map((s) => {
      if (freeride) return { ...s, targetWatt: null, targetHr: null };
      if (!at) return s;
      const { targetWatt, targetHr } = resolveEffectiveTargets(at.step, s);
      return { ...s, targetWatt: applyWattBias(targetWatt, wattBiasRef.current), targetHr };
    }));

    if (ergInFlightRef.current) return;
    ergInFlightRef.current = true;
    try {
      const writes = slotsRef.current.map(async (s) => {
        if (s.trainerKind !== 'smart' || !s.powerDeviceId) {
          return { kidId: s.kidId, status: 'n/a' as ErgWriteStatus, error: null as string | null, watt: null as number | null };
        }
        if (freeride) {
          const route = routeRef.current;
          const grade = gradeForRide(s.routeDistanceM || 0, elapsed);
          const dev = devicesRef.current.find((d) => d.id === s.powerDeviceId);
          if (dev?.virtual || s.virtual) {
            return { kidId: s.kidId, status: 'virtual' as ErgWriteStatus, error: null, watt: null };
          }
          const result = await setSimGradeOnDevice(dev, grade);
          return {
            kidId: s.kidId,
            status: result.ok ? ('ok' as ErgWriteStatus) : ('error' as ErgWriteStatus),
            error: result.ok ? null : (result.error || 'Lejtés küldése sikertelen'),
            watt: null,
          };
        }
        const atLocal = plan ? getPlanStepAt(plan, elapsed) : null;
        const watt = atLocal
          ? applyWattBias(resolveEffectiveTargets(atLocal.step, s).targetWatt, wattBiasRef.current)
          : s.targetWatt;
        if (watt == null) {
          return { kidId: s.kidId, status: (s.virtual ? 'virtual' : 'idle') as ErgWriteStatus, error: null, watt: null };
        }
        const dev = devicesRef.current.find((d) => d.id === s.powerDeviceId);
        if (dev?.virtual || s.virtual) {
          return { kidId: s.kidId, status: 'virtual' as ErgWriteStatus, error: null, watt };
        }
        const prev = lastErgSentRef.current[s.kidId];
        const now = Date.now();
        if (prev && prev.watt === watt && now - prev.at < 12000) {
          return { kidId: s.kidId, status: 'ok' as ErgWriteStatus, error: null, watt };
        }
        const result = await Promise.race([
          setErgOnDevice(dev, watt),
          sleep(2500).then(() => ({ ok: false, status: 'error' as ErgWriteStatus, error: 'FTMS időtúllépés' })),
        ]);
        if (result.ok) lastErgSentRef.current[s.kidId] = { watt, at: now };
        return {
          kidId: s.kidId,
          status: result.status,
          error: result.ok ? null : (result.error || 'ERG hiba'),
          watt: result.ok ? watt : (s.lastErgWatt ?? null),
        };
      });
      const outcomes = await Promise.allSettled(writes);
      setSlots((prev) => prev.map((s) => {
        const hit = outcomes.find((o) => o.status === 'fulfilled' && o.value.kidId === s.kidId);
        if (!hit || hit.status !== 'fulfilled') {
          if (s.trainerKind === 'smart' && !s.virtual) {
            return { ...s, ergStatus: 'error', ergError: 'ERG küldés megszakadt' };
          }
          return s;
        }
        return {
          ...s,
          ergStatus: hit.value.status,
          ergError: hit.value.error,
          lastErgWatt: hit.value.watt,
        };
      }));
    } finally {
      ergInFlightRef.current = false;
    }
  };

  const connectRoom = (id: string) => {
    roomIdRef.current = id;
    liveWantedRef.current = true;
    socketRef.current?.close();
    const socket = new WebSocket(trainingLiveUrl(id));
    socketRef.current = socket;
    socket.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type !== 'room') return;
        const localIds = new Set(slotsRef.current.map((slot) => slot.kidId));
        const riders = Array.isArray(msg.riders) ? msg.riders : [];
        setRemoteSlots(riders
          .filter((rider: { userId: string }) => rider.userId !== session?.user.id)
          .map((rider: {
            userId: string;
            name: string;
            ftp?: number | null;
            power?: number | null;
            heartRate?: number | null;
            cadence?: number | null;
            targetWatt?: number | null;
            healthHidden?: boolean;
            routeDistanceM?: number | null;
            routeSpeedKmh?: number | null;
          }, index: number) => ({
            kidId: rider.userId,
            kidName: rider.name,
            kitIndex: index,
            ftp: rider.ftp || 150,
            maxHr: 180,
            trainerKind: 'smart' as TrainerKind,
            targetWatt: rider.healthHidden ? null : rider.targetWatt ?? null,
            targetHr: null,
            healthHidden: Boolean(rider.healthHidden),
            routeDistanceM: rider.routeDistanceM ?? 0,
            routeSpeedKmh: rider.routeSpeedKmh ?? 0,
            live: rider.healthHidden ? {} : {
              power: rider.power ?? undefined,
              heartRate: rider.heartRate ?? undefined,
              cadence: rider.cadence ?? undefined,
            },
            track: [],
            zones: buildZonesForKid({
              id: rider.userId,
              name: rider.name,
              ftp: rider.ftp || 150,
              maxHr: 180,
              createdAt: '',
              updatedAt: '',
            }),
          }))
          .filter((slot: GroupSessionSlot) => !localIds.has(slot.kidId)));
      } catch { /* */ }
    };
    socket.onclose = () => {
      if (!liveWantedRef.current || roomIdRef.current !== id) return;
      window.setTimeout(() => {
        if (liveWantedRef.current && roomIdRef.current === id) connectRoom(id);
      }, 1200);
    };
  };

  const recordSession = async (mode: StartMode) => {
    if (eventId && ((mode !== 'scheduled' && mode !== 'day') || roomId)) return { path: sharePath };
    try {
      const created = await createCalendarEvent({
        title: activeRoute ? `${activeRoute.name} · ${rideMode === 'workout' ? 'ERG' : 'Freeride'}` : 'Edzés',
        scheduledAt: mode === 'day' && scheduledDay
          ? dayPlanStartIso(scheduledDay)
          : mode === 'scheduled' && scheduledAt
            ? new Date(scheduledAt).toISOString()
            : new Date().toISOString(),
        startMode: mode,
        rideMode: rideMode === 'workout' ? 'workout' : 'freeride',
        routeId: activeRoute?.id || null,
        routeName: activeRoute?.name || null,
        plan: rideMode === 'workout' ? workoutPlan : null,
        riderIds: slots.map((slot) => slot.kidId),
        createRoom: mode !== 'local',
      });
      setEventId(created.event.id);
      setRoomId(created.roomId);
      setSharePath(created.path);
      return created;
    } catch (err) {
      if (mode !== 'local') throw err;
      const localId = `local_${Date.now().toString(36)}`;
      setEventId(localId);
      setRoomId(null);
      setSharePath(null);
      return { path: null, roomId: null, event: { id: localId } };
    }
  };

  const beginLive = async () => {
    const scheduledAtIso = scheduledStartAtRef.current;
    const scheduledMs = scheduledAtIso ? new Date(scheduledAtIso).getTime() : NaN;
    if (isDayPlan(startMode) && scheduledAtIso && dayPlanIsPast(scheduledAtIso)) {
      throw new Error('Ez a napi token már lejárt.');
    }
    const waitingForStart = Number.isFinite(scheduledMs) && scheduledMs - Date.now() > 400;
    const lateElapsed = !waitingForStart && scheduledClockRef.current
      ? scheduledElapsedSec(scheduledAtIso)
      : 0;
    const planCap = planRef.current?.totalDurationSec;
    const startElapsed = planCap != null ? Math.min(lateElapsed, Math.max(0, planCap - 1)) : lateElapsed;

    setPhase('live');
    setGameOpen(true);
    setRunning(true);
    setElapsedSec(startElapsed);
    elapsedRef.current = startElapsed;
    wattBiasRef.current = 0;
    setWattBias(0);
    pausedForDisconnectRef.current = false;
    veloElapsedMsRef.current = startElapsed * 1000;
    setVeloElapsedMs(startElapsed * 1000);
    veloSplitsRef.current = {};
    setVeloSplits({});
    veloSprintsRef.current = {};
    setVeloSprints({});
    veloCritRef.current = [];
    setVeloCrit([]);
    const liveEvent = velodromeEventFromRouteId(routeRef.current?.id);
    startHoldRef.current = waitingForStart;
    veloHoldRef.current = !waitingForStart && Boolean(liveEvent?.standingStart);
    setStartCountdown(waitingForStart && scheduledAtIso ? formatStartCountdown(scheduledMs - Date.now()) : null);
    setVeloCountdown(!waitingForStart && liveEvent?.standingStart ? 3 : null);
    setSessionStartedAt(new Date(waitingForStart && Number.isFinite(scheduledMs) ? scheduledMs : Date.now() - startElapsed * 1000).toISOString());
    const startDistanceM = rideModeRef.current === 'workout' && routeRef.current
      ? workoutDistanceM(startElapsed, routeRef.current.distanceM)
      : 0;
    const startSpeed = rideModeRef.current === 'workout' && startElapsed > 0 ? ERG_SPEED_MS * 3.6 : 0;
    setSlots((prev) => prev.map((s) => ({ ...s, track: [], routeDistanceM: startDistanceM, routeSpeedKmh: startSpeed })));
    slotsRef.current = slotsRef.current.map((s) => ({ ...s, track: [], routeDistanceM: startDistanceM, routeSpeedKmh: startSpeed }));
    if (!waitingForStart) await applyTargetsForElapsed(startElapsed);
    else setCurrentStepLabel('Várakozás az indulásra');

    const releaseStandingStart = () => {
      if (!liveEvent?.standingStart) {
        veloHoldRef.current = false;
        setVeloCountdown(null);
        return;
      }
      veloHoldRef.current = true;
      setVeloCountdown(3);
      let left = 3;
      veloCountdownRef.current = window.setInterval(() => {
        left -= 1;
        if (left <= 0) {
          if (veloCountdownRef.current != null) window.clearInterval(veloCountdownRef.current);
          veloCountdownRef.current = null;
          veloHoldRef.current = false;
          setVeloCountdown(null);
        } else {
          setVeloCountdown(left);
        }
      }, 1000);
    };

    stopTick();
    if (waitingForStart && scheduledAtIso) {
      const tickCountdown = () => {
        const leftMs = new Date(scheduledAtIso).getTime() - Date.now();
        if (leftMs <= 0) {
          if (startCountdownRef.current != null) window.clearInterval(startCountdownRef.current);
          startCountdownRef.current = null;
          startHoldRef.current = false;
          setStartCountdown(null);
          elapsedRef.current = 0;
          setElapsedSec(0);
          void applyTargetsForElapsed(0);
          releaseStandingStart();
          return;
        }
        setStartCountdown(formatStartCountdown(leftMs));
      };
      tickCountdown();
      startCountdownRef.current = window.setInterval(tickCountdown, 250);
    } else {
      releaseStandingStart();
    }
    const intervalMs = simModeRef.current ? Math.max(50, Math.round(1000 / simSpeedRef.current)) : 1000;

    tickRef.current = window.setInterval(() => {
      if (!runningRef.current) return;
      if (veloHoldRef.current || startHoldRef.current) return;
      const advance = simModeRef.current ? Math.max(1, Math.round(simSpeedRef.current * (intervalMs / 1000))) : 1;
      const prevElapsed = elapsedRef.current;
      elapsedRef.current += advance;
      setElapsedSec(elapsedRef.current);
      void applyTargetsForElapsed(elapsedRef.current);

      const route = routeRef.current;
      const event = velodromeEventFromRouteId(route?.id);
      if (route) {
        const prevSlots = slotsRef.current;
        const gradeOf = (slot: GroupSessionSlot) => gradeForRide(slot.routeDistanceM || 0, elapsedRef.current);
        const poweredSpeeds = prevSlots
          .filter((slot) => slot.live.power != null)
          .map((slot) => estimateSpeedKmh(slot.live.power || 0, slot.weightKg || 45, gradeOf(slot)));
        const remoteSpeeds = remoteSlotsRef.current.map((slot) => slot.routeSpeedKmh || 0);
        const hrZoneSpeeds = prevSlots
          .filter((slot) => slot.live.power == null && slot.live.heartRate != null)
          .map((slot) => estimateSpeedKmh(
            powerFromHeartRate(slot.live.heartRate || 0, slot.zones),
            slot.weightKg || 45,
            gradeOf(slot)
          ));
        const packMembers = [...poweredSpeeds, ...remoteSpeeds].filter((speed) => Number.isFinite(speed));
        const packSpeed = packMembers.length
          ? median(packMembers)
          : (hrZoneSpeeds.length > 1 ? median(hrZoneSpeeds) : null);
        const movedSlots = prevSlots.map((s) => {
          const grade = gradeOf(s);
          if (s.live.power == null && (s.live.heartRate != null || s.hrDeviceId)) {
            const speedKmh = hrOnlySpeedKmh({
              heartRate: s.live.heartRate,
              zones: s.zones,
              weightKg: s.weightKg || 45,
              gradePct: grade,
              packSpeedKmh: packSpeed,
            });
            const moved = advanceBySpeed(s.routeDistanceM || 0, route, speedKmh, advance, grade);
            return { ...s, routeDistanceM: moved.distanceM, routeSpeedKmh: moved.speedKmh };
          }
          const power = s.live.power ?? 0;
          const moved = advanceDistanceM(
            s.routeDistanceM || 0,
            route,
            power,
            s.weightKg || 45,
            advance,
            grade
          );
          return { ...s, routeDistanceM: moved.distanceM, routeSpeedKmh: moved.speedKmh };
        });
        const workoutM = rideModeRef.current === 'workout'
          ? workoutDistanceM(elapsedRef.current, route.distanceM)
          : null;
        const nextSlots = workoutM == null
          ? movedSlots
          : movedSlots.map((slot) => ({ ...slot, routeDistanceM: workoutM, routeSpeedKmh: ERG_SPEED_MS * 3.6 }));
        slotsRef.current = nextSlots;
        setSlots(nextSlots);
        if (event?.standingStart) {
          const nextSplits = { ...veloSplitsRef.current };
          for (const slot of nextSlots) {
            const before = prevSlots.find((row) => row.kidId === slot.kidId);
            nextSplits[slot.kidId] = recordTtSplits(
              before?.routeDistanceM || 0,
              slot.routeDistanceM || 0,
              prevElapsed,
              elapsedRef.current,
              nextSplits[slot.kidId] || [],
              route.distanceM
            );
          }
          veloSplitsRef.current = nextSplits;
          setVeloSplits(nextSplits);
        }
        if (event?.id === 'sprint40') {
          const nextSprints = { ...veloSprintsRef.current };
          for (const slot of nextSlots) {
            const before = prevSlots.find((row) => row.kidId === slot.kidId);
            nextSprints[slot.kidId] = recordSprintLaps(
              before?.routeDistanceM || 0,
              slot.routeDistanceM || 0,
              prevElapsed,
              elapsedRef.current,
              nextSprints[slot.kidId] || [],
              route.distanceM
            );
          }
          veloSprintsRef.current = nextSprints;
          setVeloSprints(nextSprints);
        }
        if (event?.id === 'crit20') {
          const crossings = recordCritCrossings(
            veloCritRef.current,
            nextSlots.map((slot) => ({
              id: slot.kidId,
              prevM: prevSlots.find((row) => row.kidId === slot.kidId)?.routeDistanceM || 0,
              nextM: slot.routeDistanceM || 0,
            })),
            route.distanceM
          );
          veloCritRef.current = crossings;
          setVeloCrit(crossings);
        }
      }

      // Virtuális eszközök: cél körüli zaj
      if (simModeRef.current) {
        setDevices((prev) => prev.map((d) => {
          if (!d.virtual) return d;
          const slot = slotsRef.current.find((s) => s.powerDeviceId === d.id || s.hrDeviceId === d.id);
          if (!slot) return d;
          if (d.kind === 'power' || d.id.startsWith('virt_power_')) {
            const freeride = rideModeRef.current === 'freeride';
            const event = velodromeEventFromRouteId(routeRef.current?.id);
            const sprint = event?.id === 'sprint40' && sprintCueAt(slot.routeDistanceM || 0, routeRef.current?.distanceM || 40000).active;
            const target = event?.standingStart
              ? Math.round(slot.ftp * (1.08 + Math.random() * 0.12))
              : sprint
                ? Math.round(slot.ftp * (1.12 + Math.random() * 0.1))
                : freeride
                  ? Math.round(slot.ftp * (0.58 + Math.random() * 0.16))
                  : (slot.targetWatt ?? Math.round(slot.ftp * 0.65));
            const power = Math.max(0, Math.round(target + (Math.random() * 20 - 10)));
            const cadence = Math.round(75 + Math.random() * 20);
            return { ...d, data: { ...d.data, power, cadence } };
          }
          if (d.kind === 'hr' || d.id.startsWith('virt_hr_')) {
            const targetHr = slot.targetHr ?? Math.round(slot.maxHr * 0.7);
            const heartRate = Math.max(60, Math.round(targetHr + (Math.random() * 8 - 4)));
            return { ...d, data: { ...d.data, heartRate } };
          }
          return d;
        }));
      }

      const plan = planRef.current;
      const at = plan ? getPlanStepAt(plan, elapsedRef.current) : null;

      setSlots((prev) => prev.map((s) => {
        const pt: GroupTrackPoint = {
          time: elapsedRef.current,
          power: s.live.power ?? 0,
          heartRate: s.live.heartRate ?? 0,
          cadence: s.live.cadence ?? 0,
          targetWatt: s.targetWatt,
          targetHr: s.targetHr,
          stepIndex: at?.index,
          distanceM: s.routeDistanceM || 0,
        };
        return { ...s, track: [...s.track, pt] };
      }));

      const socket = socketRef.current;
      const own = slotsRef.current[0];
      if (socket && socket.readyState === WebSocket.OPEN && own) {
        socket.send(JSON.stringify({
          type: 'sample',
          elapsedSec: elapsedRef.current,
          power: own.live.power ?? null,
          targetWatt: own.targetWatt,
          heartRate: own.live.heartRate ?? null,
          cadence: own.live.cadence ?? null,
          routeDistanceM: own.routeDistanceM ?? 0,
          routeSpeedKmh: own.routeSpeedKmh ?? 0,
        }));
      }
    }, intervalMs);
  };

  const startLive = async () => {
    try {
      const recorded = await recordSession(startMode === 'scheduled' || startMode === 'day' ? 'online' : startMode);
      if (recorded && 'roomId' in recorded && recorded.roomId) connectRoom(recorded.roomId);
      else if (roomId) connectRoom(roomId);
      await beginLive();
    } catch (err) {
      setDeviceError(err instanceof Error ? err.message : 'Az edzés nem indítható.');
    }
  };

  useEffect(() => {
    if (!testRide) return;
    if (session && !isAdmin(session.user.role)) {
      setDeviceError('A tesztmenet csak adminnak érhető el.');
      return undefined;
    }
    let cancelled = false;
    (async () => {
      saveCourseDesign(testRide);
      setCourseDesign(testRide);
      courseDesignRef.current = testRide;
      const list = await loadGroupKids().catch(() => []);
      const now = new Date().toISOString();
      const kid = list[0] || {
        id: 'teszt-bringas',
        name: 'Teszt bringás',
        ftp: 180,
        maxHr: 185,
        weightKg: 70,
        createdAt: now,
        updatedAt: now,
      };
      const workoutId = readTestRideWorkoutFromLocation();
      let plan: WorkoutPlan | null = null;
      let mode: RouteRideMode = 'freeride';
      let route = worldProfileRoute(testRide);
      if (testRide === 'velodrome') {
        route = velodromeEventRoute(velodromeEventById(workoutId)?.id || 'loop8');
      } else if (testRide === 'cyclocross' && workoutId && workoutId !== CYCLOCROSS_LOOP_ID) {
        const selected = cyclocrossWorkoutById(await loadCyclocrossWorkouts(), workoutId);
        if (!selected) throw new Error('A cyclocross edzés nem tölthető be.');
        plan = selected.plan;
        mode = 'workout';
        route = workoutWorldRoute('cyclocross', plan);
      } else {
        const starter = starterWorkoutById(workoutId || '');
        if (starter) {
          plan = starter;
          mode = 'workout';
          route = workoutWorldRoute(testRide, plan);
        } else {
          const routeId = testRideRouteId(testRide);
          route = (routeId ? await loadBuiltinRouteById(routeId).catch(() => null) : null) || worldProfileRoute(testRide);
        }
      }
      if (cancelled) return;
      const ftp = resolveFtp(kid);
      const maxHr = resolveMaxHr(kid);
      const firstStep = plan ? getPlanStepAt(plan, 0) : null;
      const startWatt = firstStep
        ? Math.round(ftp * (stepPowerPct(firstStep.step) ?? 0.65))
        : Math.round(ftp * 0.65);
      const slot: GroupSessionSlot = {
        kidId: kid.id,
        kidName: kid.name,
        kitIndex: 0,
        avatarLook: kid.avatarLook ?? null,
        ftp,
        maxHr,
        weightKg: kid.weightKg || 70,
        trainerKind: 'smart',
        virtual: true,
        ergStatus: 'virtual',
        ergError: null,
        lastErgWatt: null,
        powerDeviceId: `virt_power_${kid.id}`,
        hrDeviceId: `virt_hr_${kid.id}`,
        routeDistanceM: 0,
        routeSpeedKmh: 0,
        targetWatt: mode === 'workout' ? startWatt : Math.round(ftp * 0.65),
        targetHr: null,
        live: { power: mode === 'workout' ? startWatt : Math.round(ftp * 0.62), heartRate: Math.round(maxHr * 0.7), cadence: 86 },
        track: [],
        zones: buildZonesForKid(kid),
      };
      const devicesForRide: ConnectedBtDevice[] = [
        { id: slot.powerDeviceId!, name: `Virtuális görgő – ${kid.name}`, kind: 'power', virtual: true, data: { power: slot.live.power, cadence: 86 } },
        { id: slot.hrDeviceId!, name: `Virtuális HR – ${kid.name}`, kind: 'hr', virtual: true, data: { heartRate: slot.live.heartRate } },
      ];
      setKids([kid]);
      setSelectedKidIds([kid.id]);
      setActiveRoute(route);
      setRideMode(mode);
      setWorkoutPlan(plan);
      setSimMode(true);
      setSimSpeed(5);
      simModeRef.current = true;
      simSpeedRef.current = 5;
      routeRef.current = route;
      rideModeRef.current = mode;
      planRef.current = plan;
      setDevices(devicesForRide);
      devicesRef.current = devicesForRide;
      setSlots([slot]);
      slotsRef.current = [slot];
      setEventId(`teszt_${Date.now().toString(36)}`);
      setStartMode('local');
      await beginLive();
    })().catch((err: Error) => {
      if (!cancelled) setDeviceError(err.message || 'A tesztmenet nem indítható.');
    });
    return () => {
      cancelled = true;
      stopTick();
    };
    // A teszt URL egyszer indul, a beginLive a refekből olvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testRide, session]);

  const scheduleLater = async () => {
    try {
      if (startMode === 'day') {
        if (!scheduledDay) {
          setDeviceError('Add meg a napot.');
          return;
        }
        const created = await recordSession('day');
        const dayLabel = new Date(dayPlanStartIso(scheduledDay)).toLocaleDateString('hu-HU');
        setSavedNotice(created.path
          ? `A token ${dayLabel} napján érvényes, akkor indíthatod, amikor szeretnéd. Token: ${roomLink(created.path)}`
          : `A napi edzés mentve: ${dayLabel}.`);
        setPhase(solo ? 'routes' : personalRide ? 'library' : 'roster');
        if (personalRide) setPersonalRide(false);
        return;
      }
      if (!scheduledAt) {
        setDeviceError('Add meg az időzített edzés időpontját.');
        return;
      }
      const created = await recordSession('scheduled');
      setSavedNotice(created.path ? `Időzített edzés mentve. Token: ${roomLink(created.path)}` : 'Időzített edzés mentve.');
      setPhase(solo ? 'routes' : personalRide ? 'library' : 'roster');
      if (personalRide) setPersonalRide(false);
    } catch (err) {
      setDeviceError(err instanceof Error ? err.message : 'Az időzítés nem sikerült.');
    }
  };

  useEffect(() => () => stopTick(), []);

  const pauseLive = () => setRunning(false);
  const resumeLive = () => {
    const lost = devicesRef.current.some((device) => !device.virtual && device.connected === false);
    if (lost) {
      setDeviceError('A görgő nincs kapcsolódva. Előbb csatlakoztasd újra.');
      return;
    }
    setRunning(true);
  };
  const skipErgStep = () => {
    const plan = planRef.current;
    if (!plan || rideModeRef.current !== 'workout' || startHoldRef.current) return;
    const next = nextPlanStepStart(plan, elapsedRef.current);
    elapsedRef.current = next;
    setElapsedSec(next);
    lastErgSentRef.current = {};
    void applyTargetsForElapsed(next);
  };
  const bumpWattBias = (delta: number) => {
    const next = Math.max(-80, Math.min(80, wattBiasRef.current + delta));
    wattBiasRef.current = next;
    setWattBias(next);
    lastErgSentRef.current = {};
    if (!startHoldRef.current) void applyTargetsForElapsed(elapsedRef.current);
  };
  afterReconnectRef.current = () => {
    lastErgSentRef.current = {};
    void applyTargetsForElapsed(elapsedRef.current);
    if (pausedForDisconnectRef.current) {
      pausedForDisconnectRef.current = false;
      setRunning(true);
    }
  };

  const saveAllAndFinish = async () => {
    stopTick();
    setRunning(false);
    const endedAt = new Date().toISOString();
    const startedAt = sessionStartedAt || endedAt;
    const skipSave = Boolean(testRide) || isTestRideEventId(eventId);
    let count = 0;
    for (const s of slotsRef.current) {
      if (!s.track.length || skipSave) continue;
      const powers = s.track.map((t) => t.power).filter((n) => n > 0);
      const hrs = s.track.map((t) => t.heartRate).filter((n) => n > 0);
      const saved = await saveGroupWorkout({
        kidId: s.kidId,
        kidName: s.kidName,
        startedAt,
        endedAt,
        durationSec: elapsedRef.current,
        ftp: s.ftp,
        maxHr: s.maxHr,
        trainerKind: s.trainerKind,
        avgPower: avg(powers),
        avgHr: avg(hrs),
        maxPower: powers.length ? Math.max(...powers) : 0,
        maxHrReached: hrs.length ? Math.max(...hrs) : 0,
        track: s.track,
        workoutPlan: workoutPlan,
        eventId,
      });
      downloadWorkoutTcx(saved);
      count += 1;
    }
    setSavedNotice(skipSave
      ? 'A tesztmenet véget ért, nem került mentésre.'
      : `${count} edzés mentve gyerekenként (DB TCX + letöltés TrainingPeakshez).`);
    setGameOpen(false);
    liveWantedRef.current = false;
    roomIdRef.current = null;
    socketRef.current?.close();
    setRemoteSlots([]);
    setRoomId(null);
    setEventId(null);
    setSharePath(null);
    setPhase('history');
    setSlots([]);
    setSelectedKidIds([]);
    setWorkoutPlan(null);
    setActiveRoute(null);
    setRideMode(null);
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (phase === 'history' && !historyKidId && kids[0]) setHistoryKidId(kids[0].id);
  }, [phase, historyKidId, kids]);

  useEffect(() => {
    if (phase !== 'history' || !historyKidId) {
      setHistoryList([]);
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    fetchWorkoutsForKid(historyKidId)
      .then((rows) => {
        if (!cancelled) setHistoryList(rows);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => { cancelled = true; };
  }, [historyKidId, phase, savedNotice]);

  const historyDays = useMemo(() => {
    const days = new Set(historyList.map((w) => w.startedAt.slice(0, 10)));
    return [...days].sort((a, b) => b.localeCompare(a));
  }, [historyList]);

  const filteredHistory = useMemo(() => {
    if (!historyDayFilter) return historyList;
    return historyList.filter((w) => w.startedAt.slice(0, 10) === historyDayFilter);
  }, [historyList, historyDayFilter]);

  const pairingDevices = athleteSession ? devices.filter((d) => !d.virtual) : devices;
  const powerDevices = pairingDevices.filter((d) => d.kind === 'power' || d.kind === 'both' || d.kind === 'unknown');
  const hrDevices = pairingDevices.filter((d) => d.kind === 'hr' || d.kind === 'both' || d.kind === 'unknown');
  const cadenceDevices = pairingDevices.filter((d) => d.kind === 'cadence' || d.kind === 'unknown' || Boolean(d.services?.cadence) || d.virtual);
  const visibleKids = kids.filter((kid) => {
    if (session && (kid.userId === session.user.id || kid.id === selfKid?.id || kid.id === `self-${session.user.id}`)) return false;
    return kid.name.toLowerCase().includes(query.trim().toLowerCase());
  });
  const leaderId = selectedKidIds[0] || null;

  return (
    <div className="nb-page space-y-4">
      {savedNotice && (
        <div className="nb-card px-4 py-3 text-sm font-bold" style={{ background: '#3ec6b0' }}>
          {savedNotice}
          <button className="ml-3 underline" onClick={() => setSavedNotice(null)}>OK</button>
        </div>
      )}

      {testRide && phase !== 'live' && !deviceError && (
        <p className="font-bold">Tesztmenet indul…</p>
      )}
      {testRide && deviceError && (
        <p className="font-bold text-[#9f2d2d]">{deviceError}</p>
      )}

      {phase === 'library' && (
        <RouteWorkoutTab
          kids={selfKid ? [selfKid] : []}
          selectedKidIds={selfKid ? [selfKid.id] : []}
          onToggleKid={toggleKidPresent}
          referenceFtp={selfKid?.ftp || referenceFtp}
          onReferenceFtp={setReferenceFtp}
          onStart={(route, mode, plan, design) => {
            void (async () => {
              const rider = selfKid || (session ? await ensureSelfRider(session.user) : null);
              if (!rider) {
                alert('A saját bringás profil nem érhető el.');
                return;
              }
              setSelfKid(rider);
              setKids((prev) => (prev.some((kid) => kid.id === rider.id) ? prev : [rider, ...prev]));
              setSelectedKidIds([rider.id]);
              setPersonalRide(true);
              setStartMode('local');
              setCourseDesign(design);
              startSetup(route, mode, plan, [rider]);
            })();
          }}
          libraryMode
          canManageRoutes={!solo}
          solo
        />
      )}

      {phase === 'routes' && (
        <RouteWorkoutTab
          kids={kids}
          selectedKidIds={selectedKidIds}
          onToggleKid={toggleKidPresent}
          referenceFtp={referenceFtp}
          onReferenceFtp={setReferenceFtp}
          onStart={(route, mode, plan, design) => {
            setCourseDesign(design);
            startSetup(route, mode, plan);
          }}
          initialKind="freeride"
          solo={solo}
        />
      )}

      {phase === 'roster' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <h1 className="nb-title text-3xl sm:text-5xl">Közös edzés<br className="sm:hidden" /> indítása</h1>
            <input
              className="nb-input lg:max-w-md"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Keress barátokat vagy csapattársakat..."
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visibleKids.map((k) => {
              const index = kids.findIndex((row) => row.id === k.id);
              return (
                <KidSelectCard
                  key={k.id}
                  kid={k}
                  kitIndex={index}
                  selected={selectedKidIds.includes(k.id)}
                  leader={k.id === leaderId}
                  onToggle={() => toggleKidPresent(k.id)}
                  onEdit={k.id === k.athleteId ? undefined : () => {
                    setEditingKid(k);
                    setKidFormOpen(true);
                  }}
                  onDelete={k.id === k.athleteId ? undefined : async () => {
                    if (!confirm('Törlöd?')) return;
                    await deleteGroupKid(k.id);
                    setSelectedKidIds((prev) => prev.filter((x) => x !== k.id));
                    await refreshKids();
                  }}
                />
              );
            })}
            <button
              type="button"
              onClick={() => {
                setEditingKid(null);
                setKidFormOpen(true);
              }}
              className="flex min-h-[84px] items-center justify-center rounded-[18px] border-[3px] border-dashed border-black bg-transparent text-sm font-black uppercase"
            >
              + Új barát meghívása
            </button>
            <div className="nb-card flex min-h-[84px] items-center justify-center p-4 text-center" style={{ background: '#f07167', color: '#fff' }}>
              <div className="nb-title text-xl">{selectedKidIds.length}/{kids.length || 0} résztvevő készen áll</div>
            </div>
          </div>
          {kids.length === 0 && (
            <p className="font-bold">Még nincs résztvevő. Adj hozzá bringást.</p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={!selectedKidIds.length}
              onClick={() => setPhase('routes')}
              className="nb-btn"
            >
              Csoport indítása →
            </button>
          </div>
          {kidFormOpen && (
            <KidEditorPanel
              key={editingKid?.id || 'new'}
              initial={editingKid || undefined}
              onCancelEdit={() => {
                setEditingKid(null);
                setKidFormOpen(false);
              }}
              onSave={async (input) => {
                const saved = await upsertGroupKid(input);
                setEditingKid(null);
                setKidFormOpen(false);
                if (saved.loginEmail && saved.loginPassword) {
                  setSavedNotice(`${saved.name} bekerült az adatbázisba. Belépés: ${saved.loginEmail} / ${saved.loginPassword}`);
                }
                await refreshKids();
              }}
            />
          )}
        </div>
      )}

      {phase === 'setup' && (
        <div className="space-y-4">
          <h1 className="nb-title text-3xl sm:text-4xl">Párosítás</h1>
          <div className="nb-card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="nb-title text-2xl">
                  {activeRoute ? `${activeRoute.name} · ${rideMode === 'freeride' ? 'Freeride' : 'ERG edzés'}` : 'Eszközök'}
                </div>
                <p className="mt-1 text-sm font-bold">
                  {activeRoute
                    ? (rideMode === 'freeride'
                      ? (courseIsFlat(courseDesign)
                        ? 'Szabad menet: a velodrom sík, a meredekség 0%.'
                        : 'Szabad menet: a görgő a pálya meredekségét kapja.')
                      : 'ERG: mindenki a saját FTP-jéből számolt célt kapja.')
                    : 'Párosítsd az eszközöket az élő edzés előtt.'}
                  {athleteSession && ' Ha csak pulzusod van, a sebességet a pulzuszóna adja, és nagyjából együtt maradsz a többiekkel.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={scanDevice} disabled={isScanning} className="nb-btn nb-btn-cyan text-xs">
                  <Bluetooth className="h-4 w-4" />
                  {isScanning ? 'Keresés…' : 'Bluetooth eszköz'}
                </button>
                {!athleteSession && (
                  <button onClick={addVirtualDevices} className="nb-btn nb-btn-ghost text-xs">
                    <FlaskConical className="h-4 w-4" />
                    Virtuális teszt eszközök
                  </button>
                )}
              </div>
            </div>
            {workoutPlan && rideMode !== 'freeride' && (
              <div className="rounded-xl border-[3px] border-black p-3 text-sm font-bold">
                <strong>{workoutPlan.name}</strong>
                <span> · {workoutPlan.steps.length} lépés · {Math.round(workoutPlan.totalDurationSec / 60)} perc</span>
                <WorkoutProfile plan={workoutPlan} height={72} className="mt-2" />
              </div>
            )}
            {simMode && !athleteSession && (
              <label className="flex items-center gap-2 text-sm font-bold">
                Virtuális mód · gyorsítás
                <select className="nb-select w-auto" value={simSpeed} onChange={(e) => setSimSpeed(Number(e.target.value))}>
                  {[5, 10, 20, 30, 60].map((n) => (
                    <option key={n} value={n}>{n}×</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {deviceError && (
            <div className="nb-card px-4 py-3 text-sm font-bold text-white" style={{ background: '#f07167' }}>{deviceError}</div>
          )}

          {pairingDevices.length > 0 && (
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              {pairingDevices.map((d) => (
                <span key={d.id} className="nb-chip">
                  {d.virtual ? 'Teszt · ' : ''}{d.name}
                  {!d.virtual && d.connected === false && <span className="ml-2 text-[#9f2d2d]">nincs kapcsolat</span>}
                  {!d.virtual && (
                    <button type="button" className="ml-2 underline" onClick={() => void reconnectDevice(d.id)}>Újra</button>
                  )}
                </span>
              ))}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {slots.map((s) => (
              <div key={s.kidId} className="nb-card space-y-3 p-4">
                <div className="nb-title text-xl">{s.kidName}</div>
                <div className="text-xs font-bold">FTP {s.ftp} · MaxHR {s.maxHr}</div>
                <label className="block text-xs font-black uppercase">
                  Görgő típusa
                  <select className="nb-select mt-1" value={s.trainerKind} onChange={(e) => setTrainerKind(s.kidId, e.target.value as TrainerKind)}>
                    {(Object.keys(TRAINER_LABELS) as TrainerKind[]).map((k) => (
                      <option key={k} value={k}>{TRAINER_LABELS[k]}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-black uppercase">
                  Watt / görgő eszköz
                  <select className="nb-select mt-1" value={s.powerDeviceId || ''} onChange={(e) => assignDevice(s.kidId, 'powerDeviceId', e.target.value)}>
                    <option value="">— nincs —</option>
                    {devicesAvailableForSlot(powerDevices, slots.map((row) => row.powerDeviceId), s.powerDeviceId).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-black uppercase">
                  Pulzusmérő
                  <select className="nb-select mt-1" value={s.hrDeviceId || ''} onChange={(e) => assignDevice(s.kidId, 'hrDeviceId', e.target.value)}>
                    <option value="">— nincs —</option>
                    {devicesAvailableForSlot(hrDevices, slots.map((row) => row.hrDeviceId), s.hrDeviceId).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-black uppercase">
                  Pedálfordulat, ha a görgő nem adja
                  <select className="nb-select mt-1" value={s.cadenceDeviceId || ''} onChange={(e) => assignDevice(s.kidId, 'cadenceDeviceId', e.target.value)}>
                    <option value="">— nincs —</option>
                    {devicesAvailableForSlot(cadenceDevices, slots.map((row) => row.cadenceDeviceId), s.cadenceDeviceId).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <TrainerBadge kind={s.trainerKind} />
                  {s.trainerKind === 'smart' && (
                    <ErgBadge status={s.ergStatus || (s.virtual ? 'virtual' : 'idle')} error={s.ergError} />
                  )}
                </div>
                <p className="text-xs font-bold">{TRAINER_HINTS[s.trainerKind]}</p>
              </div>
            ))}
          </div>

          {consentCoachId && (
            <label className="nb-card flex items-start gap-3 p-4 text-sm font-bold">
              <input
                type="checkbox"
                className="mt-1"
                checked={consentAllowed}
                onChange={(e) => {
                  const next = e.target.checked;
                  void saveConsent(next).then((row) => setConsentAllowed(Boolean(row.liveAllowed))).catch((err: Error) => setDeviceError(err.message));
                }}
              />
              <span>Hozzájárulok, hogy az edzőm lássa az élő wattot, pulzust és pedálfordulatot. Enélkül is mehetsz, az edző ezeket nem látja.</span>
            </label>
          )}
          {sharePath && (
            <div className="nb-card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="text-sm font-bold break-all">{roomLink(sharePath)}</div>
              <button type="button" className="nb-btn text-xs" onClick={() => void navigator.clipboard.writeText(roomLink(sharePath))}>Token másolása</button>
            </div>
          )}
          {ridingAlone && !joinToken && !startEvent && (
            <div className="nb-card space-y-3 p-4">
              <div className="nb-title text-2xl">Indítás</div>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="radio" checked={startMode === 'local'} onChange={() => setStartMode('local')} />
                Azonnal, helyben
              </label>
              <label className="flex items-start gap-2 text-sm font-bold">
                <input
                  type="radio"
                  className="mt-1"
                  checked={startMode === 'online'}
                  onChange={() => setStartMode('online')}
                />
                <span>Token megosztása. Mások ezzel csatlakozhatnak a menethez.</span>
              </label>
              <label className="flex items-start gap-2 text-sm font-bold">
                <input
                  type="radio"
                  className="mt-1"
                  checked={startMode === 'day'}
                  onChange={() => setStartMode('day')}
                />
                <span>Csak a nap van megadva. Aznap bármikor elindíthatod a tokent.</span>
              </label>
              {startMode === 'day' && (
                <input className="nb-input max-w-xs" type="date" value={scheduledDay} onChange={(e) => setScheduledDay(e.target.value)} />
              )}
            </div>
          )}
          {!ridingAlone && !joinToken && !startEvent && (
            <div className="nb-card space-y-3 p-4">
              <div className="nb-title text-2xl">Indítás</div>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="radio" checked={startMode === 'local'} onChange={() => setStartMode('local')} />
                Azonnal, egy helyen, helyi párosítással
              </label>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="radio" checked={startMode === 'online'} onChange={() => setStartMode('online')} />
                Azonnal, online, tokennel
              </label>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="radio" checked={startMode === 'scheduled'} onChange={() => setStartMode('scheduled')} />
                Időzített, mindenki tokennel csatlakozik
              </label>
              {startMode === 'scheduled' && (
                <input className="nb-input max-w-xs" type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
              )}
              <label className="flex items-start gap-2 text-sm font-bold">
                <input
                  type="radio"
                  className="mt-1"
                  checked={startMode === 'day'}
                  onChange={() => setStartMode('day')}
                />
                <span>Csak a nap van megadva. A szoba aznap bármikor indítható.</span>
              </label>
              {startMode === 'day' && (
                <input className="nb-input max-w-xs" type="date" value={scheduledDay} onChange={(e) => setScheduledDay(e.target.value)} />
              )}
            </div>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            <button
              onClick={() => {
                if (personalRide) {
                  setPersonalRide(false);
                  setPhase('library');
                  return;
                }
                setPhase('routes');
              }}
              className="nb-btn nb-btn-ghost w-full sm:w-auto"
            >
              Vissza
            </button>
            {(startMode === 'scheduled' || startMode === 'day') && !joinToken && !startEvent ? (
              <button onClick={() => void scheduleLater()} className="nb-btn w-full sm:w-auto">
                {startMode === 'day' ? 'Nap és token mentése' : 'Időzítés mentése'}
              </button>
            ) : (
              <button onClick={() => void startLive()} className="nb-btn w-full sm:w-auto">
                <Play className="h-4 w-4" /> {scheduledStartAt && new Date(scheduledStartAt).getTime() > Date.now() ? 'Belépés' : 'Élő edzés indítása'}
              </button>
            )}
          </div>
        </div>
      )}

      {phase === 'live' && (
        <div className="space-y-4">
          {deviceError && (
            <div className="nb-card px-4 py-3 text-sm font-bold text-white" style={{ background: '#f07167' }}>
              {deviceError}
              {devices.filter((d) => !d.virtual && d.connected === false).map((d) => (
                <button key={d.id} type="button" className="ml-3 underline" onClick={() => void reconnectDevice(d.id)}>
                  {d.name} újracsatlakoztatása
                </button>
              ))}
            </div>
          )}
          <div className="nb-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div>
              <div className="nb-title text-2xl sm:text-3xl">{formatDuration(elapsedSec)}</div>
              <div className="text-sm font-bold">{currentStepLabel || (workoutPlan ? workoutPlan.name : activeRoute?.name || 'Szabad menet')}</div>
              {rideMode === 'workout' && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button type="button" className="nb-btn nb-btn-ghost text-xs" onClick={skipErgStep}>Szakasz átugrása</button>
                  <button type="button" className="nb-btn nb-btn-ghost text-xs" onClick={() => bumpWattBias(-5)}>−5 W</button>
                  <span className="text-xs font-black">eltolás {wattBias > 0 ? `+${wattBias}` : wattBias} W</span>
                  <button type="button" className="nb-btn nb-btn-ghost text-xs" onClick={() => bumpWattBias(5)}>+5 W</button>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setGameOpen(true)} className="nb-btn text-xs">Pixel játék</button>
              {running ? (
                <button onClick={pauseLive} className="nb-btn nb-btn-ghost"><Pause className="h-4 w-4" /> Pause</button>
              ) : (
                <button onClick={resumeLive} className="nb-btn nb-btn-ghost"><Play className="h-4 w-4" /> Folytatás</button>
              )}
              <button onClick={() => { setGameOpen(false); void saveAllAndFinish(); }} className="nb-btn nb-btn-coral">{testRide ? 'Stop' : 'Stop + mentés'}</button>
            </div>
          </div>

          <GroupGameView
            open={gameOpen}
            onClose={() => {
              if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
              setGameOpen(false);
            }}
            slots={[...slots, ...remoteSlots]}
            workoutPlan={workoutPlan}
            route={activeRoute}
            rideMode={rideMode}
            courseDesign={courseDesign}
            elapsedSec={elapsedSec}
            elapsedMs={veloElapsedMs}
            running={running && !startCountdown}
            veloCountdown={veloCountdown}
            startCountdown={startCountdown}
            focusKidId={slots.find((slot) => slot.kidId === selfKid?.id)?.kidId || slots[0]?.kidId || null}
            veloSplits={veloSplits}
            veloSprints={veloSprints}
            veloCrit={veloCrit}
            onPause={pauseLive}
            onResume={resumeLive}
            onStop={() => { setGameOpen(false); void saveAllAndFinish(); }}
            stopLabel={testRide ? 'Stop' : 'Stop + mentés'}
            wattBias={wattBias}
            onSkipStep={rideMode === 'workout' ? skipErgStep : undefined}
            onWattBias={rideMode === 'workout' ? bumpWattBias : undefined}
          />

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {slots.map((s) => (
              <div key={s.kidId} className="nb-card space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="nb-title text-xl">{s.kidName}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-bold">
                      <TrainerBadge kind={s.trainerKind} />
                      {s.trainerKind === 'smart' && (
                        <ErgBadge status={s.ergStatus || (s.virtual ? 'virtual' : 'idle')} error={s.ergError} watt={s.lastErgWatt} />
                      )}
                      {s.targetWatt != null && <span>cél {s.targetWatt} W</span>}
                      {s.targetHr != null && <span>cél {s.targetHr} bpm</span>}
                    </div>
                  </div>
                  <div className="text-right font-black">
                    <div className="text-2xl">{s.live.power != null ? Math.round(s.live.power) : '—'} W</div>
                    <div>{s.live.heartRate != null ? Math.round(s.live.heartRate) : '—'} bpm</div>
                  </div>
                </div>
                <ZoneMeterBar label="Watt zónák" unit="W" value={s.live.power} zones={s.zones} mode="power" />
                <ZoneMeterBar label="Pulzus zónák" unit="bpm" value={s.live.heartRate} zones={s.zones} mode="hr" />
                {s.trainerKind === 'smart' && !s.virtual && (
                  <button
                    type="button"
                    className="nb-btn w-full text-xs"
                    onClick={() => {
                      if (s.targetWatt == null) return;
                      const dev = devices.find((d) => d.id === s.powerDeviceId);
                      void setErgOnDevice(dev, s.targetWatt).then((result) => {
                        if (result.ok) lastErgSentRef.current[s.kidId] = { watt: s.targetWatt!, at: Date.now() };
                        setSlots((prev) => prev.map((slot) => (
                          slot.kidId === s.kidId
                            ? {
                                ...slot,
                                ergStatus: result.status,
                                ergError: result.ok ? null : (result.error || 'ERG hiba'),
                                lastErgWatt: result.ok ? s.targetWatt : slot.lastErgWatt,
                              }
                            : slot
                        )));
                      });
                    }}
                  >
                    {s.ergStatus === 'error' ? 'ERG újrapróbálás' : 'ERG újraküldés'} ({s.targetWatt ?? '—'} W)
                  </button>
                )}
                {s.ergStatus === 'error' && s.ergError && (
                  <p className="text-xs font-bold">{s.ergError}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {phase === 'history' && (
        <div className="space-y-4">
          <h1 className="nb-title text-3xl sm:text-4xl">Edzések</h1>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <label className="block min-w-0 flex-1 text-sm font-black uppercase">
              Bringás mentései
              <select
                className="nb-select mt-1"
                value={historyKidId || ''}
                onChange={(e) => {
                  setHistoryKidId(e.target.value || null);
                  setHistoryDayFilter('');
                }}
              >
                <option value="">— válassz —</option>
                {kids.map((k) => (
                  <option key={k.id} value={k.id}>{k.name}</option>
                ))}
              </select>
            </label>
            {historyKidId && historyDays.length > 0 && (
              <label className="block w-full text-sm font-black uppercase sm:w-44">
                Nap
                <select className="nb-select mt-1" value={historyDayFilter} onChange={(e) => setHistoryDayFilter(e.target.value)}>
                  <option value="">Összes</option>
                  {historyDays.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
            )}
            {historyKidId && historyDayFilter && (
              <button type="button" onClick={() => void downloadWorkoutsZipForDay(historyDayFilter, historyList)} className="nb-btn text-xs">
                <Download className="h-3.5 w-3.5" />
                Nap ZIP
              </button>
            )}
          </div>
          <ul className="space-y-2">
            {!historyKidId && <li className="font-bold">Válassz bringást.</li>}
            {historyKidId && historyLoading && <li className="font-bold">Betöltés…</li>}
            {historyKidId && !historyLoading && filteredHistory.length === 0 && <li className="font-bold">Nincs mentett edzés.</li>}
            {filteredHistory.map((w) => (
              <li key={w.id} className="nb-card flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="font-black">{new Date(w.startedAt).toLocaleString('hu-HU')}</div>
                  <div className="text-xs font-bold">
                    {Math.floor(w.durationSec / 60)} perc · avg {w.avgPower} W · avg HR {w.avgHr}
                    {w.fileName ? ` · ${w.fileName}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => void downloadWorkoutTcx(w)} className="nb-btn nb-btn-ghost text-xs">TCX</button>
                  <button type="button" onClick={() => downloadWorkoutJson(w)} className="nb-btn nb-btn-ghost text-xs">JSON</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

function TrainerBadge({ kind }: { kind: TrainerKind }) {
  const bg = kind === 'smart' ? '#3ec6b0' : kind === 'semi' ? '#f6c945' : '#fff';
  return (
    <span className="inline-flex items-center rounded-full border-[3px] border-black px-2 py-0.5 text-[10px] font-black uppercase tracking-wide" style={{ background: bg }}>
      {TRAINER_LABELS[kind]}
    </span>
  );
}

function ErgBadge({
  status,
  error,
  watt,
}: {
  status: ErgWriteStatus;
  error?: string | null;
  watt?: number | null;
}) {
  const cls =
    status === 'ok' || status === 'virtual'
      ? 'bg-emerald-600/30 text-emerald-200 border-emerald-500/40'
      : status === 'error'
        ? 'bg-rose-600/30 text-rose-200 border-rose-500/40'
        : status === 'sending'
          ? 'bg-sky-600/30 text-sky-200 border-sky-500/40'
          : 'bg-slate-700/50 text-slate-300 border-slate-600';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-medium ${cls}`}
      title={error || undefined}
    >
      {ERG_STATUS_LABEL[status]}
      {watt != null && (status === 'ok' || status === 'virtual') ? ` · ${watt} W` : ''}
    </span>
  );
}
