import React, { useEffect, useMemo, useState } from 'react';
import { Upload, Trash2 } from 'lucide-react';
import type { GroupKid } from '../../types/groupTraining';
import type { WorkoutPlan } from '../../utils/parsers/tpWorkoutParser';
import { parseTpWorkoutFile } from '../../utils/parsers/tpWorkoutParser';
import { fitFileNeedsReferenceFtp, parseFitFileAsWorkout } from '../../utils/parsers/fitWorkoutParser';
import { cyclocrossWorkoutById, loadCyclocrossWorkouts, type CyclocrossWorkout } from '../../utils/cyclocrossWorkouts';
import { formatKm, gradeAt, type GpxRoute } from '../../utils/parsers/gpxRouteParser';
import {
  BUILTIN_WORKOUT,
  hideRoute,
  importGpxFile,
  listHiddenRouteIds,
  isBuiltinRouteId,
  listUploadedRoutes,
  loadBuiltinRoutes,
} from '../../services/groupRouteLibraryService';
import { deleteLibraryWorkout, listLibraryWorkouts, saveLibraryWorkout, type LibraryWorkout } from '../../services/groupWorkoutLibraryService';
import { STARTER_WORKOUTS } from '../../utils/starterWorkouts';
import { resolveFtp } from '../../utils/groupZones';
import { inferRouteWorld, withRouteWorld, velodromeEventRoute, workoutWorldRoute, worldProfileRoute } from '../../utils/worldRoute';
import { VELODROME_EVENTS, type VelodromeEventId } from '../../utils/velodromeEvents';
import { routeSurfaceLegend } from '../../utils/routeSurface';
import { RouteProfile } from './RouteProfile';
import { WorkoutProfile } from './WorkoutProfile';
import { formatMmSs } from '../../utils/groupGameMetrics';
import { COURSE_DESIGNS, courseIsFlat, readCourseDesign, saveCourseDesign, type CourseDesignId } from './courseDesigns';
import { CoursePreview } from './CoursePreview';

export type RouteRideMode = 'freeride' | 'workout';
type SessionKind = 'freeride' | 'workout';

function routeMeta(route: GpxRoute): { label: string; stars: number } {
  const km = Math.max(0.1, route.distanceM / 1000);
  const gainPerKm = route.elevationGainM / km;
  const stars = Math.max(1, Math.min(5, Math.round(gainPerKm / 5) || 1));
  const world = COURSE_DESIGNS.find((item) => item.id === inferRouteWorld(route));
  return { label: world?.terrain || 'Pálya', stars };
}

