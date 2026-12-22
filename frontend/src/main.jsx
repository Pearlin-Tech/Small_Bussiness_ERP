import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './styles/home.css';
import './styles/auth.css';
import './styles/dashboard.css';
import { HomePage } from './pages/HomePage';
import { AuthPage } from './pages/AuthPage';
import { DashboardApp } from './dashboard/pages/DashboardApp';
import { RouteTransition } from './components/RouteTransition';

const AUTH_PATHS = new Set([
  '/login',
  '/register',
  '/reset-password',
  '/reset-link',
  '/reset-expired',
  '/session-expired',
]);

function isAuthPath(path) {
  return AUTH_PATHS.has(path);
}

function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [session, setSession] = useState(null);
  const [transition, setTransition] = useState({ phase: 'idle', targetTone: 'light' });
  const timersRef = useRef([]);

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      clearTimers();
    };
  }, []);

  const navigate = useCallback((nextPath) => {
    if (nextPath === window.location.pathname) return;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const crossingTheme = isAuthPath(window.location.pathname) !== isAuthPath(nextPath);

    if (reduced || !crossingTheme) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    clearTimers();
    const targetTone = isAuthPath(nextPath) ? 'light' : 'dark';
    setTransition({ phase: 'close', targetTone });

    // Swap route underneath closed iris circle, then open cleanly
    const t1 = window.setTimeout(() => {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
      window.scrollTo({ top: 0, behavior: 'auto' });
      setTransition({ phase: 'open', targetTone });
    }, 390);

    const t2 = window.setTimeout(() => {
      setTransition({ phase: 'idle', targetTone });
    }, 810);

    timersRef.current = [t1, t2];
  }, []);

  const renderPage = () => {
    if (pathname === '/app' || pathname.startsWith('/app/')) {
      return <DashboardApp initialSession={session} onNavigate={navigate} />;
    }
    if (pathname === '/login') {
      return <AuthPage mode="login" onNavigate={navigate} onEnterWorkspace={(s) => { setSession(s); navigate('/app'); }} />;
    }
    if (pathname === '/register') {
      return <AuthPage mode="register" onNavigate={navigate} />;
    }
    if (pathname === '/reset-password') {
      return <AuthPage mode="reset-password" onNavigate={navigate} />;
    }
    if (pathname === '/reset-link') {
      return <AuthPage mode="reset-link" onNavigate={navigate} />;
    }
    if (pathname === '/reset-expired') {
      return <AuthPage mode="reset-expired" onNavigate={navigate} />;
    }
    if (pathname === '/session-expired') {
      return <AuthPage mode="session-expired" onNavigate={navigate} />;
    }
    return <HomePage onNavigate={navigate} />;
  };

  return (
    <>
      {renderPage()}
      <RouteTransition phase={transition.phase} targetTone={transition.targetTone} />
    </>
  );
}

const rootEl = document.getElementById('root');
createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.catch(() => {});
}
