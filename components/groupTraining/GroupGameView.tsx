import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, Play, Square, X } from 'lucide-react';
import { GroupSessionSlot } from '../../types/groupTraining';
import { CelShadedCyclist3D, type RiderKit } from './celShadedCyclist3d';
import { kitForRider } from '../../utils/riderLook';
import { GlbCyclist3D } from './glbCyclist3d';
import { courseIsFlat, drawCourseBackground, drawCourseForeground, type CourseFrame, type CourseDesignId } from './courseDesigns';
import { preloadCourseAssets } from './courseAssets';
import { velodromeRiderY } from './velodromeTrack';
import {
  criteriumStandings,
  formatRaceTime,
  nextCritCheckpoint,
  sprintCueAt,
  velodromeEventFromRouteId,
  type CritCrossing,
  type SprintLap,
  type TtSplit,
} from '../../utils/velodromeEvents';
import { ERG_SPEED_MS, workoutDistanceM, worldGradeFromPower } from '../../utils/worldRoute';
import { WorkoutPlan, getPlanStepAt } from '../../utils/parsers/tpWorkoutParser';
import { formatKm, gradeAt, type GpxRoute } from '../../utils/parsers/gpxRouteParser';
import { routeHasSurfaces, surfaceAt, surfaceLabel } from '../../utils/routeSurface';
import { RouteProfile } from './RouteProfile';
import { WorkoutProfile } from './WorkoutProfile';
import type { RouteRideMode } from './RouteWorkoutTab';
import {
  coachBubble,
  colorForZoneIndex,
  compareToTarget,
  formatGapM,
  clampLaneX,
  laneBoundsForWheelEdge,
  laneXFromRelativeGap,
  laneXFromZone,
  visibleLaneBounds,
  ROAD_GRADE_DRAW,
  riderTiltRad,
  rollingAverage,
  stepLaneMotion,
  type LaneMotion,
  formatMmSs,
  gradeLabel,
  applyWattBias,
  resolveEffectiveTargets,
  stepIntensityColor,
  stepPowerPct,
  zoneIndexForHr,
  zoneIndexForWatt,
} from '../../utils/groupGameMetrics';

