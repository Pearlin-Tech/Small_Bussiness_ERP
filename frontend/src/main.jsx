import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are served from this site (no third-party request before text can render).
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/home.css';
import './styles/auth.css';
import './styles/dashboard.css';
import './styles/pwa.css';
import './styles/loader.css';
import './styles/extras.css';
import './styles/motion.css';
import './styles/confirm.css';
import { HomePage } from './pages/HomePage';
// Screens other than the homepage load on demand, so visitors to the homepage download only what they see.
const ReviewsPage = lazy(() => import('./pages/ReviewsPage').then((m) => ({ default: m.ReviewsPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const SetupBusinessScreen = lazy(() => import('./pages/OnboardingScreens').then((m) => ({ default: m.SetupBusinessScreen })));
const SuspendedScreen = lazy(() => import('./pages/OnboardingScreens').then((m) => ({ default: m.SuspendedScreen })));
const VerifyEmailScreen = lazy(() => import('./pages/OnboardingScreens').then((m) => ({ default: m.VerifyEmailScreen })));
const DashboardApp = lazy(() => import('./dashboard/pages/DashboardApp').then((m) => ({ default: m.DashboardApp })));
import { RouteTransition } from './components/RouteTransition';
import { WorkspaceLoader } from './components/WorkspaceLoader';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { OfflineBanner, UpdateBanner } from './components/PwaControls';
import { ConfirmGate } from './components/ConfirmGate';
import { registerPwaServiceWorker } from './lib/pwa';
import { initMotion } from './lib/motion';
import { initSmoothScroll } from './lib/smoothScroll';
import { applySeo } from './lib/seo';
import { AuthProvider, useAuth } from './context/AuthContext';

function AuthOrRedirect({ mode, onNavigate }) {
  const { fbUser, authReady } = useAuth();
  useEffect(() => {
    if (authReady && fbUser && fbUser.emailVerified && (mode === 'login' || mode === 'register')) {
      onNavigate('/app');
    }
  }, [authReady, fbUser, mode, onNavigate]);
  return <AuthPage mode={mode} onNavigate={onNavigate} />;
}

const AUTH_PATHS = new Set(['/login', '/register', '/reset-password']);

function isAuthPath(path) {
  return AUTH_PATHS.has(path);
}

function ProtectedWorkspace({ onNavigate }) {
  const { fbUser, profile, authReady, profileLoading, profileError, reloadProfile, signOut } = useAuth();

  if (!authReady || profileLoading) {
    return <WorkspaceLoader variant="workspace" />;
  }

  if (!fbUser) {
    return <AuthPage mode="login" onNavigate={onNavigate} />;
  }

  if (!fbUser.emailVerified) {
    return <VerifyEmailScreen />;
  }

  if (profileError) {
    return (
      <div className="pine-shell" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="pine-formbox">
          <h1>Unable to connect</h1>
          <p className="pine-sub">{profileError}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="pine-btn" style={{ flex: '1 1 180px', width: 'auto' }} onClick={() => reloadProfile()}>
              Retry
            </button>
            <button
              type="button"
              className="pine-back"
              style={{ minHeight: 54, padding: '0 22px', whiteSpace: 'nowrap', flexShrink: 0 }}
              onClick={signOut}
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Verified user with ZERO memberships => Owner onboarding ("Set up your business").
  // Invited employees already have a membership row, so they NEVER see this screen.
  if (!profile || !profile.memberships || profile.memberships.length === 0) {
    return <SetupBusinessScreen />;
  }

  if (profile.activeMembership?.status === 'SUSPENDED') {
    return <SuspendedScreen />;
  }

  const roleMap = {
    OWNER: 'owner',
    MANAGER: 'manager',
    SALES: 'sales',
    PURCHASING: 'purchasing',
  };

  const active = profile.activeMembership;
  const session = {
    name: profile.user.name,
    email: profile.user.email,
    role: roleMap[active.role] || 'sales',
    roleLabel: active.role,
    businessId: active.businessId,
    businessIds: profile.memberships.map((m) => m.businessId),
  };

  return (
    <DashboardApp
      key={active.businessId}
      initialSession={session}
      authProfile={profile}
      onNavigate={onNavigate}
    />
  );
}

function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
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

  useEffect(() => {
    applySeo(pathname);
  }, [pathname]);

  const renderPage = () => {
    if (pathname === '/app' || pathname.startsWith('/app/')) {
      return <ProtectedWorkspace onNavigate={navigate} />;
    }
    if (pathname === '/reviews') {
      return <ReviewsPage onNavigate={navigate} />;
    }
    if (pathname === '/login') {
      return <AuthOrRedirect mode="login" onNavigate={navigate} />;
    }
    if (pathname === '/register') {
      return <AuthOrRedirect mode="register" onNavigate={navigate} />;
    }
    if (pathname === '/reset-password') {
      return <AuthPage mode="reset-password" onNavigate={navigate} />;
    }
    return <HomePage onNavigate={navigate} />;
  };

  return (
    <>
      <OfflineBanner />
      <Suspense fallback={<div role="status" aria-live="polite" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', color: '#64748b' }}>Loading…</div>}>
        {renderPage()}
      </Suspense>
      <UpdateBanner />
      <ConfirmGate />
      <RouteTransition phase={transition.phase} targetTone={transition.targetTone} />
    </>
  );
}

registerPwaServiceWorker();
initMotion();
initSmoothScroll();

const rootEl = document.getElementById('root');
createRoot(rootEl).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </AppErrorBoundary>
  </React.StrictMode>
);

// Unexpected browser errors are sent to the server log (message and first line of the stack only).
const reportError = (message, stack) => {
  try {
    const body = JSON.stringify({ message: String(message || '').slice(0, 300), stack: String(stack || '').split('\n').slice(0, 2).join('\n').slice(0, 500), path: window.location.pathname.slice(0, 120), at: new Date().toISOString() });
    navigator.sendBeacon?.('/api/client-errors', new Blob([body], { type: 'application/json' })) || fetch('/api/client-errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true });
  } catch { /* reporting must never break the page */ }
};
window.addEventListener('error', (e) => reportError(e.message, e.error?.stack));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason?.message || e.reason, e.reason?.stack));

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.catch(() => {});
}

// Fade out the first-load screen once the first frame of the app is on screen.
requestAnimationFrame(() => {
  window.setTimeout(() => {
    const boot = document.getElementById('boot');
    if (!boot) return;
    boot.classList.add('boot--out');
    window.setTimeout(() => boot.remove(), 600);
  }, 250);
});
