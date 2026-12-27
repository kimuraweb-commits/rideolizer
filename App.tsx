import React, { useEffect, useState } from 'react';
import { Header, type RideNav } from './components/layout/Header';
import { LoginView } from './components/views/LoginView';
import { ProfileView } from './components/views/ProfileView';
import { GroupTrainingView, type GroupPhase } from './components/views/GroupTrainingView';
import { HomeView } from './components/views/HomeView';
import { CalendarView } from './components/views/CalendarView';
import type { CalendarEvent } from './services/calendarService';
import { acceptRoomToken, resolveRoomToken } from './services/trainingService';
import { I18nProvider } from './contexts/I18nContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { authService } from './services/authService';
import type { UserSession } from './types/user';
import { readTestRideFromLocation } from './utils/testRide';
import type { CourseDesignId } from './components/groupTraining/courseDesigns';
import { CourseEditor } from './components/groupTraining/CourseEditor';
import { isAdmin } from './services/rolePermissions';

type ViewState = 'login' | 'home' | 'profile' | 'calendar' | 'group_training';

function isAthleteRole(role: string | undefined): boolean {
  return /^athlete$/i.test(String(role || ''));
}

function homeView(_role: string | undefined): ViewState {
  return 'home';
}

function homeNav(_role: string | undefined): RideNav {
  return 'home';
}

