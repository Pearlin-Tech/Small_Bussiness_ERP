import React, { useEffect, useRef, useState } from 'react';
import {
  BrandMark,
  IconArrowLeft,
  IconArrowRight,
  IconCheckCircle,
  IconLock,
  IconShieldCheck,
  IconUserCheck,
} from '../components/Icons';
import ownerDeskImg from '../assets/owner-desk.jpg';

const DEMO_IDENTITIES = {
  administrator: {
    role: 'Administrator',
    name: 'Ananya Mehta',
    email: 'admin@demo-erp.local',
    summary: 'Full access to business settings, taxes, user accounts, transactions, reports, and audit history.',
  },
  staff: {
    role: 'Staff',
    name: 'Rohan Patel',
    email: 'staff@demo-erp.local',
    summary: 'Focused daily access strictly to operational modules assigned by an Administrator.',
  },
};

function IconEye({ off = false }) {
  return (
    <svg
      width="18"
      height="18"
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

export function AuthPage({ mode = 'login', onNavigate }) {
  const [roleKey, setRoleKey] = useState('administrator');
  const [email, setEmail] = useState(DEMO_IDENTITIES.administrator.email);
  const [password, setPassword] = useState('demo-workspace-2026');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [signedInUser, setSignedInUser] = useState(null);

  // Reset-password form state
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSubmitted, setResetSubmitted] = useState(false);

  const errorSummaryRef = useRef(null);
  const emailInputRef = useRef(null);

  useEffect(() => {
    setErrors({});
    setSubmitting(false);
    setResetError('');
    setResetSubmitted(false);
    if (mode !== 'login') setSignedInUser(null);
  }, [mode]);

  const handleNav = (event, path) => {
    if (onNavigate && path.startsWith('/')) {
      event.preventDefault();
      onNavigate(path);
    }
  };

  const selectDemoRole = (key) => {
    setRoleKey(key);
    setEmail(DEMO_IDENTITIES[key].email);
    setPassword('demo-workspace-2026');
    setErrors({});
  };

  const handleLoginSubmit = (event) => {
    event.preventDefault();
    const nextErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = 'Enter your work email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address (for example, name@company.com).';
    }

    if (!password) {
      nextErrors.password = 'Enter your password.';
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }

    setErrors({});
    setSubmitting(true);

    // Brief accessible loading feedback representing future auth API call
    window.setTimeout(() => {
      setSubmitting(false);
      const demoProfile =
        trimmedEmail.toLowerCase().includes('staff')
          ? DEMO_IDENTITIES.staff
          : DEMO_IDENTITIES[roleKey];
      setSignedInUser({
        ...demoProfile,
        email: trimmedEmail,
        remember,
      });
    }, 520);
  };

  const handleResetSubmit = (event) => {
    event.preventDefault();
    const trimmed = resetEmail.trim();
    if (!trimmed) {
      setResetError('Enter your registered work email address.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setResetError('Enter a valid email address.');
      return;
    }
    setResetError('');
    setResetSubmitted(true);
  };

  const errorList = Object.entries(errors);

  return (
    <div className="auth-shell">
      <a href="#auth-main" className="skip-link">
        Skip to sign-in form
      </a>

      {/* Left Column — Light Theme Authentication Form */}
      <div className="auth-pane">
        <header className="auth-topbar">
          <a
            href="/"
            className="auth-brand"
            onClick={(event) => handleNav(event, '/')}
            aria-label="Small Business ERP home"
          >
            <BrandMark className="brand-mark--sm" />
            <span>
              Small Business <strong>ERP</strong>
            </span>
          </a>

          <a
            href="/"
            className="auth-back-link"
            onClick={(event) => handleNav(event, '/')}
          >
            <IconArrowLeft width={15} height={15} />
            <span>Back to home</span>
          </a>
        </header>

        <main id="auth-main" className="auth-main">
          {/* SIGNED-IN DEMO CONFIRMATION */}
          {signedInUser && (
            <section className="auth-card auth-animate" aria-live="polite">
              <div className="auth-status-icon auth-status-icon--success" aria-hidden="true">
                <IconCheckCircle width={24} height={24} />
              </div>
              <span className="auth-eyebrow">Demo Session Active</span>
              <h1 className="auth-title">Welcome, {signedInUser.name}</h1>
              <p className="auth-subtitle">
                You are previewing Stage 2 authentication as <strong>{signedInUser.role}</strong> ({signedInUser.email}).
                The Stage 3 management workspace is queued next and awaiting approval.
              </p>

              <div className="auth-summary-box">
                <div className="auth-summary-row">
                  <span>Role</span>
                  <strong>{signedInUser.role}</strong>
                </div>
                <div className="auth-summary-row">
                  <span>Access scope</span>
                  <strong>{signedInUser.role === 'Administrator' ? 'All 10 modules + Settings' : 'Assigned operations only'}</strong>
                </div>
                <div className="auth-summary-row">
                  <span>Defaults</span>
                  <strong>INR · Asia/Kolkata</strong>
                </div>
              </div>

              <div className="auth-action-stack">
                <button
                  type="button"
                  className="auth-submit"
                  onClick={() => setSignedInUser(null)}
                >
                  <span>Sign out of demo session</span>
                </button>
                <a
                  href="/"
                  className="auth-secondary-btn"
                  onClick={(event) => handleNav(event, '/')}
                >
                  Return to public homepage
                </a>
              </div>
            </section>
          )}

          {/* LOGIN VIEW */}
          {!signedInUser && mode === 'login' && (
            <section className="auth-card auth-animate" aria-labelledby="login-heading">
              <span className="auth-eyebrow">Stage 2 · Workspace Access</span>
              <h1 id="login-heading" className="auth-title">
                Sign in to your workspace
              </h1>
              <p className="auth-subtitle">
                Enter your Administrator-provisioned credentials. Public self-registration is disabled in this ERP.
              </p>

              {/* Demo Identity Quick-Fill Switcher */}
              <div className="demo-switcher" role="group" aria-label="Demo identity quick fill">
                <div className="demo-switcher__head">
                  <span>Demo preview identity</span>
                  <span className="demo-pill">Not live auth</span>
                </div>
                <div className="demo-tabs">
                  <button
                    type="button"
                    aria-pressed={roleKey === 'administrator'}
                    className={`demo-tab ${roleKey === 'administrator' ? 'demo-tab--active' : ''}`}
                    onClick={() => selectDemoRole('administrator')}
                  >
                    <IconShieldCheck width={15} height={15} />
                    <span>Administrator</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={roleKey === 'staff'}
                    className={`demo-tab ${roleKey === 'staff' ? 'demo-tab--active' : ''}`}
                    onClick={() => selectDemoRole('staff')}
                  >
                    <IconUserCheck width={15} height={15} />
                    <span>Staff</span>
                  </button>
                </div>
                <p className="demo-switcher__note">{DEMO_IDENTITIES[roleKey].summary}</p>
              </div>

              {/* Linked accessible error summary */}
              {errorList.length > 0 && (
                <div
                  ref={errorSummaryRef}
                  tabIndex={-1}
                  role="alert"
                  className="auth-error-summary"
                >
                  <strong>Please fix {errorList.length} field{errorList.length > 1 ? 's' : ''}:</strong>
                  <ul>
                    {errorList.map(([field, message]) => (
                      <li key={field}>
                        <a href={`#auth-${field}`}>{message}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} noValidate className="auth-form">
                <div className="auth-field">
                  <label htmlFor="auth-email">Work email</label>
                  <input
                    ref={emailInputRef}
                    id="auth-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'auth-email-error' : undefined}
                    className={`auth-input ${errors.email ? 'auth-input--invalid' : ''}`}
                    placeholder="you@company.com"
                  />
                  {errors.email && (
                    <span id="auth-email-error" className="auth-field-error">
                      {errors.email}
                    </span>
                  )}
                </div>

                <div className="auth-field">
                  <div className="auth-label-row">
                    <label htmlFor="auth-password">Password</label>
                    <a
                      href="/reset-password"
                      className="auth-inline-link"
                      onClick={(event) => handleNav(event, '/reset-password')}
                    >
                      Forgot password?
                    </a>
                  </div>
                  <div className="auth-password-wrap">
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                      }}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'auth-password-error' : undefined}
                      className={`auth-input auth-input--password ${errors.password ? 'auth-input--invalid' : ''}`}
                      placeholder="Enter your password"
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      <IconEye off={showPassword} />
                    </button>
                  </div>
                  {errors.password && (
                    <span id="auth-password-error" className="auth-field-error">
                      {errors.password}
                    </span>
                  )}
                </div>

                <label className="auth-checkbox">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                  <span>Keep session active on this device</span>
                </label>

                <button
                  type="submit"
                  className="auth-submit"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <span className="auth-spinner" aria-hidden="true" />
                      <span>Verifying demo credentials</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in as {DEMO_IDENTITIES[roleKey].role}</span>
                      <IconArrowRight width={16} height={16} />
                    </>
                  )}
                </button>
              </form>

              <div className="auth-footer-links">
                <a
                  href="/session-expired"
                  onClick={(event) => handleNav(event, '/session-expired')}
                >
                  Preview expired-session state
                </a>
                <span aria-hidden="true">·</span>
                <span>Need an account? Contact your Administrator</span>
              </div>
            </section>
          )}

          {/* ADMINISTRATOR-ASSISTED PASSWORD RESET VIEW */}
          {!signedInUser && mode === 'reset-password' && (
            <section className="auth-card auth-animate" aria-labelledby="reset-heading">
              <div className="auth-status-icon" aria-hidden="true">
                <IconLock width={22} height={22} />
              </div>
              <span className="auth-eyebrow">Administrator-Assisted Reset</span>
              <h1 id="reset-heading" className="auth-title">
                Request a password reset
              </h1>
              <p className="auth-subtitle">
                To keep accounts protected, password resets are approved and issued by a business Administrator inside Settings.
              </p>

              {resetSubmitted ? (
                <div className="auth-reset-done" role="status">
                  <IconCheckCircle width={20} height={20} />
                  <div>
                    <strong>Demo reset request logged</strong>
                    <p>
                      A sample reset ticket has been recorded for <strong>{resetEmail}</strong>. No external email was sent because backend APIs are not connected yet.
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleResetSubmit} noValidate className="auth-form">
                  <div className="auth-field">
                    <label htmlFor="reset-email">Work email</label>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(event) => {
                        setResetEmail(event.target.value);
                        if (resetError) setResetError('');
                      }}
                      aria-invalid={Boolean(resetError)}
                      className={`auth-input ${resetError ? 'auth-input--invalid' : ''}`}
                      placeholder="name@company.com"
                    />
                    {resetError && <span className="auth-field-error">{resetError}</span>}
                  </div>
                  <button type="submit" className="auth-submit">
                    <span>Submit reset request</span>
                    <IconArrowRight width={16} height={16} />
                  </button>
                </form>
              )}

              <a
                href="/login"
                className="auth-secondary-btn"
                onClick={(event) => handleNav(event, '/login')}
              >
                <IconArrowLeft width={15} height={15} />
                <span>Back to sign in</span>
              </a>
            </section>
          )}

          {/* SESSION EXPIRED VIEW */}
          {!signedInUser && mode === 'session-expired' && (
            <section className="auth-card auth-animate" aria-labelledby="expired-heading">
              <div className="auth-status-icon auth-status-icon--warn" aria-hidden="true">
                <IconLock width={22} height={22} />
              </div>
              <span className="auth-eyebrow">Security Notice</span>
              <h1 id="expired-heading" className="auth-title">
                Your session has expired
              </h1>
              <p className="auth-subtitle">
                For your business data’s protection, inactive sessions automatically expire. Unsaved drafts are preserved locally where supported when connected.
              </p>

              <div className="auth-action-stack">
                <a
                  href="/login"
                  className="auth-submit"
                  onClick={(event) => handleNav(event, '/login')}
                >
                  <span>Sign in again</span>
                  <IconArrowRight width={16} height={16} />
                </a>
                <a
                  href="/"
                  className="auth-secondary-btn"
                  onClick={(event) => handleNav(event, '/')}
                >
                  Back to public homepage
                </a>
              </div>
            </section>
          )}
        </main>

        <footer className="auth-bottom">
          <span>Small Business ERP · Proposed defaults: INR · Asia/Kolkata</span>
          <span>Stage 2 preview</span>
        </footer>
      </div>

      {/* Right Column — Calm Light Architectural Preview Showcase */}
      <aside className="auth-showcase" aria-label="Workspace overview highlights">
        <div className="auth-showcase__inner">
          <div className="auth-showcase__badge">
            <span className="auth-badge-dot" aria-hidden="true" />
            <span>Light Workspace Ready</span>
          </div>

          <h2 className="auth-showcase__title">
            One calm workspace for everyday operations.
          </h2>
          <p className="auth-showcase__copy">
            Customers, inventory, purchasing, invoicing, payments, expenses, and six CSV-exportable reports—governed by role-based access.
          </p>

          <figure className="auth-photo-card">
            <img
              src={ownerDeskImg}
              alt="Small business owner standing near a sunlit studio window reviewing a notebook and tablet"
              decoding="async"
              width="1152"
              height="864"
            />
          </figure>

          <div className="auth-metric-strip">
            <div>
              <strong className="tabular">10</strong>
              <span>MVP Modules</span>
            </div>
            <div>
              <strong className="tabular">6</strong>
              <span>CSV Reports</span>
            </div>
            <div>
              <strong className="tabular">2</strong>
              <span>User Roles</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
