import { useQueryClient } from '@tanstack/react-query';
import { setModuleInfo } from '@lernquest/shared';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Redirect, Route, Switch, useLocation, useSearch } from 'wouter';
import { Spinner } from './components/ui.tsx';
import { parseCustomRunParams } from './features/quiz/questionLayout.ts';
import { consumePendingJoinToken } from './features/engine/engineModel.ts';
import { getToken, setToken, setUnauthorizedHandler } from './lib/api.ts';
import { flushPending } from './lib/offline.ts';
import { savedModule, useMe } from './lib/queries.ts';
import { setMuted } from './lib/sound.ts';
import { ChangePassword, Forgot, knownDevice, Login, Register, rememberDevice, ResetPassword, Welcome } from './pages/Auth.tsx';
import { Home } from './pages/Home.tsx';
import type { RunSpec } from './pages/Quiz.tsx';
import { Agb, Datenschutz, Impressum } from './pages/Legal.tsx';
import { initNative, rescheduleReminders, scheduleRecap } from './lib/native.ts';
import { applyTheme } from './lib/theme.ts';
import { useLocale, useT } from './i18n/index.tsx';

const League = lazy(() => import('./pages/League.tsx'));
const Pets = lazy(() => import('./pages/Pets.tsx'));
const Praxis = lazy(() => import('./pages/Praxis.tsx'));
const Shop = lazy(() => import('./pages/Shop.tsx'));
const Profile = lazy(() => import('./pages/Profile.tsx'));
const Admin = lazy(() => import('./pages/Admin.tsx'));
const Train = lazy(() => import('./pages/Train.tsx'));
const Mastery = lazy(() => import('./pages/Mastery.tsx'));
const Duels = lazy(() => import('./pages/Duels.tsx'));
const Knowledge = lazy(() => import('./pages/Knowledge.tsx'));
const Cards = lazy(() => import('./pages/Cards.tsx'));
const LearningPath = lazy(() => import('./pages/LearningPath.tsx'));
const Labs = lazy(() => import('./pages/Labs.tsx'));
const LabGraph = lazy(() => import('./pages/LabGraph.tsx'));
const LabCache = lazy(() => import('./pages/LabCache.tsx'));
const LabJava = lazy(() => import('./pages/LabJava.tsx'));
const ExamSetup = lazy(() => import('./pages/ExamSetup.tsx'));
const Settings = lazy(() => import('./pages/Settings.tsx'));
const Community = lazy(() => import('./pages/Community.tsx'));
const LiveHost = lazy(() => import('./pages/LiveHost.tsx'));
const LiveJoin = lazy(() => import('./pages/LiveJoin.tsx'));
const Demo = lazy(() => import('./pages/Demo.tsx'));
const GlobalSearch = lazy(() => import('./features/search/GlobalSearch.tsx'));
const Quiz = lazy(() => import('./pages/Quiz.tsx').then((module) => ({ default: module.Quiz })));
const StoffPage = lazy(() => import('./features/engine/StoffPage.tsx'));
const BereichPage = lazy(() => import('./features/engine/BereichPage.tsx'));
const JoinPage = lazy(() => import('./features/engine/JoinPage.tsx'));
const TermsPage = lazy(() => import('./features/engine/TermsPage.tsx'));

/** Jede Runde bekommt beim Öffnen eine neue Server-Runde (eigener Query-Key pro Aufruf). */
function RunQuiz(props: Omit<RunSpec, 'key'>) {
  const [key] = useState(() => `${props.url}:${Date.now()}`);
  return <Quiz key={key} run={{ ...props, key }} />;
}

/** Individuelles Training über URL-Parameter (/custom?m=…&units=…&concepts=…&count=…). */
function CustomQuiz() {
  const search = useSearch();
  const { data: me } = useMe();
  const parsed = useMemo(() => parseCustomRunParams(search, savedModule(me?.modules)), [search, me?.modules]);
  if (!parsed.body.module) return <Redirect to="/train" />;
  return <RunQuiz key={parsed.key} url="/api/runs/custom" body={parsed.body} back={parsed.back} />;
}