const RIDER_COLORS = ['#f8fafc', '#60a5fa', '#2dd4bf', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c', '#f87171'];

interface GroupGameViewProps {
  open: boolean;
  onClose: () => void;
  slots: GroupSessionSlot[];
  workoutPlan: WorkoutPlan | null;
  route?: GpxRoute | null;
  rideMode?: RouteRideMode | null;
  courseDesign?: CourseDesignId;
  elapsedSec: number;
  elapsedMs?: number;
  running: boolean;
  veloCountdown?: number | null;
  startCountdown?: string | null;
  focusKidId?: string | null;
  veloSplits?: Record<string, TtSplit[]>;
  veloSprints?: Record<string, SprintLap[]>;
  veloCrit?: CritCrossing[];
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  stopLabel?: string;
  wattBias?: number;
  onSkipStep?: () => void;
  onWattBias?: (delta: number) => void;
}

type Band = 'low' | 'ok' | 'high';

type RiderRenderer = {
  render: (kit: RiderKit, crankAngle: number) => HTMLCanvasElement;
  dispose: () => void;
};

export const GroupGameView: React.FC<GroupGameViewProps> = ({
  open,
  onClose,
  slots,
  workoutPlan,
  route = null,
  rideMode = null,
  courseDesign = 'tuscan',
  elapsedSec,
  elapsedMs = 0,
  running,
  veloCountdown = null,
  startCountdown = null,
  focusKidId = null,
  veloSplits = {},
  veloSprints = {},
  veloCrit = [],
  onPause,
  onResume,
  onStop,
  stopLabel = 'Stop + mentés',
  wattBias = 0,
  onSkipStep,
  onWattBias,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const laneXRef = useRef<Record<string, number>>({});
  const laneMotionRef = useRef<Record<string, LaneMotion>>({});
  const tiltRef = useRef<Record<string, number>>({});
  const powerHistRef = useRef<Record<string, { t: number; v: number }[]>>({});
  const hrHistRef = useRef<Record<string, { t: number; v: number }[]>>({});
  const smoothRef = useRef<Record<string, { power: number | null; hr: number | null }>>({});
  const hudSmoothAtRef = useRef(0);
  const [smoothHud, setSmoothHud] = useState<Record<string, { power: number | null; hr: number | null }>>({});
  const scrollRef = useRef(0);
  const rider3dRef = useRef<RiderRenderer | null>(null);
  const crankRef = useRef(0);
  const lastTsRef = useRef<number>(0);
  const [rider3dReady, setRider3dReady] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const currentStepRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    void preloadCourseAssets();
    let cancelled = false;
    try {
      rider3dRef.current = new CelShadedCyclist3D();
      setRider3dReady(true);
    } catch {
      rider3dRef.current = null;
    }
    GlbCyclist3D.load()
      .then((glb) => {
        if (cancelled) {
          glb.dispose();
          return;
        }
        rider3dRef.current?.dispose();
        rider3dRef.current = glb;
        setRider3dReady(true);
      })
      .catch(() => { /* marad a procedurális figura */ });
    return () => {
      cancelled = true;
      rider3dRef.current?.dispose();
      rider3dRef.current = null;
      setRider3dReady(false);
    };
  }, [open]);

  const at = useMemo(
    () => (workoutPlan ? getPlanStepAt(workoutPlan, elapsedSec) : null),
    [workoutPlan, elapsedSec]
  );

  const powerPct = stepPowerPct(at?.step) ?? (at ? null : 0.65);
  const freeride = rideMode === 'freeride';
  const veloEvent = velodromeEventFromRouteId(route?.id);
  const raceSec = Math.max(elapsedSec, elapsedMs / 1000);
  const leadSlot = [...slots].sort((a, b) => (b.routeDistanceM || 0) - (a.routeDistanceM || 0))[0];
  const leadSplits = leadSlot ? (veloSplits[leadSlot.kidId] || []) : [];
  const leadSprints = leadSlot ? (veloSprints[leadSlot.kidId] || []) : [];
  const focusSlot = slots.find((slot) => slot.kidId === focusKidId) || slots[0];
  const focusDistanceM = focusSlot?.routeDistanceM || 0;
  const packDistanceM = route
    ? (freeride ? focusDistanceM : workoutDistanceM(elapsedSec, route.distanceM))
    : 0;
  const sprintCue = veloEvent?.id === 'sprint40' && route ? sprintCueAt(packDistanceM, route.distanceM) : null;
  const critNext = veloEvent?.id === 'crit20' && route ? nextCritCheckpoint(packDistanceM, route.distanceM) : null;
  const critTable = veloEvent?.id === 'crit20'
    ? criteriumStandings(slots.map((slot) => ({ id: slot.kidId, name: slot.kidName, distanceM: slot.routeDistanceM || 0 })), veloCrit)
    : [];
  const veloFinished = Boolean(
    veloEvent && veloEvent.id !== 'loop8' && route && slots.length
    && slots.every((slot) => (slot.routeDistanceM || 0) >= route.distanceM - 0.4)
  );
  const shownRaceSec = veloFinished
    ? (leadSplits[leadSplits.length - 1]?.timeSec ?? raceSec)
    : raceSec;
  const flatCourse = courseIsFlat(courseDesign);
  const routeGrade = route ? gradeAt(route, packDistanceM) : null;
  const grade = flatCourse
    ? 0
    : (!freeride ? worldGradeFromPower(courseDesign, powerPct) : (routeGrade ?? 0));

  const riderStates = useMemo(() => {
    return slots.map((s, i) => {
      const resolved = resolveEffectiveTargets(at?.step || null, s);
      const targetWatt = applyWattBias(resolved.targetWatt, wattBias);
      const targetHr = resolved.targetHr;
      const guideMode = resolved.guideMode;
      const actual = guideMode === 'power' ? s.live.power : s.live.heartRate;
      const target = guideMode === 'power' ? targetWatt : targetHr;
      const band = compareToTarget(actual, target, guideMode);
      const bubble = coachBubble(s.kidName, band, guideMode);
      const value = guideMode === 'power' ? s.live.power : s.live.heartRate;
      const zi = value != null
        ? (guideMode === 'power' ? zoneIndexForWatt(s.zones, value) : zoneIndexForHr(s.zones, value))
        : 0;
      const range = guideMode === 'power'
        ? (s.zones[zi]?.powerRange || [0, 0])
        : (s.zones[zi]?.hrRange || [0, 0]);
      return {
        slot: s,
        color: kitForRider(s.avatarLook, s.kitIndex ?? i).accent || RIDER_COLORS[i % RIDER_COLORS.length],
        guideMode,
        band,
        bubble,
        targetWatt,
        targetHr,
        value,
        valueColor: colorForZoneIndex(zi),
        rangeMin: range[0],
        rangeMax: range[1],
        zoneLabel: s.zones[zi]?.name || s.zones[zi]?.id || `Z${zi + 1}`,
      };
    });
  }, [slots, at, wattBias]);

  const timeline = useMemo(() => {
    if (!workoutPlan) return [];
    const cur = at?.index ?? -1;
    return workoutPlan.steps.map((step, i) => ({
      step,
      i,
      done: i < cur,
      current: i === cur,
      upcoming: i > cur,
      pct: step.powerPct ?? null,
      color: stepIntensityColor(step.powerPct),
    }));
  }, [workoutPlan, at]);

  useEffect(() => {
    if (!open || at == null) return;
    currentStepRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [open, at?.index]);

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        raf = requestAnimationFrame(draw);
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;

      const now = performance.now();
      const dt = lastTsRef.current ? Math.min(0.05, (now - lastTsRef.current) / 1000) : 0.016;
      lastTsRef.current = now;
      const packKmh = route
        ? (freeride
          ? (focusSlot?.routeSpeedKmh || 0)
          : ERG_SPEED_MS * 3.6)
        : 0;
      const speed = running
        ? (route ? Math.max(1.4, packKmh * 0.16) : 3.6 + Math.max(0, grade) * 0.28)
        : 0;
      if (running) scrollRef.current += speed;
      const scroll = scrollRef.current;

      const slope = flatCourse ? 0 : grade * ROAD_GRADE_DRAW;
      const velodrome = courseDesign === 'velodrome';
      const compact = w < 640;
      const coast = courseDesign === 'coast';
      const roadYAt = velodrome
        ? (_x: number) => velodromeRiderY(h)
        : (x: number) => h * (compact ? (coast ? 0.87 : 0.84) : (coast ? 0.76 : 0.72)) + ((w / 2 - x) / 100) * slope;
      const roadBase = compact
        ? Math.min(108, Math.max(74, h * 0.15))
        : Math.min(200, Math.max(132, h * 0.34));
      const roadH = courseDesign === 'tuscan' || coast ? roadBase * (2 / 3) : roadBase;

      const surfaceMetersPerPx = 2.6;
      const course: CourseFrame = {
        ctx, w, h, scroll, roadYAt, roadH,
        distanceM: packDistanceM,
        surfaceAtX: (courseDesign === 'tuscan' || courseDesign === 'classics') && routeHasSurfaces(route)
          ? (screenX) => {
            const kind = surfaceAt(route, packDistanceM + (screenX - w * 0.5) * surfaceMetersPerPx);
            return kind === 'gravel' || kind === 'cobble' ? kind : 'asphalt';
          }
          : undefined,
      };
      drawCourseBackground(course, courseDesign);
      if (!freeride) drawLaneOverlay(ctx, w, roadYAt, roadH);
      drawSpeedWind(ctx, w, h, roadYAt, roadH, speed, scroll);

      const n = riderStates.length || 1;
      const rider3d = rider3dRef.current;
      const avgCadence = riderStates.reduce((sum, r) => {
        const c = r.slot.live.cadence;
        return sum + (c && c > 20 ? c : 84);
      }, 0) / n;
      if (running) crankRef.current += (avgCadence / 60) * Math.PI * 2 * dt;

      const wallNow = performance.now();
      riderStates.forEach((r) => {
        const id = r.slot.kidId;
        const push = (hist: Record<string, { t: number; v: number }[]>, value: number | undefined) => {
          if (value == null || !Number.isFinite(value)) return;
          const list = hist[id] || (hist[id] = []);
          const last = list[list.length - 1];
          if (!last || wallNow - last.t >= 80) list.push({ t: wallNow, v: value });
          while (list.length && wallNow - list[0].t > 3200) list.shift();
        };
        if (running) {
          push(powerHistRef.current, r.slot.live.power);
          push(hrHistRef.current, r.slot.live.heartRate);
        }
        const power = rollingAverage(powerHistRef.current[id] || [], wallNow) ?? r.slot.live.power ?? null;
        const hr = rollingAverage(hrHistRef.current[id] || [], wallNow) ?? r.slot.live.heartRate ?? null;
        smoothRef.current[id] = { power, hr };
      });
      if (wallNow - hudSmoothAtRef.current > 180) {
        hudSmoothAtRef.current = wallNow;
        setSmoothHud({ ...smoothRef.current });
      }

      const ownDistanceM = focusDistanceM;
      const gaps = riderStates.map((r) => Math.abs((r.slot.routeDistanceM || 0) - ownDistanceM));
      const maxGap = gaps.length ? Math.max(...gaps) : 0;
      const laneBounds = velodrome ? { min: 0.36, max: 0.64 } : visibleLaneBounds(w);

      const plates: { x: number; y: number; name: string; color: string }[] = [];
      const smoothBand: Record<string, Band> = {};
      const placed = riderStates.map((r, i) => {
        const smoothed = smoothRef.current[r.slot.kidId];
        const actual = r.guideMode === 'power' ? smoothed?.power : smoothed?.hr;
        const target = r.guideMode === 'power' ? r.targetWatt : r.targetHr;
        const band = compareToTarget(actual, target, r.guideMode);
        smoothBand[r.slot.kidId] = band;
        const deltaM = (r.slot.routeDistanceM || 0) - ownDistanceM;
        const laneT = n <= 1 ? 0.5 : i / (n - 1);
        const scale = 0.92 + laneT * 0.12;
        const wheelBounds = freeride && !velodrome ? laneBoundsForWheelEdge(w, scale) : laneBounds;
        const rawTargetX = velodrome
          ? 0.5 + ((n - 1) / 2 - i) * 0.045
          : freeride
            ? laneXFromRelativeGap(deltaM, maxGap, wheelBounds.min, wheelBounds.max)
            : laneXFromZone(band, i, n);
        const targetX = clampLaneX(rawTargetX, wheelBounds.min, wheelBounds.max);
        const motion = laneMotionRef.current[r.slot.kidId] || { x: laneXRef.current[r.slot.kidId] ?? 0.5, v: 0 };
        const stepped = running ? stepLaneMotion(motion, targetX, dt) : motion;
        const nextX = clampLaneX(stepped.x, wheelBounds.min, wheelBounds.max);
        const nextMotion = nextX === stepped.x
          ? stepped
          : { x: nextX, v: nextX <= wheelBounds.min ? Math.max(0, stepped.v) : Math.min(0, stepped.v) };
        laneMotionRef.current[r.slot.kidId] = nextMotion;
        laneXRef.current[r.slot.kidId] = nextMotion.x;

        const x = w * nextMotion.x;
        const yOff = (laneT - 0.5) * roadH * 0.7;
        const y = roadYAt(x) + yOff;
        const bob = running ? Math.sin(scroll * 0.11 + i * 1.7) * 1.6 : 0;
        return { r, i, band, deltaM, laneT, scale, x, y, bob };
      });

      // A képernyő aljához közelebbi bringás kerül felülre.
      placed.sort((a, b) => a.y - b.y);
      placed.forEach(({ r, i, deltaM, laneT, scale, x, y, bob }) => {
        const kit = kitForRider(r.slot.avatarLook, r.slot.kitIndex ?? i);
        const targetTilt = velodrome ? 0.07 : riderTiltRad(grade);
        const prevTilt = tiltRef.current[r.slot.kidId] ?? targetTilt;
        const tilt = running
          ? prevTilt + (targetTilt - prevTilt) * Math.min(1, dt * 3.2)
          : prevTilt;
        tiltRef.current[r.slot.kidId] = tilt;

        drawContactShadow(ctx, x, y + 8, 54 + (1 - laneT) * 8);
        drawCyclist3d(ctx, rider3d, x, y + bob, kit, crankRef.current + i * 0.9, scale, tilt);

        const gapLabel = freeride && Math.abs(deltaM) >= 8
          ? ` ${deltaM > 0 ? '+' : '−'}${formatGapM(Math.abs(deltaM)).replace('−', '')}`
          : '';
        plates.push({ x, y: y - 128, name: `${r.slot.kidName.slice(0, 12)}${gapLabel}`, color: r.color });
      });

      drawCourseForeground(course, courseDesign);
      plates.forEach((p) => drawNamePlate(ctx, p.x, p.y, p.name, p.color));

      // Coach bubbles only for off-pace riders, offset so they don't overlap HUD
      if (!freeride) riderStates.forEach((r, i) => {
        const band = smoothBand[r.slot.kidId] || r.band;
        const smoothed = smoothRef.current[r.slot.kidId];
        const actual = r.guideMode === 'power' ? smoothed?.power : smoothed?.hr;
        const target = r.guideMode === 'power' ? r.targetWatt : r.targetHr;
        const bubble = coachBubble(r.slot.kidName, band, r.guideMode);
        if (!bubble || actual == null || target == null) return;
        const x = w * (laneXRef.current[r.slot.kidId] ?? 0.5);
        const laneT = n <= 1 ? 0.5 : i / (n - 1);
        const yOff = (laneT - 0.5) * roadH * 0.7;
        const y = roadYAt(x) + yOff;
        drawCoachChip(ctx, x, y - 134 - (i % 3) * 14, band === 'low' ? '↑ nyomj' : '↓ lassíts', band);
      });

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [open, running, grade, riderStates, rider3dReady, route, freeride, focusDistanceM, focusSlot?.routeSpeedKmh, courseDesign]);

  const toggleFs = async () => {
    const el = rootRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFs(true);
      } else {
        await document.exitFullscreen();
        setIsFs(false);
      }
    } catch { /* */ }
  };

  useEffect(() => {
    const onFs = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => { void toggleFs(); }, 100);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const bandLabel = (b: Band) => (b === 'low' ? 'Lassú' : b === 'high' ? 'Gyors' : 'Jó zóna');

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[120] bg-[#0a1628] text-white"
      style={{ fontFamily: 'Nunito, sans-serif' }}
    >
      <div className="relative h-full">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

        <div className="absolute inset-x-2 top-2 z-10 flex flex-col gap-2 sm:contents">
        {/* Top-left: compact workout progress */}
        <div className="max-h-[32vh] w-full overflow-y-auto rounded-[18px] border-[3px] border-black bg-[#fffdf8] text-[11px] text-[#161616] shadow-[4px_4px_0_#161616] sm:absolute sm:top-3 sm:left-3 sm:max-h-none sm:w-[min(280px,46vw)] sm:overflow-hidden sm:text-[12px]">
          <div className="border-b-[3px] border-black px-3 py-2">
            <div className="truncate text-sm font-black uppercase tracking-wide">
              {route ? route.name : (workoutPlan?.name || 'Szabad edzés')}
            </div>
            {route && (
              <div className="mt-1 font-bold">
                {veloEvent ? veloEvent.name : rideMode === 'freeride' ? 'Freeride' : (workoutPlan?.name || 'ERG')}
                {' · '}
                {formatKm(packDistanceM)} / {formatKm(route.distanceM)}
              </div>
            )}
            <div className="mt-2 h-4 overflow-hidden rounded-full border-[3px] border-black bg-white">
              <div
                className="h-full bg-[#f6c945]"
                style={{
                  width: `${route
                    ? Math.min(100, (packDistanceM / route.distanceM) * 100)
                    : workoutPlan?.totalDurationSec
                      ? Math.min(100, (elapsedSec / workoutPlan.totalDurationSec) * 100)
                      : 0}%`,
                }}
              />
            </div>
            <div className="mt-1 flex justify-between font-bold tabular-nums">
              <span>{gradeLabel(grade)}{route && surfaceLabel(route, packDistanceM) ? ` · ${surfaceLabel(route, packDistanceM)}` : ''}</span>
              <span>eltelt {veloEvent?.standingStart ? formatRaceTime(shownRaceSec) : formatMmSs(elapsedSec)}</span>
            </div>
            {workoutPlan && !freeride && (
              <div className="mt-0.5 font-bold tabular-nums">
                hátra {formatMmSs(Math.max(0, workoutPlan.totalDurationSec - elapsedSec))}
                {at ? ` · ${at.step.name} még ${formatMmSs(at.stepRemaining)}` : ''}
              </div>
            )}
          </div>
          {route && (
            <div className="bg-[#d7eef6] px-2 pt-2 max-sm:hidden">
              <RouteProfile
                route={route}
                flat={flatCourse}
                height={54}
                markers={slots.map((s, i) => ({
                  id: s.kidId,
                  label: s.kidName,
                  distanceM: s.routeDistanceM || 0,
                  color: kitForRider(s.avatarLook, s.kitIndex ?? i).accent || RIDER_COLORS[i % RIDER_COLORS.length],
                }))}
              />
            </div>
          )}
          {workoutPlan && !freeride && (
            <div className="px-2 pt-2 max-sm:hidden">
              <WorkoutProfile plan={workoutPlan} height={48} progressSec={elapsedSec} />
            </div>
          )}
          <div className="max-h-[28vh] overflow-y-auto max-sm:max-h-[16vh]">
            {veloEvent?.id === 'sprint40' && (
              <div className="px-3 py-2">
                <div className="text-[10px] font-black uppercase">Sprint köridők</div>
                <div className="mt-1 space-y-0.5 text-xs font-bold tabular-nums">
                  {leadSprints.length === 0 && <div>Az első gyors kör után jön a köridő.</div>}
                  {leadSprints.map((lap) => (
                    <div key={lap.index} className="flex justify-between gap-2">
                      <span>{lap.index}. gyors kör</span>
                      <span>{lap.timeSec == null ? formatRaceTime(Math.max(0, raceSec - lap.startSec)) : formatRaceTime(lap.timeSec)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {veloEvent?.id === 'crit20' && (
              <div className="px-3 py-2">
                <div className="text-[10px] font-black uppercase">Pontszám</div>
                <div className="mt-1 space-y-0.5 text-xs font-bold">
                  {critTable.map((row, index) => (
                    <div key={row.id} className="flex justify-between gap-2">
                      <span>{index + 1}. {row.name}</span>
                      <span>{row.points} p</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {veloEvent?.id !== 'sprint40' && veloEvent?.id !== 'crit20' && !timeline.length && (
              <div className="px-3 py-2 font-bold">{freeride ? 'Szabad menet' : 'Nincs feltöltött lépés'}</div>
            )}
            {veloEvent?.id !== 'sprint40' && veloEvent?.id !== 'crit20' && timeline.map((row) => {
              const fill = row.done
                ? 1
                : row.current && at
                  ? Math.min(1, at.stepElapsed / Math.max(1, row.step.durationSec))
                  : 0;
              return (
              <div
                key={row.step.id}
                ref={row.current ? currentStepRef : undefined}
                className={`relative flex items-center gap-2 border-b-2 border-black/15 px-3 py-1 ${
                  row.current ? 'font-black' : 'font-bold'
                }`}
                style={{ borderLeft: `4px solid ${row.color}` }}
              >
                <span
                  className="absolute inset-y-0 left-0 bg-[#f6c945]/70"
                  style={{ width: `${fill * 100}%` }}
                />
                <span className="relative w-3 shrink-0 text-[10px]">{row.done ? '✓' : row.current ? '▶' : ''}</span>
                <span className="relative flex-1 truncate">
                  {formatMmSs(row.step.durationSec)}{' '}
                  {row.pct != null ? `@ ${Math.round(row.pct * 100)}%` : row.step.name}
                </span>
                {row.current && at && (
                  <span className="relative tabular-nums text-[10px]">még {formatMmSs(at.stepRemaining)}</span>
                )}
              </div>
              );
            })}
          </div>
        </div>

        {/* Top-right controls */}
        <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5 sm:absolute sm:top-3 sm:right-3">
          <div className="rounded-[14px] border-[3px] border-black bg-[#f6c945] px-2.5 py-1.5 text-sm font-black tabular-nums text-[#161616] shadow-[3px_3px_0_#161616]">
            {veloEvent?.standingStart ? formatRaceTime(shownRaceSec) : formatMmSs(elapsedSec)}
          </div>
          {running ? (
            <button type="button" onClick={onPause} className="rounded-[12px] border-[3px] border-black bg-white p-2 text-[#161616] shadow-[3px_3px_0_#161616]" title="Pause">
              <Pause className="w-4 h-4" />
            </button>
          ) : (
            <button type="button" onClick={onResume} className="rounded-[12px] border-[3px] border-black bg-[#3ec6b0] p-2 text-[#161616] shadow-[3px_3px_0_#161616]" title="Play">
              <Play className="w-4 h-4" />
            </button>
          )}
          <button type="button" onClick={onStop} className="rounded-[12px] border-[3px] border-black bg-[#f07167] p-2 text-white shadow-[3px_3px_0_#161616]" title="Stop">
            <Square className="w-4 h-4" />
          </button>
          <button type="button" onClick={toggleFs} className="rounded-[12px] border-[3px] border-black bg-white p-2 text-[#161616] shadow-[3px_3px_0_#161616]" title="Fullscreen">
            {isFs ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button type="button" onClick={onClose} className="rounded-[12px] border-[3px] border-black bg-white p-2 text-[#161616] shadow-[3px_3px_0_#161616]" title="Bezárás">
            <X className="w-4 h-4" />
          </button>
          {onSkipStep && (
            <button type="button" onClick={onSkipStep} className="rounded-[12px] border-[3px] border-black bg-white px-2 py-1 text-[11px] font-black text-[#161616] shadow-[3px_3px_0_#161616]">
              Szakasz
            </button>
          )}
          {onWattBias && (
            <>
              <button type="button" onClick={() => onWattBias(-5)} className="rounded-[12px] border-[3px] border-black bg-white px-2 py-1 text-[11px] font-black text-[#161616] shadow-[3px_3px_0_#161616]">−5 W</button>
              <span className="rounded-[12px] border-[3px] border-black bg-[#fffdf8] px-2 py-1 text-[11px] font-black text-[#161616]">{wattBias > 0 ? `+${wattBias}` : wattBias} W</span>
              <button type="button" onClick={() => onWattBias(5)} className="rounded-[12px] border-[3px] border-black bg-white px-2 py-1 text-[11px] font-black text-[#161616] shadow-[3px_3px_0_#161616]">+5 W</button>
            </>
          )}
        </div>

        {/* Rider HUD a tetején, minden pályán */}
        <div className="pointer-events-none z-20 flex justify-center px-0 sm:absolute sm:inset-x-0 sm:top-3 sm:px-3">
          <div className="pointer-events-auto flex max-w-[min(560px,96vw)] gap-2 overflow-x-auto">
            {riderStates.map((r) => {
              const smoothed = smoothHud[r.slot.kidId];
              const watts = smoothed?.power ?? r.slot.live.power;
              const hr = smoothed?.hr ?? r.slot.live.heartRate;
              const gapM = (r.slot.routeDistanceM || 0) - focusDistanceM;
              const actual = r.guideMode === 'power' ? watts : hr;
              const target = r.guideMode === 'power' ? r.targetWatt : r.targetHr;
              const band = compareToTarget(actual, target, r.guideMode);
              const cardBg = freeride
                ? '#f6c945'
                : band === 'low' ? '#f07167' : band === 'high' ? '#f6c945' : '#3ec6b0';
              const cardInk = '#161616';
              return (
              <div
                key={r.slot.kidId}
                className="w-[min(300px,86vw)] shrink-0 rounded-[16px] border-[3px] border-black px-3 py-2 shadow-[3px_3px_0_#161616] sm:w-[280px]"
                style={{ background: cardBg, color: cardInk }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-black uppercase">{r.slot.kidName}</span>
                  {freeride ? (
                    <span className="shrink-0 text-xs font-bold tabular-nums">
                      {Math.abs(gapM) < 8 ? 'együtt' : `${gapM > 0 ? '+' : '−'}${Math.abs(gapM) < 1000 ? `${Math.round(Math.abs(gapM))} m` : `${(Math.abs(gapM) / 1000).toFixed(2)} km`}`}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border-2 border-black bg-white px-1.5 py-0.5 text-[10px] font-black uppercase text-[#161616]">
                      {bandLabel(band)}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-end justify-between gap-3">
                  <div>
                    <div className="text-2xl font-black tabular-nums leading-none">{watts != null ? Math.round(watts) : '—'}<span className="ml-1 text-xs font-black">W</span></div>
                    <div className="mt-1 text-xs font-bold tabular-nums">
                      {freeride
                        ? `${(r.slot.routeSpeedKmh || 0).toFixed(1)} km/h`
                        : `cél ${r.targetWatt ?? '—'} W`}
                    </div>
                  </div>
                  <div className="text-right text-sm font-black tabular-nums">
                    {hr != null ? Math.round(hr) : '—'} <span className="text-xs">bpm</span>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
        </div>

        {/* Top-center: elevation / zone strip (non-overlapping) */}
        {!freeride && (
        <div className="absolute top-[6.6rem] left-1/2 hidden -translate-x-1/2 items-center gap-1.5 pointer-events-none sm:flex">
          {(['low', 'ok', 'high'] as Band[]).map((b) => (
            <span
              key={b}
              className="rounded-full border-[3px] border-black px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-[#161616] shadow-[2px_2px_0_#161616]"
              style={{ background: b === 'low' ? '#f07167' : b === 'high' ? '#f6c945' : '#3ec6b0' }}
            >
              {bandLabel(b)}
            </span>
          ))}
        </div>
        )}

        {veloEvent?.standingStart && (
          <div className="absolute top-[6.7rem] left-1/2 z-10 w-[min(240px,42vw)] -translate-x-1/2 rounded-[18px] border-[3px] border-black bg-[#fffdf8] px-3 py-2 text-[#161616] shadow-[4px_4px_0_#161616] max-sm:top-[38vh] max-sm:w-[min(200px,56vw)]">
            <div className="text-[10px] font-black uppercase">Részidők</div>
            <div className="mt-1 max-h-[22vh] overflow-y-auto text-xs font-bold tabular-nums">
              {leadSplits.length === 0 && <div>Az első kör után jön a részidő.</div>}
              {leadSplits.map((split) => (
                <div key={split.distanceM} className="flex justify-between gap-2">
                  <span>{split.km ? `${split.distanceM / 1000} km` : `${split.distanceM} m`}</span>
                  <span>{formatRaceTime(split.timeSec)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {sprintCue && (
          <div className={`absolute top-[6.7rem] left-1/2 z-10 w-[min(320px,70vw)] -translate-x-1/2 rounded-[18px] border-[3px] border-black px-3 py-2 text-center text-[#161616] shadow-[4px_4px_0_#161616] max-sm:top-[38vh] max-sm:w-[min(240px,78vw)] ${sprintCue.active ? 'bg-[#f07167] text-white' : 'bg-[#f6c945]'}`}>
            <div className="text-sm font-black uppercase">
              {sprintCue.active ? 'Sprint! Gyors kör' : 'Következő gyors kör'}
            </div>
            <div className="text-xs font-bold">
              {sprintCue.active
                ? `${sprintCue.sprintIndex}/${sprintCue.sprintCount} · még ${Math.round(sprintCue.remainingM)} m`
                : `${sprintCue.sprintIndex}/${sprintCue.sprintCount} · ${Math.round(sprintCue.remainingM)} m múlva`}
            </div>
          </div>
        )}

        {veloEvent?.id === 'crit20' && (
          <div className="absolute top-[6.7rem] left-1/2 z-10 w-[min(260px,46vw)] -translate-x-1/2 rounded-[18px] border-[3px] border-black bg-[#fffdf8] px-3 py-2 text-[#161616] shadow-[4px_4px_0_#161616] max-sm:top-[38vh] max-sm:w-[min(220px,70vw)]">
            <div className="text-[10px] font-black uppercase">
              {critNext ? `Következő cél: ${(critNext / 1000).toFixed(0)}. km` : 'Cél'}
            </div>
            <div className="mt-1 space-y-0.5 text-xs font-bold">
              {critTable.map((row, index) => (
                <div key={row.id} className="flex justify-between gap-2">
                  <span>{index + 1}. {row.name}</span>
                  <span>{row.points} p</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {startCountdown && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/35">
            <div className="rounded-[22px] border-[3px] border-black bg-[#f6c945] px-8 py-5 text-center text-[#161616] shadow-[6px_6px_0_#161616]">
              <div className="text-sm font-black uppercase">Indulásig</div>
              <div className="nb-title text-5xl sm:text-6xl">{startCountdown}</div>
            </div>
          </div>
        )}

        {veloCountdown != null && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/35">
            <div className="rounded-[22px] border-[3px] border-black bg-[#f6c945] px-8 py-5 text-center text-[#161616] shadow-[6px_6px_0_#161616]">
              <div className="text-sm font-black uppercase">Állórajt</div>
              <div className="nb-title text-6xl">{veloCountdown}</div>
            </div>
          </div>
        )}

        {veloFinished && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 p-4">
            <div className="w-[min(420px,92vw)] rounded-[22px] border-[3px] border-black bg-[#fffdf8] p-4 text-[#161616] shadow-[6px_6px_0_#161616]">
              <div className="nb-title text-3xl">Eredmény</div>
              <div className="mt-1 text-sm font-bold">{veloEvent?.name}</div>
              {veloEvent?.standingStart && (
                <div className="mt-3 space-y-1 text-sm font-bold tabular-nums">
                  <div className="text-2xl font-black">{formatRaceTime(leadSplits[leadSplits.length - 1]?.timeSec ?? raceSec)}</div>
                  {leadSplits.map((split) => (
                    <div key={split.distanceM} className="flex justify-between">
                      <span>{split.distanceM} m</span>
                      <span>{formatRaceTime(split.timeSec)}</span>
                    </div>
                  ))}
                </div>
              )}
              {veloEvent?.id === 'crit20' && (
                <div className="mt-3 space-y-1 text-sm font-bold">
                  {critTable.map((row, index) => (
                    <div key={row.id} className="flex justify-between">
                      <span>{index + 1}. {row.name}</span>
                      <span>{row.points} pont · {row.wins} győzelem</span>
                    </div>
                  ))}
                </div>
              )}
              {veloEvent?.id === 'sprint40' && (
                <div className="mt-3 space-y-1 text-sm font-bold tabular-nums">
                  <div>A 40 km és a gyors körök megvannak. Idő: {formatMmSs(elapsedSec)}</div>
                  {leadSprints.filter((lap) => lap.timeSec != null).map((lap) => (
                    <div key={lap.index} className="flex justify-between">
                      <span>{lap.index}. gyors kör</span>
                      <span>{formatRaceTime(lap.timeSec || 0)}</span>
                    </div>
                  ))}
                </div>
              )}
              <button type="button" className="nb-btn mt-4" onClick={onStop}>{stopLabel}</button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

/* ─── Layered cell-shaded scene ─── */

function strokeFill(
  ctx: CanvasRenderingContext2D,
  fill: string,
  stroke = '#1a2332',
  lineWidth = 2.5
) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/** Zónasávok az út fölött: halvány színezés és sávelválasztók. */
function drawLaneOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  roadYAt: (x: number) => number,
  roadH: number
) {
  const zones = [
    { t0: 0, t1: 1 / 3, c: 'rgba(184,64,47,0.13)' },
    { t0: 1 / 3, t1: 2 / 3, c: 'rgba(95,140,80,0.14)' },
    { t0: 2 / 3, t1: 1, c: 'rgba(223,182,72,0.14)' },
  ];
  for (const z of zones) {
    const x0 = w * z.t0;
    const x1 = w * z.t1;
    ctx.fillStyle = z.c;
    ctx.beginPath();
    ctx.moveTo(x0, roadYAt(x0) - roadH * 0.5);
    ctx.lineTo(x1, roadYAt(x1) - roadH * 0.5);
    ctx.lineTo(x1, roadYAt(x1) + roadH * 0.5);
    ctx.lineTo(x0, roadYAt(x0) + roadH * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(239,228,196,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  for (const t of [1 / 3, 2 / 3]) {
    const x = w * t;
    ctx.beginPath();
    ctx.moveTo(x, roadYAt(x) - roadH * 0.48);
    ctx.lineTo(x, roadYAt(x) + roadH * 0.48);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawSpeedWind(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  roadYAt: (x: number) => number,
  roadH: number,
  speed: number,
  scroll: number
) {
  if (speed < 0.5) return;
  const alpha = Math.min(0.35, speed * 0.04);
  ctx.strokeStyle = `rgba(239,228,196,${alpha})`;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) {
    const yBase = roadYAt(w * 0.5) + ((i / 9) - 0.5) * roadH * 0.85;
    const len = 18 + (i % 3) * 10;
    const x = ((i * 97 - scroll * 2.2) % (w + 80)) + 20;
    ctx.beginPath();
    ctx.moveTo(x, yBase);
    ctx.lineTo(x + len, yBase - 1);
    ctx.stroke();
  }
}

function drawContactShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(42,29,20,0.32)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawNamePlate(ctx: CanvasRenderingContext2D, x: number, y: number, name: string, color: string) {
  ctx.save();
  ctx.font = '600 11px system-ui, sans-serif';
  const tw = ctx.measureText(name).width;
  const bw = tw + 16;
  const bh = 18;
  const bx = x - bw / 2;
  const by = y - bh;
  ctx.beginPath();
  roundRect(ctx, bx, by, bw, bh, 4);
  strokeFill(ctx, 'rgba(42,29,20,0.86)', color, 1.5);
  ctx.fillStyle = '#efe4c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, x, by + bh / 2 + 0.5);
  ctx.restore();
}

function drawCoachChip(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, band: Band) {
  ctx.save();
  ctx.font = '600 10px system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  const bw = tw + 12;
  const bh = 16;
  const fill = band === 'low' ? '#be123c' : '#b45309';
  ctx.beginPath();
  roundRect(ctx, x - bw / 2, y - bh, bw, bh, 4);
  strokeFill(ctx, fill, '#0f172a', 1.5);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - bh / 2);
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawCyclist3d(
  ctx: CanvasRenderingContext2D,
  rider3d: RiderRenderer | null,
  x: number,
  y: number,
  kit: RiderKit,
  crankAngle: number,
  scale: number,
  tilt = 0
) {
  const drawW = 186 * scale;
  const drawH = drawW * (220 / 280);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  if (rider3d) {
    const bmp = rider3d.render(kit, crankAngle);
    ctx.drawImage(bmp, -drawW / 2, -drawH + 18, drawW, drawH);
  } else {
    drawFallbackCyclist(ctx, kit.accent, scale);
  }
  ctx.restore();
}

function drawFallbackCyclist(ctx: CanvasRenderingContext2D, accent: string, scale: number) {
  const s = 3.8 * scale;
  // Wheels
  ctx.beginPath();
  ctx.arc(-6 * s, 0, 3.4 * s, 0, Math.PI * 2);
  strokeFill(ctx, '#1e293b', '#0f172a', 1.5);
  ctx.beginPath();
  ctx.arc(5.5 * s, 0, 3.4 * s, 0, Math.PI * 2);
  strokeFill(ctx, '#1e293b', '#0f172a', 1.5);
  // Frame
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = s * 0.9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-6 * s, 0);
  ctx.lineTo(-1 * s, -4.2 * s);
  ctx.lineTo(4 * s, -3.2 * s);
  ctx.lineTo(5.5 * s, 0);
  ctx.moveTo(-1 * s, -4.2 * s);
  ctx.lineTo(1.5 * s, -1.5 * s);
  ctx.lineTo(-6 * s, 0);
  ctx.stroke();
  // Body
  ctx.beginPath();
  ctx.rect(-3.2 * s, -7.2 * s, 5.2 * s, 4.2 * s);
  strokeFill(ctx, accent, '#0f172a', 1.5);
  ctx.beginPath();
  ctx.rect(-2.2 * s, -3.2 * s, 3.2 * s, 2.8 * s);
  strokeFill(ctx, accent, '#0f172a', 1.5);
  // Head
  ctx.beginPath();
  ctx.arc(-0.5 * s, -9.2 * s, 2.1 * s, 0, Math.PI * 2);
  strokeFill(ctx, '#f0c8a0', '#0f172a', 1.5);
}
