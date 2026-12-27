import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import type { User, UserRole, UserSession } from '../../types/user';
import { authService } from '../../services/authService';
import { isAdmin, isAthlete, isCoach, isOrganizer } from '../../services/rolePermissions';

type SwitchUser = Pick<User, 'id' | 'name' | 'email' | 'role'>;

const ROLE_ORDER: UserRole[] = ['admin', 'coach', 'organizer', 'athlete'];
const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  coach: 'Edző',
  organizer: 'Szervező',
  athlete: 'Sportoló',
};

export function isLocalTestHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export function canUseUserSwitch(session: UserSession): boolean {
  return isLocalTestHost() || isAdmin(session.user.role) || Boolean(session.user.impersonating);
}

export const DevUserSwitch: React.FC<{
  session: UserSession;
  onShowProfile?: () => void;
  onSwitched: (session: UserSession) => void | Promise<void>;
  menu?: boolean;
}> = ({ session, onShowProfile, onSwitched, menu = false }) => {
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<SwitchUser[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const enabled = canUseUserSwitch(session);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let tries = 0;
    let timer = 0;
    const load = () => {
      authService.listDevSwitchUsers().then((list) => {
        if (cancelled) return;
        if (list.length) {
          setUsers(list);
          setError(null);
          return;
        }
        tries += 1;
        if (tries < 5) timer = window.setTimeout(load, 900);
        else setError('A felhasználók nem tölthetők be.');
      }).catch(() => {
        if (cancelled) return;
        tries += 1;
        if (tries < 5) timer = window.setTimeout(load, 900);
        else setError('A felhasználók nem tölthetők be.');
      });
    };
    load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [session.user.id, enabled]);

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, []);

  const switchTo = async (userId: string) => {
    if (userId === session.user.id || busyId) return;
    setBusyId(userId);
    setError(null);
    try {
      const next = await authService.switchDevUser(userId);
      setOpen(false);
      await onSwitched(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A váltás nem sikerült');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => {
          if (!enabled) {
            onShowProfile?.();
            return;
          }
          setOpen((value) => !value);
          if (!users.length) {
            authService.listDevSwitchUsers().then((list) => {
              if (list.length) {
                setUsers(list);
                setError(null);
              }
            }).catch(() => setError('A felhasználók nem tölthetők be.'));
          }
        }}
        className={`flex items-center gap-1.5 rounded-full border-[3px] border-black bg-white px-3 py-1.5 font-black ${menu ? 'w-full justify-between' : ''}`}
        aria-expanded={enabled ? open : undefined}
        aria-haspopup={enabled ? 'listbox' : undefined}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <Users className="w-4 h-4 shrink-0 text-slate-400" />
          <span className="max-w-[9rem] truncate font-medium">{session.user.name}</span>
          <RoleBadge role={session.user.role} />
        </span>
        {enabled && <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {enabled && open && (
        <div className={`z-[130] mt-2 max-h-[70vh] overflow-y-auto rounded-xl border-[3px] border-black bg-[#fffdf8] p-2 shadow-[4px_4px_0_#161616] ${menu ? 'relative w-full' : 'absolute right-0 w-72'}`}>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onShowProfile?.();
            }}
            className="w-full rounded-lg px-3 py-2 text-left text-sm font-bold hover:bg-[#f6c945]"
          >
            Profil
          </button>
          {session.user.impersonating && (
            <p className="px-3 py-1 text-[11px] font-black uppercase tracking-wide text-[#b42318]">
              Admin váltás aktív
            </p>
          )}
          {ROLE_ORDER.map((role) => {
            const group = users.filter((user) => user.role === role);
            if (!group.length) return null;
            return (
              <div key={role} className="mt-2">
                <div className="px-3 pb-1 text-[11px] font-black uppercase tracking-wide">{ROLE_LABEL[role]}</div>
                {group.map((user) => {
                  const current = user.id === session.user.id;
                  return (
                    <button
                      key={user.id}
                      type="button"
                      disabled={Boolean(busyId)}
                      onClick={() => switchTo(user.id)}
                      className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        current ? 'bg-black text-white' : 'hover:bg-[#f6c945]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{user.name}</span>
                        {current && <span className="text-[11px] text-emerald-400">most</span>}
                        {busyId === user.id && <span className="text-[11px] text-slate-400">váltás…</span>}
                      </div>
                      <div className="truncate text-xs">{user.email}</div>
                    </button>
                  );
                })}
              </div>
            );
          })}
          {!users.length && !error && <p className="px-3 py-2 text-xs font-bold">Felhasználók betöltése…</p>}
          {error && <p className="px-3 py-2 text-xs font-bold text-[#b42318]">{error}</p>}
        </div>
      )}
    </div>
  );
};

function RoleBadge({ role }: { role: string }) {
  if (isAdmin(role)) return <span className="text-xs px-2 py-0.5 bg-purple-600/20 text-purple-400 rounded-full">Admin</span>;
  if (isCoach(role)) return <span className="text-xs px-2 py-0.5 bg-blue-600/20 text-blue-400 rounded-full">Edző</span>;
  if (isAthlete(role)) return <span className="text-xs px-2 py-0.5 bg-emerald-600/20 text-emerald-400 rounded-full">Sportoló</span>;
  if (isOrganizer(role)) return <span className="text-xs px-2 py-0.5 bg-amber-600/20 text-amber-400 rounded-full">Szervező</span>;
  return null;
}