export const RouteWorkoutTab: React.FC<{
  kids: GroupKid[];
  selectedKidIds: string[];
  onToggleKid: (id: string) => void;
  referenceFtp: number;
  onReferenceFtp: (ftp: number) => void;
  onStart: (route: GpxRoute, mode: RouteRideMode, plan: WorkoutPlan | null, design: CourseDesignId) => void;
  initialKind?: SessionKind;
  libraryMode?: boolean;
  canManageRoutes?: boolean;
  solo?: boolean;
}> = ({
  kids,
  selectedKidIds,
  referenceFtp,
  onReferenceFtp,
  onStart,
  initialKind = 'freeride',
  libraryMode = false,
  canManageRoutes = false,
  solo = false,
}) => {
  const [routes, setRoutes] = useState<GpxRoute[]>([]);
  const [routeId, setRouteId] = useState<string>('');
  const [kind, setKind] = useState<SessionKind>(initialKind === 'workout' ? 'workout' : 'freeride');
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [library, setLibrary] = useState<LibraryWorkout[]>([]);
  const [fitBuffer, setFitBuffer] = useState<ArrayBuffer | null>(null);
  const [fitName, setFitName] = useState<string>('');
  const [needsReference, setNeedsReference] = useState(false);
  const [design, setDesign] = useState<CourseDesignId>(() => readCourseDesign());
  const [uploadWorld, setUploadWorld] = useState<CourseDesignId>(() => readCourseDesign());
  const [routesReady, setRoutesReady] = useState(false);
  const [veloEvent, setVeloEvent] = useState<VelodromeEventId>('loop8');
  const [cycloWorkouts, setCycloWorkouts] = useState<CyclocrossWorkout[]>([]);
  const [cycloWorkoutId, setCycloWorkoutId] = useState<string | null>(null);
  const [cycloError, setCycloError] = useState<string | null>(null);

  const worldRoutes = useMemo(() => {
    const matched = routes
      .map((route) => withRouteWorld(route, route.world))
      .filter((route) => inferRouteWorld(route) === design);
    if (matched.length) return matched;
    if (!routesReady) return [];
    return [worldProfileRoute(design)];
  }, [routes, design, routesReady]);

  const selectedRoute = worldRoutes.find((route) => route.id === routeId) || worldRoutes[0] || null;
  const selectedCycloWorkout = design === 'cyclocross' ? cyclocrossWorkoutById(cycloWorkouts, cycloWorkoutId) : null;
  const activePlan = selectedCycloWorkout?.plan || plan;
  const ergRoute = activePlan ? workoutWorldRoute(design, activePlan) : worldProfileRoute(design);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadBuiltinRoutes(), listUploadedRoutes(), listLibraryWorkouts()])
      .then(([builtins, uploaded, lib]) => {
        if (cancelled) return;
        const hidden = new Set(listHiddenRouteIds());
        const builtinIds = new Set(builtins.map((route) => route.id));
        const all = [...builtins, ...uploaded.filter((route) => !builtinIds.has(route.id))]
          .filter((route) => !hidden.has(route.id))
          .map((route) => withRouteWorld(route, route.world));
        setRoutes(all);
        setLibrary(lib);
        setRoutesReady(true);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setRouteError(err.message || 'Útvonal betöltési hiba');
          setRoutesReady(true);
        }
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadCyclocrossWorkouts()
      .then((items) => {
        if (!cancelled) {
          setCycloWorkouts(items);
          setCycloError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setCycloError(err.message || 'Cyclocross edzés betöltési hiba');
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    setRouteId((prev) => (worldRoutes.some((route) => route.id === prev) ? prev : worldRoutes[0]?.id || ''));
  }, [worldRoutes]);

  useEffect(() => {
    if (design !== 'cyclocross') setCycloWorkoutId(null);
  }, [design]);

  const applyFit = (buffer: ArrayBuffer, fileName: string, ftp: number) => {
    const absolute = fitFileNeedsReferenceFtp(buffer);
    setNeedsReference(absolute);
    setFitBuffer(buffer);
    setFitName(fileName);
    const next = parseFitFileAsWorkout(buffer, fileName, ftp);
    setPlan(next);
    setPlanError(null);
    setKind('workout');
    void saveLibraryWorkout(next).then(() => listLibraryWorkouts()).then(setLibrary);
  };

  useEffect(() => {
    if (!fitBuffer) return;
    try {
      setPlan(parseFitFileAsWorkout(fitBuffer, fitName, referenceFtp));
    } catch (err: any) {
      setPlanError(err?.message || 'FIT újraszámolási hiba');
    }
  }, [referenceFtp, fitBuffer, fitName]);

  const onGpx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const route = await importGpxFile(file, uploadWorld);
      setRoutes((prev) => [route, ...prev.filter((item) => item.id !== route.id && item.sourceFileName !== route.sourceFileName)]);
      setDesign(uploadWorld);
      saveCourseDesign(uploadWorld);
      setRouteId(route.id);
      setRouteError(null);
    } catch (err: any) {
      setRouteError(err?.message || 'GPX beolvasási hiba');
    }
  };

  const onWorkout = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.fit')) {
        setCycloWorkoutId(null);
        applyFit(await file.arrayBuffer(), file.name, referenceFtp);
        return;
      }
      setFitBuffer(null);
      setNeedsReference(false);
      setCycloWorkoutId(null);
      const next = await parseTpWorkoutFile(file, referenceFtp);
      setPlan(next);
      setPlanError(null);
      setKind('workout');
      void saveLibraryWorkout(next).then(() => listLibraryWorkouts()).then(setLibrary);
    } catch (err: any) {
      setPlan(null);
      setPlanError(err?.message || 'Workout beolvasási hiba');
    }
  };

  const loadSampleWorkout = async () => {
    try {
      const res = await fetch(BUILTIN_WORKOUT.url);
      if (!res.ok) throw new Error('A minta FIT nem tölthető be.');
      setCycloWorkoutId(null);
      applyFit(await res.arrayBuffer(), BUILTIN_WORKOUT.fileName, referenceFtp);
    } catch (err: any) {
      setPlanError(err?.message || 'Minta workout hiba');
    }
  };

  const previewKids = useMemo(
    () => kids.filter((kid) => selectedKidIds.includes(kid.id)),
    [kids, selectedKidIds]
  );

  const firstPowerStep = activePlan?.steps.find((step) => step.powerPct != null) || null;
  const profileRoute = kind === 'workout' || selectedCycloWorkout ? ergRoute : selectedRoute;
  const midGrade = profileRoute ? gradeAt(profileRoute, profileRoute.distanceM * 0.35) : 0;

  const start = () => {
    saveCourseDesign(design);
    if (selectedCycloWorkout) {
      onStart(workoutWorldRoute('cyclocross', selectedCycloWorkout.plan), 'workout', selectedCycloWorkout.plan, 'cyclocross');
      return;
    }
    if (kind === 'freeride') {
      if (design === 'velodrome') {
        onStart(velodromeEventRoute(veloEvent), 'freeride', null, design);
        return;
      }
      if (!selectedRoute) return;
      onStart(selectedRoute, 'freeride', null, design);
      return;
    }
    if (!plan) return;
    onStart(workoutWorldRoute(design, plan), 'workout', plan, design);
  };

  const pickCycloWorkout = (item: CyclocrossWorkout) => {
    setCycloWorkoutId(item.id);
    setFitBuffer(null);
    setNeedsReference(false);
    setPlan(item.plan);
    setPlanError(null);
  };

  const cycloWorkoutCards = design === 'cyclocross' ? (
    <div className="space-y-2">
      <div className="text-sm font-black uppercase">Cyclocross edzések</div>
      {cycloError && <p className="font-bold text-[#9f2d2d]">{cycloError}</p>}
      <div className="grid gap-2 md:grid-cols-2">
        {cycloWorkouts.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => pickCycloWorkout(item)}
            className={`nb-card p-4 text-left ${cycloWorkoutId === item.id ? 'ring-[3px] ring-black bg-[#f6c945]' : 'bg-white'}`}
          >
            <div className="nb-title text-xl">{item.plan.name}</div>
            <div className="mt-1 text-sm font-bold">{Math.round(item.plan.totalDurationSec / 60)} perc · ERG</div>
            <div className="mt-1 text-xs font-bold">{item.blurb}</div>
            <div className="mt-2 overflow-hidden rounded-xl border-[3px] border-black bg-white">
              <WorkoutProfile plan={item.plan} height={56} />
            </div>
          </button>
        ))}
      </div>
    </div>
  ) : null;

  const worldPicker = (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-sm font-black uppercase">Világ</div>
        <a className="nb-btn nb-btn-ghost text-xs" href="/?szerkeszto=1">Pályaszerkesztő</a>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {COURSE_DESIGNS.map((item, index) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={design === item.id}
            className={`nb-card overflow-hidden p-0 text-left ${design === item.id ? 'ring-[3px] ring-black' : ''}`}
            onClick={() => {
              setDesign(item.id);
              setUploadWorld(item.id);
              saveCourseDesign(item.id);
            }}
          >
            <div className="relative h-24 bg-[#ead6a0] sm:h-36">
              <CoursePreview design={item.id} scroll={220 + index * 180} />
            </div>
            <div className={`px-2 py-1.5 text-center ${design === item.id ? 'bg-[#f6c945]' : 'bg-white'}`}>
              <div className="text-xs font-black uppercase">{item.label}</div>
              <div className="text-[11px] font-bold">{item.terrain}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  const canDeleteRoute = (route: GpxRoute) => (
    canManageRoutes && !route.id.startsWith('world-') && !isBuiltinRouteId(route.id)
  );

  const deleteRoute = (route: GpxRoute) => {
    if (!confirm(`Törlöd az útvonalat: ${route.name}?`)) return;
    void hideRoute(route.id);
    setRoutes((prev) => prev.filter((item) => item.id !== route.id));
    if (routeId === route.id) setRouteId('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <h1 className="nb-title text-3xl sm:text-4xl">{libraryMode ? 'Pályák' : 'Edzés indítása'}</h1>
        {canManageRoutes && (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <select className="nb-select sm:w-auto" value={uploadWorld} onChange={(e) => setUploadWorld(e.target.value as CourseDesignId)}>
              {COURSE_DESIGNS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <label className="nb-btn nb-btn-ghost cursor-pointer text-xs">
              <Upload className="h-4 w-4" />
              GPX feltöltése
              <input type="file" accept=".gpx,application/gpx+xml" className="hidden" onChange={onGpx} />
            </label>
          </div>
        )}
      </div>
      {libraryMode && (
        <p className="text-sm font-bold">Válassz pályát és edzéstípust. Innen a saját meneted is elindítható.</p>
      )}
      {worldPicker}
      {routeError && <p className="font-bold text-[#9f2d2d]">{routeError}</p>}

      <div className="nb-card space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`nb-chip ${kind === 'freeride' && !selectedCycloWorkout ? 'on' : ''}`} onClick={() => { setKind('freeride'); setCycloWorkoutId(null); }}>Freeride</button>
          <button type="button" className={`nb-chip ${kind === 'workout' || selectedCycloWorkout ? 'on' : ''}`} onClick={() => setKind('workout')}>ERG edzés</button>
          {(kind === 'workout' || design === 'cyclocross') && (
            <label className="nb-btn nb-btn-ghost cursor-pointer text-xs">
              <Upload className="h-4 w-4" />
              Edzésfájl
              <input type="file" accept=".fit,.erg,.zwo,.json,.xml" className="hidden" onChange={onWorkout} />
            </label>
          )}
        </div>

        {kind === 'freeride' ? (
          <div className="space-y-3">
            {design === 'velodrome' ? (
              <div className="space-y-3">
                <p className="text-sm font-bold">Válaszd ki a velodrom edzést. A sebességet a leadott teljesítmény adja, ha csak pulzusod van, a pulzuszóna. A pálya sík.</p>
                <div className="grid gap-2 md:grid-cols-2">
                  {VELODROME_EVENTS.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => setVeloEvent(event.id)}
                      className={`nb-card p-4 text-left ${veloEvent === event.id ? 'ring-[3px] ring-black bg-[#f6c945]' : 'bg-white'}`}
                    >
                      <div className="nb-title text-xl">{event.name}</div>
                      <div className="mt-1 text-sm font-bold">{formatKm(event.distanceM)}</div>
                      <div className="mt-1 text-xs font-bold">{event.blurb}</div>
                      <div className="mt-2 overflow-hidden rounded-xl border-[3px] border-black bg-white">
                        <RouteProfile route={velodromeEventRoute(event.id)} height={56} flat />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
            <>
            <p className="text-sm font-bold">Szabad menet a választott világ pályáján. A sebességet a leadott teljesítmény és az emelkedő adja. Ha csak pulzusod van, a pulzuszóna.</p>
            {worldRoutes.length > 0 && (
              <div className="grid items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {worldRoutes.map((route) => {
                  const meta = routeMeta(route);
                  const selected = route.id === selectedRoute?.id && !(design === 'cyclocross' && selectedCycloWorkout);
                  return (
                    <button
                      key={route.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => { setRouteId(route.id); setCycloWorkoutId(null); }}
                      className={`nb-card flex h-full flex-col overflow-hidden p-0 text-left ${selected ? 'ring-[3px] ring-black' : ''}`}
                    >
                      <div className="mx-3 mt-3 overflow-hidden rounded-xl border-[3px] border-black bg-white">
                        <RouteProfile route={route} height={72} flat={courseIsFlat(design)} />
                      </div>
                      <div className={`flex min-h-[7.5rem] flex-1 flex-col px-3 py-2 ${selected ? 'bg-[#f6c945]' : 'bg-white'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="nb-title h-[3rem] overflow-hidden text-lg leading-tight">{route.name}</div>
                          {canDeleteRoute(route) && (
                            <span
                              role="button"
                              tabIndex={0}
                              aria-label={`${route.name} törlése`}
                              className="p-1"
                              onClick={(event) => { event.preventDefault(); event.stopPropagation(); deleteRoute(route); }}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  deleteRoute(route);
                                }
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-sm font-bold">{formatKm(route.distanceM)} · {meta.label}</div>
                        <div className="mt-1 text-xs font-bold">Szint: {Math.round(route.elevationGainM)} m · {'★'.repeat(meta.stars)}{'☆'.repeat(5 - meta.stars)}</div>
                        <div className="mt-1 min-h-[1rem] text-xs font-bold">{routeSurfaceLegend(route) || '\u00a0'}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {cycloWorkoutCards}
            {selectedCycloWorkout && (
              <p className="text-sm font-bold">Kiválasztva: {selectedCycloWorkout.plan.name}. Az ERG cél a cyclocross pályán fut.</p>
            )}
            </>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-bold">ERG edzés. A világ terepe a résztáv nehézségéhez igazodik.</p>
            {cycloWorkoutCards}
            <button type="button" onClick={() => void loadSampleWorkout()} className="nb-btn nb-btn-ghost text-xs">
              Minta: {BUILTIN_WORKOUT.name}
            </button>
            <div className="grid gap-2 md:grid-cols-2">
              {STARTER_WORKOUTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nb-card p-4 text-left ${plan?.sourceFileName === item.plan.sourceFileName ? 'ring-[3px] ring-black bg-[#f6c945]' : 'bg-white'}`}
                  onClick={() => {
                    setFitBuffer(null);
                    setNeedsReference(false);
                    setCycloWorkoutId(null);
                    setPlan(item.plan);
                    setKind('workout');
                  }}
                >
                  <div className="nb-title text-xl">{item.plan.name}</div>
                  <div className="mt-1 text-sm font-bold">{Math.round(item.plan.totalDurationSec / 60)} perc · ERG</div>
                  <div className="mt-1 text-xs font-bold">{item.plan.description}</div>
                  <div className="mt-2 overflow-hidden rounded-xl border-[3px] border-black bg-white">
                    <WorkoutProfile plan={item.plan} height={56} />
                  </div>
                </button>
              ))}
            </div>
            {library.length > 0 && (
              <div className="grid gap-2 md:grid-cols-2">
                {library.map((item) => (
                  <div
                    key={item.id}
                    className={`nb-card p-4 ${plan?.sourceFileName === item.plan.sourceFileName && plan?.name === item.plan.name ? 'ring-[3px] ring-black bg-[#f6c945]' : 'bg-white'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFitBuffer(null);
                          setNeedsReference(false);
                          setCycloWorkoutId(null);
                          setPlan(item.plan);
                          setKind('workout');
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="nb-title text-xl">{item.name}</div>
                        <div className="mt-1 text-sm font-bold">{Math.round(item.plan.totalDurationSec / 60)} perc · ERG</div>
                      </button>
                      <button
                        type="button"
                        aria-label={`${item.name} törlése`}
                        className="p-1"
                        onClick={async () => {
                          if (!confirm(`Törlöd az edzést: ${item.name}?`)) return;
                          await deleteLibraryWorkout(item.id);
                          setLibrary(await listLibraryWorkouts());
                          if (plan?.name === item.plan.name && plan?.sourceFileName === item.plan.sourceFileName) setPlan(null);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="mt-2 block w-full overflow-hidden rounded-xl border-[3px] border-black bg-white"
                      onClick={() => {
                        setFitBuffer(null);
                        setNeedsReference(false);
                        setCycloWorkoutId(null);
                        setPlan(item.plan);
                        setKind('workout');
                      }}
                    >
                      <WorkoutProfile plan={item.plan} height={56} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {needsReference && (
              <label className="block text-sm font-bold">
                Referencia FTP
                <input
                  type="number"
                  min={60}
                  max={500}
                  value={referenceFtp}
                  onChange={(e) => onReferenceFtp(Math.max(60, Number(e.target.value) || 200))}
                  className="nb-input mt-1 max-w-[8rem]"
                />
              </label>
            )}
            {planError && <p className="font-bold text-[#9f2d2d]">{planError}</p>}
            {activePlan && (
              <div className="space-y-2">
                <div className="flex justify-between gap-2 text-sm font-bold">
                  <span>{activePlan.name}</span>
                  <span>{formatMmSs(activePlan.totalDurationSec)} · {activePlan.steps.length} lépés</span>
                </div>
                <WorkoutProfile plan={activePlan} height={88} />
                <div className="overflow-hidden rounded-xl border-[3px] border-black bg-white">
                  <RouteProfile route={ergRoute} height={72} flat={courseIsFlat(design)} />
                </div>
                {firstPowerStep && previewKids.length > 0 && (
                  <div className="text-xs font-bold">
                    {previewKids.map((kid) => (
                      <div key={kid.id} className="flex justify-between">
                        <span>{kid.name} · FTP {resolveFtp(kid)}</span>
                        <span>{Math.round(resolveFtp(kid) * (firstPowerStep.powerPct || 0))} W</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        <p className="text-xs font-bold">
          {courseIsFlat(design)
            ? 'A velodrom teljesen sík, a meredekség 0%.'
            : `A pálya közepe felé a meredekség kb. ${midGrade.toFixed(1)}%.`}
        </p>
        {!solo && <p className="text-sm font-bold">{selectedKidIds.length} résztvevő megy a pályán.</p>}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={!selectedKidIds.length || (!selectedCycloWorkout && kind === 'freeride' && design !== 'velodrome' && !selectedRoute) || (!selectedCycloWorkout && kind === 'workout' && !plan)}
          onClick={start}
          className="nb-btn"
        >
          {libraryMode ? 'Saját edzés indítása' : 'Tovább a párosításhoz ✓'}
        </button>
      </div>
    </div>
  );
};
