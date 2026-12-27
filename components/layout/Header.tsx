import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { UserSession } from '../../types/user';
import { DevUserSwitch } from './DevUserSwitch';
import { NotificationBell } from './NotificationBell';
import { ConnectionDot } from './ConnectionDot';

export type RideNav = 'home' | 'group' | 'routes' | 'start' | 'profile' | 'workouts';

interface HeaderProps {
  currentSession: UserSession | null;
  activeNav: RideNav;
  onNavigate: (nav: RideNav) => void;
  onShowProfile?: () => void;
  onLogout?: () => void;
  onSwitchUser?: (session: UserSession) => void | Promise<void>;
}

function navItems(athlete: boolean): Array<{ id: RideNav; label: string }> {
  return athlete
    ? [
        { id: 'home', label: 'Főoldal' },
        { id: 'start', label: 'Edzés indítása' },
        { id: 'workouts', label: 'Naptár' },
        { id: 'profile', label: 'Profil' },
      ]
    : [
        { id: 'home', label: 'Főoldal' },
        { id: 'group', label: 'Közös edzés' },
        { id: 'routes', label: 'Pályák' },
        { id: 'workouts', label: 'Naptár' },
        { id: 'profile', label: 'Profil' },
      ];
}

export const Header: React.FC<HeaderProps> = ({
  currentSession,
  activeNav,
  onNavigate,
  onShowProfile,
  onLogout,
  onSwitchUser,
}) => {
  const athlete = /^athlete$/i.test(String(currentSession?.user.role || ''));
  const items = navItems(athlete);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen]);

  const go = (next: RideNav) => {
    setMenuOpen(false);
    onNavigate(next);
  };

  return (
    <header className="sticky top-0 z-[100] border-b-[3px] border-black bg-[#f3eee4] pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={() => go('home')} className="nb-title truncate text-lg sm:text-xl">
            Rideolizer
          </button>
          <ConnectionDot />
        </div>

        {currentSession && (
          <nav className="hidden items-center gap-1 lg:flex lg:gap-3" aria-label="Fő navigáció">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`px-2 py-1 text-sm font-black uppercase tracking-wide ${
                  activeNav === item.id ? 'border-b-[3px] border-black' : 'text-[#3f3a32]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-2">
          {currentSession && (
            <NotificationBell userId={currentSession.user.id} onOpenWorkouts={() => onNavigate('workouts')} />
          )}
          <div className="hidden items-center gap-2 lg:flex">
            {currentSession && onSwitchUser ? (
              <DevUserSwitch session={currentSession} onShowProfile={onShowProfile} onSwitched={onSwitchUser} />
            ) : currentSession ? (
              <button type="button" onClick={onShowProfile} className="nb-btn nb-btn-ghost text-xs">
                {currentSession.user.name}
              </button>
            ) : null}
            {currentSession && onLogout && (
              <button type="button" onClick={onLogout} className="nb-btn nb-btn-ghost text-xs">
                Kilépés
              </button>
            )}
          </div>
          {currentSession && (
            <button
              type="button"
              className="nb-btn nb-btn-ghost px-3 lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="ride-mobile-menu"
              aria-label={menuOpen ? 'Menü bezárása' : 'Menü megnyitása'}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}
        </div>
      </div>

      {currentSession && menuOpen && (
        <div className="lg:hidden">
          <button
            type="button"
            className="fixed inset-0 z-[110] bg-black/35"
            aria-label="Menü bezárása"
            onClick={() => setMenuOpen(false)}
          />
          <div
            id="ride-mobile-menu"
            className="fixed inset-y-0 right-0 z-[120] flex w-[min(22rem,calc(100vw-2.5rem))] flex-col border-l-[3px] border-black bg-[#f3eee4] shadow-[-4px_0_0_#161616]"
            role="dialog"
            aria-modal="true"
            aria-label="Mobil menü"
          >
            <div className="flex items-center justify-between border-b-[3px] border-black px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
              <div className="nb-title text-xl">Menü</div>
              <button
                type="button"
                className="nb-btn nb-btn-ghost px-3"
                aria-label="Menü bezárása"
                onClick={() => setMenuOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-2 overflow-y-auto p-4" aria-label="Mobil navigáció">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  className={`nb-btn w-full justify-start text-sm ${
                    activeNav === item.id ? '' : 'nb-btn-ghost'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
            <div className="space-y-3 border-t-[3px] border-black p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {onSwitchUser ? (
                <DevUserSwitch
                  session={currentSession}
                  onShowProfile={() => {
                    setMenuOpen(false);
                    onShowProfile?.();
                  }}
                  onSwitched={async (next) => {
                    setMenuOpen(false);
                    await onSwitchUser(next);
                  }}
                  menu
                />
              ) : (
                <button
                  type="button"
                  className="nb-btn nb-btn-ghost w-full text-xs"
                  onClick={() => {
                    setMenuOpen(false);
                    onShowProfile?.();
                  }}
                >
                  {currentSession.user.name}
                </button>
              )}
              {onLogout && (
                <button
                  type="button"
                  className="nb-btn nb-btn-coral w-full text-xs"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                >
                  Kilépés
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