export function App() {
  const [token, setTok] = useState(getToken());
  const qc = useQueryClient();
  const [locationPath, navigate] = useLocation();

  const login = (t: string) => {
    setToken(t);
    setTok(t);
    rememberDevice();
    qc.clear();
    const pendingJoin = consumePendingJoinToken();
    const target = pendingJoin
      ? `/join/${encodeURIComponent(pendingJoin)}`
      : locationPath.startsWith('/join/')
        ? locationPath
        : '/';
    navigate(target);
  };
  const logout = () => {
    setToken(null);
    setTok(null);
    qc.clear();
    navigate('/login');
  };

  useEffect(() => {
    setUnauthorizedHandler(logout);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Offline-Abschlüsse nachreichen
  useEffect(() => {
    const flush = () =>
      void flushPending().then((n) => {
        if (n) void qc.invalidateQueries();
      });
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [qc]);

  if (locationPath === '/demo' || locationPath.startsWith('/demo/')) {
    return (
      <Suspense fallback={<Spinner />}>
        <Demo />
      </Suspense>
    );
  }

  if (!token) {
    return (
      <Suspense fallback={<Spinner />}>
        <Switch>
          <Route path="/agb" component={Agb} />
          <Route path="/impressum" component={Impressum} />
          <Route path="/datenschutz" component={Datenschutz} />
          <Route path="/agb" component={TermsPage} />
          <Route path="/join/:token">{({ token: joinToken }) => <JoinPage token={joinToken} authenticated={false} />}</Route>
          <Route path="/live">
            <LiveJoin publicPage />
          </Route>
          <Route path="/live/:code">{({ code }) => <LiveJoin key={code} publicPage />}</Route>
          <Route path="/demo/*?" component={Demo} />
          <Route path="/labs/graph">
            <LabGraph publicPage />
          </Route>
          <Route path="/labs/cache">
            <LabCache publicPage />
          </Route>
          <Route path="/labs/java">
            <LabJava publicPage />
          </Route>
          <Route path="/forgot" component={Forgot} />
          <Route path="/reset">
            <ResetPassword onLogin={login} />
          </Route>
          <Route path="/register">
            <Register onLogin={login} />
          </Route>
          <Route path="/login">
            <Login onLogin={login} />
          </Route>
          <Route>{knownDevice() || /[?&]oauth/.test(location.search) ? <Login onLogin={login} /> : <Welcome />}</Route>
        </Switch>
      </Suspense>
    );
  }
  return <Authed onLogin={login} onLogout={logout} />;
}

function Authed({ onLogin, onLogout }: { onLogin: (t: string) => void; onLogout: () => void }) {
  const { data: me, isLoading, error } = useMe();
  const { locale, syncAccountPreference } = useLocale();
  const t = useT();

  const qc = useQueryClient();
  useEffect(() => {
    if (me) syncAccountPreference(me.settings.locale);
  }, [me?.user.id, me?.settings.locale, syncAccountPreference]);
  useEffect(() => {
    // Refetch active content and mark inactive content stale after a language change.
    void qc.invalidateQueries();
  }, [locale, qc]);
  useEffect(() => {
    if (!me) return;
    applyTheme(me.settings.theme);
    setMuted(!me.settings.soundOn);
    void rescheduleReminders(me.stats);
    void scheduleRecap(me.settings.weeklyRecap).catch(() => {});
  }, [me, locale]);
  // iOS-App: Live-Update prüfen, beim Zurückkehren Daten auffrischen
  useEffect(() => void initNative(() => void qc.invalidateQueries()), [qc]);

  if (isLoading) return <Spinner label={t('Loading…')} />;
  if (error && !me) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-bold text-muted">{(error as Error).message}</p>
        <button className="font-black text-primary" onClick={() => location.reload()}>
          {t('Try again')}
        </button>
      </div>
    );
  }
  if (isLoading || !me) return <Spinner label={t('Loading…')} />;
  if (me.user.mustChangePassword) return <ChangePassword forced onDone={onLogin} username={me.user.username} />;

  // Register synchron vor dem Rendern jeder Seite befüllen
  setModuleInfo(me.modules);

  return (
    <>
      <Suspense fallback={<Spinner />}>
        <Switch>
        <Route path="/" component={Home} />
        <Route path="/reset">
          <ResetPassword onLogin={onLogin} />
        </Route>
        <Route path="/lernpfad" component={LearningPath} />
        <Route path="/path">{() => <Redirect to={location.search ? `/lernpfad${location.search}` : '/lernpfad'} />}</Route>
        <Route path="/labs" component={Labs} />
        <Route path="/labs/graph">
          <LabGraph />
        </Route>
        <Route path="/labs/cache">
          <LabCache />
        </Route>
        <Route path="/labs/java">
          <LabJava />
        </Route>
        <Route path="/klausur" component={ExamSetup} />
        <Route path="/einstellungen">
          <Settings onLogout={onLogout} onLogin={onLogin} />
        </Route>
        <Route path="/community" component={Community} />
        <Route path="/live/host" component={LiveHost} />
        <Route path="/live">
          <LiveJoin />
        </Route>
        <Route path="/live/:code">{({ code }) => <LiveJoin key={code} />}</Route>
        <Route path="/agb" component={Agb} />
        <Route path="/impressum" component={Impressum} />
        <Route path="/datenschutz" component={Datenschutz} />
        <Route path="/agb" component={TermsPage} />
        <Route path="/stoff" component={StoffPage} />
        <Route path="/bereich" component={BereichPage} />
        <Route path="/join/:token">{({ token: joinToken }) => <JoinPage token={joinToken} authenticated />}</Route>
        <Route path="/free/:id">{(p) => <Quiz key={`free:${p.id}`} levelId={p.id} free />}</Route>
        <Route path="/custom" component={CustomQuiz} />
        <Route path="/level/:id">{(p) => <Quiz key={p.id} levelId={p.id} />}</Route>
        <Route path="/practice">
          <Quiz key="practice" practice />
        </Route>
        <Route path="/praxis" component={Praxis} />
        <Route path="/train" component={Train} />
        <Route path="/mastery" component={Mastery} />
        <Route path="/duels" component={Duels} />
        <Route path="/wissen" component={Knowledge} />
        <Route path="/knowledge">{() => <Redirect to={location.search ? `/wissen${location.search}` : '/wissen'} />}</Route>
        <Route path="/karten" component={Cards} />
        <Route path="/weak/:module">{(p) => <RunQuiz url="/api/runs/weak" body={{ module: p.module }} back="/train" />}</Route>
        <Route path="/exam/:module">{(p) => { const sp = new URLSearchParams(location.search); const units = sp.get('units')?.split(',').filter(Boolean); const n = Number(sp.get('n')); const min = Number(sp.get('min')); return <RunQuiz url="/api/runs/exam" body={{ module: p.module.toUpperCase(), ...(units?.length ? { unitIds: units } : {}), ...([10, 20, 30, 40].includes(n) ? { questions: n } : {}), ...(Number.isFinite(min) && min >= 5 && min <= 90 ? { minutes: Math.round(min) } : {}) }} back={location.search ? '/klausur' : '/train'} />; }}</Route>
        <Route path="/duel/:id">{(p) => <RunQuiz url={`/api/duels/${p.id}/play`} back="/duels" />}</Route>
        <Route path="/league" component={League} />
        <Route path="/pets" component={Pets} />
        <Route path="/shop" component={Shop} />
        <Route path="/profile">
          <Profile />
        </Route>
        <Route path="/u/:username">{(p) => <Profile username={p.username} />}</Route>
        <Route path="/admin">{me?.user.role === 'admin' ? <Admin /> : <Redirect to="/" />}</Route>
        <Route path="/login">
          <Redirect to="/" />
        </Route>
        <Route>
          <Redirect to="/" />
        </Route>
        </Switch>
      </Suspense>
      <Suspense fallback={null}>
        <GlobalSearch />
      </Suspense>
    </>
  );
}
