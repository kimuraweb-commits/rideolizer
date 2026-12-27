import React, { useMemo, useState } from 'react';
import { authService } from '../../services/authService';
import { useTranslation } from '../../contexts/I18nContext';
import { UserSession } from '../../types/user';
import { ConnectionDot } from '../layout/ConnectionDot';

interface LoginViewProps {
  onLoginSuccess: (session: UserSession) => void;
}

function resetTokenFromLocation(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('reset') || '';
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const { t } = useTranslation();
  const resetToken = useMemo(() => resetTokenFromLocation(), []);
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(resetToken ? 'reset' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'athlete' | 'organizer'>('athlete');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [localResetUrl, setLocalResetUrl] = useState<string | null>(null);

  const switchMode = (next: 'login' | 'register' | 'forgot') => {
    setMode(next);
    setError(null);
    setNotice(null);
    setLocalResetUrl(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      if (mode === 'forgot') {
        const result = await authService.forgotPassword(email);
        setNotice(result.message);
        setLocalResetUrl(result.resetUrl || null);
        return;
      }
      if (mode === 'reset' || mode === 'register') {
        if (password !== confirmPassword) {
          setError(t('profile.passwordMismatch'));
          return;
        }
      }
      if (mode === 'reset') {
        await authService.resetPassword(resetToken, password);
        window.history.replaceState({}, '', window.location.pathname || '/');
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        setNotice('Az új jelszó kész. Most már bejelentkezhetsz.');
        return;
      }
      if (mode === 'register') {
        const session = await authService.register({ name, email, password, role });
        onLoginSuccess(session);
        return;
      }
      const session = await authService.login(email, password);
      onLoginSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const subtitle = mode === 'login'
    ? t('login.subtitle')
    : mode === 'register'
      ? t('login.registerSubtitle')
      : mode === 'forgot'
        ? 'Add meg az e-mail címed, és küldünk egy visszaállító linket.'
        : 'Állíts be egy új jelszót.';

  return (
    <div className="nb-page max-w-md px-1">
      <div className="nb-card p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <h1 className="nb-title text-3xl sm:text-4xl">Rideolizer</h1>
          <ConnectionDot />
        </div>
        <p className="mt-2 text-sm font-bold">{subtitle}</p>
        {(mode === 'login' || mode === 'register') && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              className={`nb-btn ${mode === 'login' ? 'nb-btn-cyan' : 'nb-btn-ghost'}`}
              onClick={() => switchMode('login')}
            >
              {t('login.submit')}
            </button>
            <button
              type="button"
              className={`nb-btn ${mode === 'register' ? 'nb-btn-cyan' : 'nb-btn-ghost'}`}
              onClick={() => switchMode('register')}
            >
              {t('login.register')}
            </button>
          </div>
        )}
        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          {mode === 'register' && (
            <label className="block text-sm font-black uppercase">
              {t('login.name')}
              <input type="text" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="nb-input mt-1" placeholder="Dani" autoComplete="name" />
            </label>
          )}
          {mode !== 'reset' && (
            <label className="block text-sm font-black uppercase">
              {t('common.email')}
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="nb-input mt-1" placeholder="you@example.com" autoComplete="email" />
            </label>
          )}
          {mode === 'register' && (
            <fieldset className="block text-sm font-black uppercase">
              <legend>{t('login.role')}</legend>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <label className="nb-btn nb-btn-ghost flex cursor-pointer items-center justify-center gap-2 normal-case">
                  <input type="radio" name="register-role" checked={role === 'athlete'} onChange={() => setRole('athlete')} />
                  {t('login.roleAthlete')}
                </label>
                <label className="nb-btn nb-btn-ghost flex cursor-pointer items-center justify-center gap-2 normal-case">
                  <input type="radio" name="register-role" checked={role === 'organizer'} onChange={() => setRole('organizer')} />
                  {t('login.roleOrganizer')}
                </label>
              </div>
            </fieldset>
          )}
          {mode !== 'forgot' && (
            <label className="block text-sm font-black uppercase">
              {mode === 'reset' ? t('profile.newPassword') : t('common.password')}
              <input
                type="password"
                required
                minLength={mode === 'login' ? undefined : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="nb-input mt-1"
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>
          )}
          {(mode === 'reset' || mode === 'register') && (
            <label className="block text-sm font-black uppercase">
              {mode === 'register' ? 'Jelszó megerősítése' : t('profile.confirmPassword')}
              <input type="password" required minLength={6} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="nb-input mt-1" placeholder="••••••••" autoComplete="new-password" />
            </label>
          )}
          {error && <div className="rounded-xl border-[3px] border-black bg-[#f07167] px-3 py-2 text-sm font-bold text-white">{error}</div>}
          {notice && <div className="rounded-xl border-[3px] border-black bg-[#3ec6b0] px-3 py-2 text-sm font-bold">{notice}</div>}
          {localResetUrl && (
            <a className="block break-all text-sm font-bold underline" href={localResetUrl}>Helyi visszaállító link</a>
          )}
          <button type="submit" disabled={isSubmitting} className="nb-btn nb-btn-block">
            {isSubmitting
              ? (mode === 'forgot' ? 'Küldés…' : mode === 'reset' ? 'Mentés…' : mode === 'register' ? t('login.registering') : t('login.submitting'))
              : mode === 'forgot'
                ? 'Link kérése'
                : mode === 'reset'
                  ? 'Új jelszó mentése'
                  : mode === 'register'
                    ? t('login.register')
                    : t('login.submit')}
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-3 text-sm font-bold">
          {mode !== 'login' && mode !== 'register' && (
            <button type="button" className="underline" onClick={() => switchMode('login')}>
              Vissza a belépéshez
            </button>
          )}
          {mode === 'login' && (
            <button type="button" className="underline" onClick={() => switchMode('forgot')}>
              Elfelejtett jelszó
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
