import React, { useEffect, useMemo, useState } from 'react';
import { UserSession } from '../../types/user';
import { authService } from '../../services/authService';
import { ensureSelfRider, fetchWorkoutsForKid, loadGroupKids, saveSelfRiderMetrics } from '../../services/groupTrainingService';
import type { GroupKid, GroupWorkoutSave } from '../../types/groupTraining';
import { useTranslation } from '../../contexts/I18nContext';
import { RiderAvatar } from '../groupTraining/RiderAvatar';
import {
  JERSEY_STYLES,
  LOOK_COLORS,
  defaultLook,
  parseRiderLook,
  type RiderLook,
} from '../../utils/riderLook';
import { fetchMyCoaches, requestCoach } from '../../services/calendarService';
import { fetchConsent, saveConsent } from '../../services/trainingService';

const LOOK_STORE = 'rideolizer_avatar_';

function readLocalLook(userId: string): RiderLook | null {
  try {
    return parseRiderLook(JSON.parse(localStorage.getItem(LOOK_STORE + userId) || 'null'));
  } catch {
    return null;
  }
}

interface ProfileViewProps {
  session: UserSession;
}

function formatHours(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}ó ${m}p`;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ session }) => {
  const { t, locale, setLocale } = useTranslation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rider, setRider] = useState<GroupKid | null>(null);
  const [workouts, setWorkouts] = useState<GroupWorkoutSave[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [look, setLook] = useState<RiderLook>(() => readLocalLook(session.user.id) || defaultLook(0));
  const [lookMessage, setLookMessage] = useState<string | null>(null);
  const [lookError, setLookError] = useState<string | null>(null);
  const [lookSaving, setLookSaving] = useState(false);
  const [coachEmail, setCoachEmail] = useState('');
  const [coaches, setCoaches] = useState<Array<{ id: string; status: string; coach: { name: string | null; email: string } | null }>>([]);
  const [coachMessage, setCoachMessage] = useState<string | null>(null);
  const [consentAllowed, setConsentAllowed] = useState(false);
  const [consentCoachId, setConsentCoachId] = useState<string | null>(null);
  const [ftpInput, setFtpInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [maxHrInput, setMaxHrInput] = useState('');
  const [metricsSaving, setMetricsSaving] = useState(false);
  const [metricsMessage, setMetricsMessage] = useState<string | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  const athlete = /^athlete$/i.test(session.user.role);

  useEffect(() => {
    let cancelled = false;
    loadGroupKids()
      .then(async (rows) => {
        if (cancelled) return;
        const own = athlete
          ? rows[0] || null
          : await ensureSelfRider(session.user).catch(() => rows.find((row) => row.name === session.user.name) || null);
        setRider(own);
        if (own) {
          setFtpInput(own.ftp != null ? String(own.ftp) : '');
          setWeightInput(own.weightKg != null ? String(own.weightKg) : '');
          setMaxHrInput(own.maxHr != null ? String(own.maxHr) : '');
          const list = await fetchWorkoutsForKid(own.id);
          if (!cancelled) setWorkouts(list);
        } else {
          setWorkouts([]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRider(null);
          setWorkouts([]);
        }
      });
    return () => { cancelled = true; };
  }, [session.user.id, session.user.name, athlete]);

  useEffect(() => {
    let cancelled = false;
    const local = readLocalLook(session.user.id);
    authService.getAvatarLook().then((remote) => {
      if (cancelled) return;
      const parsed = parseRiderLook(remote) || local || defaultLook(0);
      setLook(parsed);
    }).catch(() => {
      if (!cancelled) setLook(local || defaultLook(0));
    });
    return () => { cancelled = true; };
  }, [session.user.id]);

  useEffect(() => {
    if (!athlete) return;
    void fetchMyCoaches().then(setCoaches).catch(() => setCoaches([]));
    void fetchConsent()
      .then((row) => {
        setConsentAllowed(Boolean(row.liveAllowed));
        setConsentCoachId(row.coachId);
      })
      .catch(() => {
        setConsentAllowed(false);
        setConsentCoachId(null);
      });
  }, [athlete, session.user.id]);

  const saveLook = async () => {
    setLookSaving(true);
    setLookMessage(null);
    setLookError(null);
    try {
      localStorage.setItem(LOOK_STORE + session.user.id, JSON.stringify(look));
      await authService.saveAvatarLook(look);
      setLookMessage('Avatar elmentve.');
    } catch (err) {
      setLookError(err instanceof Error ? err.message : 'Az avatar nem menthető');
    } finally {
      setLookSaving(false);
    }
  };

  const totalSec = useMemo(() => workouts.reduce((sum, w) => sum + (w.durationSec || 0), 0), [workouts]);
  const lastTrainer = workouts[0]?.trainerKind;
  const trainerLabel = lastTrainer === 'smart' ? 'Okosgörgő' : lastTrainer === 'semi' ? 'Félokos görgő' : lastTrainer === 'dumb' ? 'Buta görgő' : 'Edzéskor választható';

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (newPassword !== confirmPassword) {
      setError(t('profile.passwordMismatch'));
      return;
    }
    setIsSubmitting(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      setMessage(t('profile.passwordUpdated'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('profile.passwordError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="nb-page space-y-4">
      <h1 className="nb-title text-3xl sm:text-4xl">Profilom</h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(280px,380px)_1fr]">
        <section className="nb-card flex min-h-[280px] flex-col bg-[#d7eef6] p-4 text-center sm:min-h-[460px]">
          <div className="min-h-[220px] flex-1 sm:min-h-[340px]">
            <RiderAvatar kitIndex={0} look={look} large />
          </div>
          <div className="nb-title mt-3 text-2xl sm:text-3xl">{session.user.name}</div>
          <div className="mt-1 text-sm font-bold">{athlete ? 'Bringás' : session.user.role === 'organizer' ? 'Szervező' : 'Admin'}</div>
          <button type="button" className="nb-btn nb-btn-ghost mt-4 w-full" onClick={() => setSettingsOpen((v) => !v)}>
            + Beállítások
          </button>
        </section>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <div className="nb-card p-4" style={{ background: '#f6c945' }}>
            <div className="nb-kicker">Összes idő</div>
            <div className="nb-title mt-2 text-3xl">{formatHours(totalSec)}</div>
          </div>
          <div className="nb-card p-4" style={{ background: '#4ec4e0' }}>
            <div className="nb-kicker">Átlag FTP</div>
            <div className="nb-title mt-2 text-3xl">{rider?.ftp != null ? `${rider.ftp} W` : '—'}</div>
          </div>
          <div className="nb-card p-4" style={{ background: '#f07167', color: '#fff' }}>
            <div className="nb-kicker">Edzési idő</div>
            <div className="nb-title mt-2 text-3xl">{formatHours(totalSec)}</div>
          </div>
          <div className="nb-card p-4 sm:col-span-1">
            <div className="nb-kicker">Saját görgő</div>
            <div className="mt-2 text-lg font-black">{trainerLabel}</div>
            {rider?.weightKg != null && <div className="mt-1 text-sm font-bold">{rider.weightKg} kg</div>}
          </div>
        </div>
      </div>

      <section className="nb-card space-y-4 p-5">
        <h2 className="nb-title text-2xl">Avatar</h2>
        <div className="mx-auto h-[280px] w-full max-w-[520px] rounded-[22px] border-[3px] border-black bg-[#d7eef6] p-3 sm:h-[420px]">
          <RiderAvatar kitIndex={0} look={look} large />
        </div>
        <div>
          <div className="nb-kicker mb-2">Mez</div>
          <div className="flex flex-wrap gap-2">
            {JERSEY_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                className={`nb-chip ${look.jerseyStyle === style.id ? 'on' : ''}`}
                onClick={() => setLook((current) => ({ ...current, jerseyStyle: style.id }))}
              >
                {style.label}
              </button>
            ))}
          </div>
        </div>
        {([
          ['helmet', 'Sisak'],
          ['bike', 'Bringa'],
          ['shorts', 'Nadrág'],
          ['jersey', 'Mez színe'],
        ] as Array<[keyof RiderLook, string]>).map(([key, label]) => (
          <div key={key}>
            <div className="nb-kicker mb-2">{label}</div>
            <div className="flex flex-wrap items-center gap-2">
              {LOOK_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`${label} ${color}`}
                  onClick={() => setLook((current) => ({ ...current, [key]: color }))}
                  className="h-8 w-8 rounded-full border-[3px] border-black"
                  style={{
                    background: color,
                    boxShadow: look[key] === color ? '2px 2px 0 #161616' : undefined,
                    outline: look[key] === color ? '3px solid #f6c945' : undefined,
                  }}
                />
              ))}
              <input
                type="color"
                value={look[key]}
                aria-label={`${label} egyéni szín`}
                onChange={(e) => setLook((current) => ({ ...current, [key]: e.target.value }))}
                className="h-8 w-10 cursor-pointer rounded-md border-[3px] border-black bg-white"
              />
            </div>
          </div>
        ))}
        {lookError && <div className="rounded-xl border-[3px] border-black bg-[#f07167] px-3 py-2 text-sm font-bold text-white">{lookError}</div>}
        {lookMessage && <div className="rounded-xl border-[3px] border-black bg-[#3ec6b0] px-3 py-2 text-sm font-bold">{lookMessage}</div>}
        <button type="button" className="nb-btn" disabled={lookSaving} onClick={() => { void saveLook(); }}>
          {lookSaving ? 'Mentés…' : 'Avatar mentése'}
        </button>
      </section>

      <section className="nb-card space-y-3 p-5">
        <h2 className="nb-title text-2xl">Saját adatok</h2>
        <p className="text-sm font-bold">Az FTP, a súly és a max pulzus a saját ERG célokhoz kell.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm font-black uppercase">
            FTP (W)
            <input className="nb-input mt-1" inputMode="numeric" value={ftpInput} onChange={(e) => setFtpInput(e.target.value)} />
          </label>
          <label className="block text-sm font-black uppercase">
            Súly (kg)
            <input className="nb-input mt-1" inputMode="decimal" value={weightInput} onChange={(e) => setWeightInput(e.target.value)} />
          </label>
          <label className="block text-sm font-black uppercase">
            Max pulzus
            <input className="nb-input mt-1" inputMode="numeric" value={maxHrInput} onChange={(e) => setMaxHrInput(e.target.value)} />
          </label>
        </div>
        {metricsError && <div className="rounded-xl border-[3px] border-black bg-[#f07167] px-3 py-2 text-sm font-bold text-white">{metricsError}</div>}
        {metricsMessage && <div className="rounded-xl border-[3px] border-black bg-[#3ec6b0] px-3 py-2 text-sm font-bold">{metricsMessage}</div>}
        <button
          type="button"
          className="nb-btn"
          disabled={metricsSaving}
          onClick={() => {
            setMetricsError(null);
            setMetricsMessage(null);
            const ftp = Number(ftpInput);
            const weightKg = Number(weightInput);
            const maxHr = Number(maxHrInput);
            if (!Number.isFinite(ftp) || !Number.isFinite(weightKg) || !Number.isFinite(maxHr)) {
              setMetricsError('Add meg az FTP-t, a súlyt és a max pulzust.');
              return;
            }
            setMetricsSaving(true);
            void saveSelfRiderMetrics({ ftp, weightKg, maxHr }).then((kid) => {
              setRider(kid);
              setFtpInput(kid.ftp != null ? String(kid.ftp) : '');
              setWeightInput(kid.weightKg != null ? String(kid.weightKg) : '');
              setMaxHrInput(kid.maxHr != null ? String(kid.maxHr) : '');
              setMetricsMessage('A saját adatok elmentve.');
            }).catch((err: Error) => {
              setMetricsError(err.message);
            }).finally(() => setMetricsSaving(false));
          }}
        >
          {metricsSaving ? 'Mentés…' : 'Adatok mentése'}
        </button>
      </section>

      {settingsOpen && (
        <section className="nb-card space-y-4 p-5">
          <h2 className="nb-title text-2xl">Beállítások</h2>
          <label className="block max-w-xs text-sm font-bold">
            {t('profile.selectLanguage')}
            <select value={locale} onChange={(e) => setLocale(e.target.value as 'hu' | 'en')} className="nb-select mt-1">
              <option value="hu">{t('common.hungarian')}</option>
              <option value="en">{t('common.english')}</option>
            </select>
          </label>
          <div className="grid gap-3 text-sm font-bold sm:grid-cols-2">
            <div>Név: {session.user.name}</div>
            <div>Email: {session.user.email}</div>
            {rider && <div>FTP: {rider.ftp ?? '—'} W</div>}
            {rider && <div>Súly: {rider.weightKg ?? '—'} kg</div>}
            {rider && <div>Max pulzus: {rider.maxHr ?? '—'}</div>}
          </div>
          {athlete && (
            <div className="max-w-md space-y-2">
              <h3 className="font-black uppercase">Szervező vagy edző</h3>
              <p className="text-sm font-bold">Add meg a szervező vagy az admin e-mail címét. A kapcsolat akkor él, ha elfogadják.</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <input className="nb-input" value={coachEmail} onChange={(e) => setCoachEmail(e.target.value)} placeholder="szervezo@pelda.hu" />
                <button
                  type="button"
                  className="nb-btn text-xs"
                  onClick={() => {
                    setCoachMessage(null);
                    void requestCoach(coachEmail)
                      .then(() => fetchMyCoaches())
                      .then((rows) => {
                        setCoaches(rows);
                        setCoachEmail('');
                        setCoachMessage('A kérés elküldve.');
                      })
                      .catch((err: Error) => setCoachMessage(err.message));
                  }}
                >
                  Hozzáadás
                </button>
              </div>
              {coaches.map((row) => (
                <div key={row.id} className="text-sm font-bold">{row.coach?.name || row.coach?.email} · {row.status === 'accepted' ? 'kapcsolódva' : row.status === 'pending' ? 'várakozik' : 'elutasítva'}</div>
              ))}
              {coachMessage && <div className="text-sm font-bold">{coachMessage}</div>}
              {consentCoachId && (
                <label className="flex items-start gap-2 text-sm font-bold">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={consentAllowed}
                    onChange={(e) => {
                      const next = e.target.checked;
                      void saveConsent(next)
                        .then((row) => setConsentAllowed(Boolean(row.liveAllowed)))
                        .catch((err: Error) => setCoachMessage(err.message));
                    }}
                  />
                  Hozzájárulok, hogy az edzőm lássa az élő wattot, pulzust és pedálfordulatot.
                </label>
              )}
            </div>
          )}
          <form onSubmit={handleChangePassword} className="max-w-md space-y-3">
            <h3 className="font-black uppercase">{t('profile.changePassword')}</h3>
            <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="nb-input" placeholder={t('profile.currentPassword')} />
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="nb-input" placeholder={t('profile.newPassword')} />
            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="nb-input" placeholder={t('profile.confirmPassword')} />
            {error && <div className="rounded-xl border-[3px] border-black bg-[#f07167] px-3 py-2 text-sm font-bold text-white">{error}</div>}
            {message && <div className="rounded-xl border-[3px] border-black bg-[#3ec6b0] px-3 py-2 text-sm font-bold">{message}</div>}
            <button type="submit" disabled={isSubmitting} className="nb-btn">
              {isSubmitting ? t('profile.saving') : t('profile.updatePassword')}
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