const App: React.FC = () => {
  const [session, setSession] = useState<UserSession | null>(null);
  const [view, setView] = useState<ViewState>('login');
  const [nav, setNav] = useState<RideNav>('home');
  const [phase, setPhase] = useState<GroupPhase>('roster');
  const [phaseNonce, setPhaseNonce] = useState(0);
  const [ready, setReady] = useState(false);
  const [startEvent, setStartEvent] = useState<CalendarEvent | null>(null);
  const [joinToken, setJoinToken] = useState<string | null>(null);
  const [testRide, setTestRide] = useState<CourseDesignId | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomToken = params.get('roomToken');
    const pendingTestRide = readTestRideFromLocation();
    (async () => {
      if (pendingTestRide) {
        const current = authService.getCurrentSession();
        const refreshed = current ? await authService.refreshSessionFromBackend().catch(() => current) : null;
        const next = refreshed || current;
        setSession(next);
        if (next && isAdmin(next.user.role)) {
          setTestRide(pendingTestRide);
          setView('group_training');
          setNav('start');
          setPhase('routes');
        } else if (!next) {
          setView('login');
        } else {
          window.history.replaceState({}, '', window.location.pathname || '/');
          setView(homeView(next.user.role));
          setNav(homeNav(next.user.role));
          setPhase(isAthleteRole(next.user.role) ? 'routes' : 'roster');
        }
        setReady(true);
        return;
      }
      const current = authService.getCurrentSession();
      const refreshed = current ? await authService.refreshSessionFromBackend().catch(() => current) : null;
      const next = refreshed || current;
      setSession(next);
      if (roomToken) setJoinToken(roomToken);
      if (!next) setView('login');
      else if (roomToken) {
        setJoinToken(roomToken);
        setView('group_training');
        setNav('workouts');
        setPhase('setup');
      }
      else {
        setView(homeView(next.user.role));
        setNav(homeNav(next.user.role));
        setPhase(isAthleteRole(next.user.role) ? 'routes' : 'roster');
      }
      setReady(true);
    })();
  }, []);

  const go = (nextNav: RideNav) => {
    if (!session) return;
    setNav(nextNav);
    const athlete = isAthleteRole(session.user.role);
    if (nextNav === 'home') {
      setView('home');
      return;
    }
    if (nextNav === 'profile') {
      setView('profile');
      return;
    }
    if (nextNav === 'workouts') {
      setView('calendar');
      return;
    }
    setStartEvent(null);
    setJoinToken(null);
    setView('group_training');
    if (nextNav === 'group') setPhase(athlete ? 'routes' : 'roster');
    else if (nextNav === 'start') setPhase('routes');
    else if (nextNav === 'routes') setPhase(athlete ? 'routes' : 'library');
    setPhaseNonce((n) => n + 1);
  };

  if (!ready) return null;

  if (new URLSearchParams(window.location.search).get('szerkeszto') === '1') {
    return (
      <ThemeProvider>
        <I18nProvider session={session} onLocaleChange={async () => {
          const next = await authService.refreshSessionFromBackend();
          if (next) setSession(next);
        }}>
          <CourseEditor />
        </I18nProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <I18nProvider session={session} onLocaleChange={async () => {
        const next = await authService.refreshSessionFromBackend();
        if (next) setSession(next);
      }}>
        <div className="flex min-h-screen min-w-0 flex-col overflow-x-hidden">
          {session && (
            <Header
              currentSession={session}
              activeNav={nav}
              onNavigate={go}
              onShowProfile={() => go('profile')}
              onLogout={() => {
                authService.clearSession();
                setSession(null);
                setView('login');
              }}
              onSwitchUser={async (next) => {
                setSession(next);
                setStartEvent(null);
                setJoinToken(null);
                setView(homeView(next.user.role));
                setNav(homeNav(next.user.role));
                setPhase(isAthleteRole(next.user.role) ? 'routes' : 'roster');
                setPhaseNonce((n) => n + 1);
              }}
            />
          )}
          <main className="min-w-0 flex-1 pb-[env(safe-area-inset-bottom)]">
            {view === 'login' && (
              <LoginView onLoginSuccess={(next) => {
                setSession(next);
                const pendingTestRide = readTestRideFromLocation();
                if (pendingTestRide && isAdmin(next.user.role)) {
                  setTestRide(pendingTestRide);
                  setView('group_training');
                  setNav('start');
                  setPhase('routes');
                  return;
                }
                if (pendingTestRide) {
                  window.history.replaceState({}, '', window.location.pathname || '/');
                }
                if (joinToken) {
                  setView('group_training');
                  setNav('workouts');
                  setPhase('setup');
                  return;
                }
                setView(homeView(next.user.role));
                setNav(homeNav(next.user.role));
                setPhase(isAthleteRole(next.user.role) ? 'routes' : 'roster');
              }} />
            )}
            {view === 'home' && session && (
              <HomeView
                session={session}
                onNavigate={go}
                onStartEvent={(event) => {
                  setStartEvent(event);
                  setJoinToken(null);
                  setView('group_training');
                  setNav('workouts');
                  setPhase('setup');
                  setPhaseNonce((n) => n + 1);
                }}
              />
            )}
            {view === 'profile' && session && <ProfileView session={session} />}
            {view === 'calendar' && session && (
              <CalendarView
                session={session}
                onStartEvent={(event) => {
                  setStartEvent(event);
                  setJoinToken(null);
                  setView('group_training');
                  setNav('workouts');
                  setPhase('setup');
                  setPhaseNonce((n) => n + 1);
                }}
              />
            )}
            {view === 'group_training' && session && (
              <GroupTrainingView
                key={`${session.user.id}-${joinToken || startEvent?.id || 'ride'}`}
                session={session}
                solo={isAthleteRole(session.user.role)}
                requestedPhase={phase}
                phaseNonce={phaseNonce}
                startEvent={startEvent}
                joinToken={joinToken}
                testRide={testRide}
                onJoinReady={async (token) => {
                  const info = await resolveRoomToken(token);
                  await acceptRoomToken(token);
                  window.history.replaceState({}, '', window.location.pathname || '/');
                  return info;
                }}
                onPhaseChange={(next) => {
                  setPhase(next);
                  if (next === 'history') {
                    setView('calendar');
                    setNav('workouts');
                  } else if (next === 'live') setNav('workouts');
                  else if (next === 'library') setNav('routes');
                  else if (next === 'routes') setNav(isAthleteRole(session.user.role) ? 'start' : 'group');
                  else if (next === 'roster') setNav('group');
                }}
                onBack={() => go('home')}
              />
            )}
          </main>
        </div>
      </I18nProvider>
    </ThemeProvider>
  );
};

export default App;
