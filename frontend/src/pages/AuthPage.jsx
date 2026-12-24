import React, { useEffect, useRef, useState } from 'react';
import {
  BrandMark,
  IconArrowLeft,
  IconArrowRight,
  IconCheckCircle,
  IconLock,
} from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import salesTeamImg from '../assets/team-playbook.jpg';

function IconEye({ off = false }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {off ? (
        <>
          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
          <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
          <line x1="2" x2="22" y1="2" y2="22" />
        </>
      ) : (
        <>
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

const FEATURE_TILES = [
  { id: 'sales', title: 'Sales & Billing', text: 'Draft, edit, and issue invoices cleanly.' },
  { id: 'stock', title: 'Stock Control', text: 'Track every receipt and low-stock item.' },
  { id: 'ledger', title: 'Daily Balances', text: 'Keep customer and supplier dues clear.' },
];

function friendlyFirebaseError(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password.';
  }
  if (code === 'auth/email-already-in-use') return 'An account with this email already exists. Try signing in.';
  if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
  if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a moment and try again.';
  if (code === 'auth/popup-closed-by-user') return 'Google sign-in window was closed.';
  return err?.message || 'Something went wrong. Please try again.';
}

export function AuthPage({ mode = 'login', onNavigate }) {
  const { signInEmail, signInGoogle, registerOwner, sendPasswordReset, isFirebaseConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(() => {
    try {
      if (!sessionStorage.getItem('bizora_idle')) return '';
      sessionStorage.removeItem('bizora_idle');
      return 'You were signed out after 30 minutes without activity. Sign in again to continue.';
    } catch { return ''; }
  });
  const [fieldErrors, setFieldErrors] = useState({});

  // Register state (name, email, password)
  const [ownerName, setOwnerName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regErrors, setRegErrors] = useState({});

  // Forgot password state (Firebase hosted reset link only)
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSubmitted, setResetSubmitted] = useState(false);

  const errorRef = useRef(null);

  useEffect(() => {
    setErrorMsg('');
    setFieldErrors({});
    setSubmitting(false);
    setRegErrors({});
    setResetError('');
    setResetSubmitted(false);
  }, [mode]);

  const handleNav = (event, path) => {
    if (onNavigate && path.startsWith('/')) {
      event.preventDefault();
      onNavigate(path);
    }
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Please enter a valid work email.';
    }
    if (!password) next.password = 'Please enter your password.';
    if (Object.keys(next).length) {
      setFieldErrors(next);
      window.requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }

    setFieldErrors({});
    setErrorMsg('');
    setSubmitting(true);
    try {
      await signInEmail(email, password);
      onNavigate?.('/app');
    } catch (err) {
      setErrorMsg(friendlyFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await signInGoogle();
      onNavigate?.('/app');
    } catch (err) {
      setErrorMsg(friendlyFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (ownerName.trim().length < 2) next.ownerName = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) next.regEmail = 'Enter a valid email address.';
    if (regPassword.length < 6) next.regPassword = 'Password must be at least 6 characters.';
    if (Object.keys(next).length) {
      setRegErrors(next);
      return;
    }

    setRegErrors({});
    setErrorMsg('');
    setSubmitting(true);
    try {
      await registerOwner({ name: ownerName, email: regEmail, password: regPassword });
      onNavigate?.('/app'); // Routes to VerifyEmailScreen until verified
    } catch (err) {
      setErrorMsg(friendlyFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (event) => {
    event.preventDefault();
    const trimmed = resetEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setResetError('Please enter a valid work email address.');
      return;
    }
    setResetError('');
    setSubmitting(true);
    try {
      await sendPasswordReset(trimmed);
      setResetSubmitted(true);
    } catch (err) {
      // Keep neutral message on user-not-found to avoid email enumeration
      if (err?.code === 'auth/user-not-found') {
        setResetSubmitted(true);
      } else {
        setResetError(friendlyFirebaseError(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pine-shell">
      <a href="#auth-main" className="skip-link">Skip to form</a>

      <aside className="pine-left" aria-label="Everyday sales and operations">
        <div className="pine-photo-wrap">
          <img
            src={salesTeamImg}
            alt="Small business team collaborating around an oak desk with sales notebooks and a laptop"
            decoding="async"
            width="1152"
            height="864"
          />
          <div className="pine-photo-scrim" aria-hidden="true" />
          <div className="pine-photo-content">
            <h2 className="pine-photo-heading">Simple tools for daily sales and management.</h2>
            <div className="pine-tiles">
              {FEATURE_TILES.map((tile, idx) => (
                <div key={tile.id} className="pine-tile" style={{ animationDelay: `${160 + idx * 110}ms` }}>
                  <strong>{tile.title}</strong>
                  <span>{tile.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>

      <div className="pine-right">
        <header className="pine-header">
          <a href="/" className="pine-brand" onClick={(e) => handleNav(e, '/')} aria-label="Bizora home">
            <BrandMark className="brand-mark--sm" tone="pine" />
            <span><strong>Bizora</strong></span>
          </a>
          <a href="/" className="pine-back" onClick={(e) => handleNav(e, '/')}>
            <IconArrowLeft width={15} height={15} />
            <span>Back</span>
          </a>
        </header>

        <main id="auth-main" className="pine-main">
          {!isFirebaseConfigured && (
            <div className="pine-error-summary" role="alert" style={{ maxWidth: 430 }}>
              Firebase is not configured. Check your <strong>frontend/.env</strong> values.
            </div>
          )}

          {/* SHARED SIGN-IN VIEW */}
          {mode === 'login' && (
            <section className="pine-formbox pine-enter" aria-labelledby="login-heading">
              <h1 id="login-heading">Sign in</h1>
              <p className="pine-sub">
                Owners, managers, and staff sign in with the same account. Personal or company emails work.
              </p>

              {(errorMsg || Object.keys(fieldErrors).length > 0) && (
                <div ref={errorRef} tabIndex={-1} role="alert" className="pine-error-summary">
                  {errorMsg && <div>{errorMsg}</div>}
                  {Object.entries(fieldErrors).map(([k, msg]) => <div key={k}>{msg}</div>)}
                </div>
              )}

              <form onSubmit={handleLoginSubmit} noValidate className="pine-form">
                <div className="pine-field">
                  <label htmlFor="auth-email">Work email</label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                    }}
                    className={`pine-input ${fieldErrors.email ? 'pine-input--error' : ''}`}
                    placeholder="name@company.com"
                  />
                </div>

                <div className="pine-field">
                  <div className="pine-label-row">
                    <label htmlFor="auth-password">Password</label>
                    <a href="/reset-password" className="pine-link" onClick={(e) => handleNav(e, '/reset-password')}>
                      Forgot password?
                    </a>
                  </div>
                  <div className="pine-pass-wrap">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                      }}
                      className={`pine-input pine-input--pass ${fieldErrors.password ? 'pine-input--error' : ''}`}
                      placeholder="Enter password"
                    />
                    <button
                      type="button"
                      className="pine-eye"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      <IconEye off={showPassword} />
                    </button>
                  </div>
                </div>

                <button type="submit" className="pine-btn" disabled={submitting || !isFirebaseConfigured}>
                  <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
                  <IconArrowRight width={18} height={18} />
                </button>

                <button
                  type="button"
                  className="pine-google-btn"
                  style={{ cursor: 'pointer', opacity: 1, color: '#141c18' }}
                  disabled={submitting || !isFirebaseConfigured}
                  onClick={handleGoogle}
                >
                  <span>Continue with Google</span>
                </button>
              </form>

              <p className="pine-note">
                New business owner?{' '}
                <a href="/register" className="pine-link" onClick={(e) => handleNav(e, '/register')}>
                  Create an account
                </a>
              </p>
            </section>
          )}

          {/* OWNER REGISTRATION VIEW */}
          {mode === 'register' && (
            <section className="pine-formbox pine-enter" aria-labelledby="register-heading">
              <div className="pine-steps" aria-label="Onboarding progress">
                <span className="pine-step pine-step--active">1. Create account</span>
                <span className="pine-step">2. Verify email &amp; business</span>
              </div>
              <h1 id="register-heading">Register business</h1>
              <p className="pine-sub">
                Create your owner account first. After verifying your email, you’ll set up your business workspace.
              </p>

              {errorMsg && <div role="alert" className="pine-error-summary">{errorMsg}</div>}

              <form onSubmit={handleRegisterSubmit} noValidate className="pine-form">
                <div className="pine-field">
                  <label htmlFor="reg-owner">Owner name</label>
                  <input
                    id="reg-owner"
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className={`pine-input ${regErrors.ownerName ? 'pine-input--error' : ''}`}
                    placeholder="Ananya Mehta"
                  />
                  {regErrors.ownerName && <span className="pine-field-err">{regErrors.ownerName}</span>}
                </div>

                <div className="pine-field">
                  <label htmlFor="reg-email">Work email</label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className={`pine-input ${regErrors.regEmail ? 'pine-input--error' : ''}`}
                    placeholder="owner@company.com"
                  />
                  {regErrors.regEmail && <span className="pine-field-err">{regErrors.regEmail}</span>}
                </div>

                <div className="pine-field">
                  <label htmlFor="reg-password">Password</label>
                  <input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className={`pine-input ${regErrors.regPassword ? 'pine-input--error' : ''}`}
                    placeholder="At least 6 characters"
                  />
                  {regErrors.regPassword && <span className="pine-field-err">{regErrors.regPassword}</span>}
                </div>

                <button type="submit" className="pine-btn" disabled={submitting || !isFirebaseConfigured}>
                  <span>{submitting ? 'Creating account…' : 'Continue'}</span>
                  <IconArrowRight width={18} height={18} />
                </button>

                <button
                  type="button"
                  className="pine-google-btn"
                  style={{ cursor: 'pointer', opacity: 1, color: '#141c18' }}
                  disabled={submitting || !isFirebaseConfigured}
                  onClick={handleGoogle}
                >
                  <span>Sign up with Google</span>
                </button>
              </form>

              <p className="pine-note">
                Already have an account?{' '}
                <a href="/login" className="pine-link" onClick={(e) => handleNav(e, '/login')}>Sign in</a>
              </p>
            </section>
          )}

          {/* FORGOT PASSWORD — ONLY REQUESTS FIREBASE HOSTED RESET EMAIL */}
          {mode === 'reset-password' && (
            <section className="pine-formbox pine-enter" aria-labelledby="reset-heading">
              <div className="pine-badge">
                <IconLock width={15} height={15} />
                <span>Password recovery</span>
              </div>
              <h1 id="reset-heading">Forgot password</h1>
              <p className="pine-sub">
                Enter your email and Firebase will send you a secure link to set a new password.
              </p>

              {resetSubmitted ? (
                <div className="pine-reset-ok" role="status">
                  <IconCheckCircle width={18} height={18} />
                  <span>
                    If an account exists for <strong>{resetEmail}</strong>, a password reset link has been sent. Follow the link in your email to set a new password.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleResetSubmit} noValidate className="pine-form">
                  <div className="pine-field">
                    <label htmlFor="reset-email">Work email</label>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        if (resetError) setResetError('');
                      }}
                      className={`pine-input ${resetError ? 'pine-input--error' : ''}`}
                      placeholder="name@company.com"
                    />
                    {resetError && <span className="pine-field-err">{resetError}</span>}
                  </div>
                  <button type="submit" className="pine-btn" disabled={submitting || !isFirebaseConfigured}>
                    <span>{submitting ? 'Sending…' : 'Send reset email'}</span>
                    <IconArrowRight width={18} height={18} />
                  </button>
                </form>
              )}

              <a href="/login" className="pine-back-text" onClick={(e) => handleNav(e, '/login')}>
                <IconArrowLeft width={15} height={15} />
                <span>Back to sign in</span>
              </a>
            </section>
          )}
        </main>

        <footer className="pine-footer">
          <span>Secured with Firebase Authentication · PostgreSQL + Prisma</span>
        </footer>
      </div>
    </div>
  );
}
