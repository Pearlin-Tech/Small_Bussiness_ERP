import React, { useEffect, useRef, useState } from 'react';
import {
  BrandMark,
  IconArrowLeft,
  IconArrowRight,
  IconCheckCircle,
  IconLock,
} from '../components/Icons';
import salesTeamImg from '../assets/team-playbook.jpg';

const DEMO_BUSINESSES = [
  { id: 'aarav', name: 'Aarav Traders', role: 'Owner', location: 'Ahmedabad · INR' },
  { id: 'mehta', name: 'Mehta Hardware', role: 'Manager', location: 'Surat · INR' },
];

/**
 * Quiet smart role detection from email/username (demo heuristic only).
 * Supports Owner (Administrator), Manager, Sales Staff, Purchasing Staff,
 * and multi-business demo membership (`multi@demo.local`).
 */
function detectAccount(identifier) {
  const val = identifier.trim().toLowerCase();
  if (!val) return null;
  if (val.startsWith('multi') || val.includes('multi@')) {
    return {
      key: 'administrator',
      label: 'Multiple businesses (2)',
      name: 'Priya Sharma',
      scope: 'Choose a business workspace after sign-in',
      businesses: DEMO_BUSINESSES,
    };
  }
  if (val.startsWith('owner') || val.startsWith('admin') || val.includes('owner@') || val.includes('admin@')) {
    return {
      key: 'administrator',
      label: 'Business Owner',
      name: 'Ananya Mehta',
      scope: 'Administrator access — settings, team members, and all operations',
      businesses: [{ id: 'aarav', name: 'Aarav Traders', role: 'Owner', location: 'Ahmedabad · INR' }],
    };
  }
  if (val.startsWith('manager') || val.includes('manager@')) {
    return {
      key: 'staff',
      label: 'Manager',
      name: 'Karan Desai',
      scope: 'Assigned operational modules granted by the owner',
      businesses: [{ id: 'aarav', name: 'Aarav Traders', role: 'Manager', location: 'Ahmedabad · INR' }],
    };
  }
  if (val.startsWith('sales') || val.includes('sales@')) {
    return {
      key: 'staff',
      label: 'Sales Staff',
      name: 'Neha Joshi',
      scope: 'Assigned sales invoices and customer records',
      businesses: [{ id: 'aarav', name: 'Aarav Traders', role: 'Sales Staff', location: 'Ahmedabad · INR' }],
    };
  }
  if (val.startsWith('purchasing') || val.startsWith('staff') || val.includes('staff@') || val.includes('purchasing@')) {
    return {
      key: 'staff',
      label: 'Purchasing Staff',
      name: 'Rohan Patel',
      scope: 'Assigned purchasing, receiving, and inventory functions',
      businesses: [{ id: 'aarav', name: 'Aarav Traders', role: 'Purchasing Staff', location: 'Ahmedabad · INR' }],
    };
  }
  return null;
}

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
  {
    id: 'sales',
    title: 'Sales & Billing',
    text: 'Draft, edit, and issue invoices cleanly.',
  },
  {
    id: 'stock',
    title: 'Stock Control',
    text: 'Track every receipt and low-stock item.',
  },
  {
    id: 'ledger',
    title: 'Daily Balances',
    text: 'Keep customer and supplier dues clear.',
  },
];

export function AuthPage({ mode = 'login', onNavigate, onEnterWorkspace }) {
  // Sign-in state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [signedInUser, setSignedInUser] = useState(null);
  const [selectedBusiness, setSelectedBusiness] = useState(null);

  // Register business state
  const [bizName, setBizName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [regErrors, setRegErrors] = useState({});
  const [regDone, setRegDone] = useState(false);

  // Forgot / reset password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSubmitted, setResetSubmitted] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newPassError, setNewPassError] = useState('');
  const [newPassDone, setNewPassDone] = useState(false);

  const errorSummaryRef = useRef(null);
  const detected = detectAccount(identifier);

  useEffect(() => {
    setErrors({});
    setSubmitting(false);
    setRegErrors({});
    setRegDone(false);
    setResetError('');
    setResetSubmitted(false);
    setNewPassError('');
    setNewPassDone(false);
    if (mode !== 'login') {
      setSignedInUser(null);
      setSelectedBusiness(null);
    }
  }, [mode]);

  const handleNav = (event, path) => {
    if (onNavigate && path.startsWith('/')) {
      event.preventDefault();
      onNavigate(path);
    }
  };

  const handleLoginSubmit = (event) => {
    event.preventDefault();
    const next = {};
    const trimmed = identifier.trim();

    if (!trimmed) {
      next.identifier = 'Please enter your work email or username.';
    } else if (trimmed.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      next.identifier = 'Please enter a valid email address.';
    }
    if (!password) {
      next.password = 'Please enter your password.';
    } else if (password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }

    if (Object.keys(next).length > 0) {
      setErrors(next);
      window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }

    setErrors({});
    setSubmitting(true);

    window.setTimeout(() => {
      setSubmitting(false);
      const account = detected || {
        key: 'staff',
        label: 'Sales Staff',
        name: trimmed.split('@')[0] || 'Team Member',
        scope: 'Assigned operational modules only (demo fallback)',
        businesses: [{ id: 'aarav', name: 'Aarav Traders', role: 'Sales Staff', location: 'Ahmedabad · INR' }],
      };
      setSignedInUser({ ...account, email: trimmed });
      if (account.businesses.length === 1) {
        setSelectedBusiness(account.businesses[0]);
      } else {
        setSelectedBusiness(null);
      }
    }, 520);
  };

  const handleRegisterSubmit = (event) => {
    event.preventDefault();
    const next = {};
    if (!bizName.trim()) next.bizName = 'Enter your business name.';
    if (!ownerName.trim()) next.ownerName = 'Enter the owner name.';
    const emailTrim = ownerEmail.trim();
    if (!emailTrim) next.ownerEmail = 'Enter your work email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      next.ownerEmail = 'Enter a valid email address.';
    }
    if (Object.keys(next).length > 0) {
      setRegErrors(next);
      return;
    }
    setRegErrors({});
    setRegDone(true);
  };

  const handleResetSubmit = (event) => {
    event.preventDefault();
    const trimmed = resetEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setResetError('Please enter a valid work email address.');
      return;
    }
    setResetError('');
    setResetSubmitted(true);
  };

  const handleNewPassSubmit = (event) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setNewPassError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setNewPassError('Passwords do not match.');
      return;
    }
    setNewPassError('');
    setNewPassDone(true);
  };

  const errorList = Object.entries(errors);
  const needsBusinessPick = signedInUser && signedInUser.businesses.length > 1 && !selectedBusiness;

  return (
    <div className="pine-shell">
      <a href="#auth-main" className="skip-link">
        Skip to form
      </a>

      {/* LEFT SIDE — Sales & Management Photo + Animated Interactive Boxes */}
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
            <h2 className="pine-photo-heading">
              Simple tools for daily sales and management.
            </h2>

            <div className="pine-tiles">
              {FEATURE_TILES.map((tile, idx) => (
                <div
                  key={tile.id}
                  className="pine-tile"
                  style={{ animationDelay: `${160 + idx * 110}ms` }}
                >
                  <strong>{tile.title}</strong>
                  <span>{tile.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* RIGHT SIDE — Minimal Warm-Ivory Auth Form */}
      <div className="pine-right">
        <header className="pine-header">
          <a
            href="/"
            className="pine-brand"
            onClick={(event) => handleNav(event, '/')}
            aria-label="Bizora home"
          >
            <BrandMark className="brand-mark--sm" tone="pine" />
            <span>
              <strong>Bizora</strong>
            </span>
          </a>

          <a
            href="/"
            className="pine-back"
            onClick={(event) => handleNav(event, '/')}
          >
            <IconArrowLeft width={15} height={15} />
            <span>Back</span>
          </a>
        </header>

        <main id="auth-main" className="pine-main">
          {/* MULTI-BUSINESS SELECTOR */}
          {needsBusinessPick && (
            <section className="pine-formbox pine-enter" aria-labelledby="pick-biz-heading">
              <div className="pine-badge">
                <span>2 workspaces found</span>
              </div>
              <h1 id="pick-biz-heading">Choose a business</h1>
              <p className="pine-sub">
                Your account belongs to multiple businesses. Each workspace keeps its records separate.
              </p>

              <div className="pine-biz-list">
                {signedInUser.businesses.map((biz) => (
                  <button
                    key={biz.id}
                    type="button"
                    className="pine-biz-item"
                    onClick={() => setSelectedBusiness(biz)}
                  >
                    <div>
                      <strong>{biz.name}</strong>
                      <span>{biz.role} · {biz.location}</span>
                    </div>
                    <IconArrowRight width={17} height={17} />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* SIGNED-IN WORKSPACE CONFIRMATION */}
          {signedInUser && selectedBusiness && (
            <section className="pine-formbox pine-enter" aria-live="polite">
              <div className="pine-badge pine-badge--ok">
                <IconCheckCircle width={16} height={16} />
                <span>Demo session active</span>
              </div>
              <h1>Welcome, {signedInUser.name}</h1>
              <p className="pine-sub">
                Opened <strong>{selectedBusiness.name}</strong> as <strong>{selectedBusiness.role}</strong>.
              </p>

              <div className="pine-session">
                <div>
                  <span>Business</span>
                  <strong>{selectedBusiness.name}</strong>
                </div>
                <div>
                  <span>Role</span>
                  <strong>{selectedBusiness.role}</strong>
                </div>
                <div>
                  <span>Access</span>
                  <strong>{signedInUser.scope}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {onEnterWorkspace && (
                  <button
                    type="button"
                    className="pine-btn"
                    onClick={() => {
                      const roleMap = {
                        Owner: 'owner',
                        Manager: 'manager',
                        'Sales Staff': 'sales',
                        'Purchasing Staff': 'purchasing',
                      };
                      const role = roleMap[selectedBusiness.role] || 'owner';
                      onEnterWorkspace({
                        name: signedInUser.name,
                        email: signedInUser.email,
                        role,
                        roleLabel: selectedBusiness.role,
                        businessId: selectedBusiness.id,
                        businessIds: signedInUser.businesses.map((b) => b.id),
                      });
                    }}
                  >
                    <span>Open workspace</span>
                    <IconArrowRight width={18} height={18} />
                  </button>
                )}
                <button
                  type="button"
                  className={onEnterWorkspace ? 'pine-google-btn' : 'pine-btn'}
                  style={onEnterWorkspace ? { cursor: 'pointer', color: '#1e4d3b', opacity: 1 } : undefined}
                  onClick={() => {
                    setSignedInUser(null);
                    setSelectedBusiness(null);
                    setPassword('');
                  }}
                >
                  <span>Sign out</span>
                </button>
              </div>
            </section>
          )}

          {/* SHARED SIGN-IN VIEW */}
          {!signedInUser && mode === 'login' && (
            <section className="pine-formbox pine-enter" aria-labelledby="login-heading">
              <h1 id="login-heading">Sign in</h1>
              <p className="pine-sub">
                Owners, managers, and staff sign in with the same work account.
              </p>

              {errorList.length > 0 && (
                <div
                  ref={errorSummaryRef}
                  tabIndex={-1}
                  role="alert"
                  className="pine-error-summary"
                >
                  {errorList.map(([key, msg]) => (
                    <div key={key}>{msg}</div>
                  ))}
                </div>
              )}

              <form onSubmit={handleLoginSubmit} noValidate className="pine-form">
                <div className="pine-field">
                  <label htmlFor="auth-email">Work email</label>
                  <input
                    id="auth-email"
                    name="email"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(event) => {
                      setIdentifier(event.target.value);
                      if (errors.identifier) setErrors((p) => ({ ...p, identifier: undefined }));
                    }}
                    aria-invalid={Boolean(errors.identifier)}
                    aria-describedby={errors.identifier ? 'auth-email-err' : undefined}
                    className={`pine-input ${errors.identifier ? 'pine-input--error' : ''}`}
                    placeholder="name@company.com"
                  />
                  {errors.identifier && (
                    <span id="auth-email-err" className="pine-field-err">
                      {errors.identifier}
                    </span>
                  )}
                  {!errors.identifier && detected && (
                    <span
                      className={`pine-role-hint pine-role-hint--${detected.key}`}
                      role="status"
                    >
                      <i aria-hidden="true" />
                      {detected.label}
                    </span>
                  )}
                </div>

                <div className="pine-field">
                  <div className="pine-label-row">
                    <label htmlFor="auth-password">Password</label>
                    <a
                      href="/reset-password"
                      className="pine-link"
                      onClick={(event) => handleNav(event, '/reset-password')}
                    >
                      Forgot password?
                    </a>
                  </div>
                  <div className="pine-pass-wrap">
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                      }}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'auth-pass-err' : undefined}
                      className={`pine-input pine-input--pass ${errors.password ? 'pine-input--error' : ''}`}
                      placeholder="Enter password"
                    />
                    <button
                      type="button"
                      className="pine-eye"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      <IconEye off={showPassword} />
                    </button>
                  </div>
                  {errors.password && (
                    <span id="auth-pass-err" className="pine-field-err">
                      {errors.password}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  className="pine-btn"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <span className="pine-spinner" aria-hidden="true" />
                      <span>Signing in…</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in</span>
                      <IconArrowRight width={18} height={18} />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="pine-google-btn"
                  disabled
                  title="Google sign-in is planned as a future option"
                >
                  <span>Continue with Google (coming soon)</span>
                </button>
              </form>

              <p className="pine-note">
                New business?{' '}
                <a
                  href="/register"
                  className="pine-link"
                  onClick={(event) => handleNav(event, '/register')}
                >
                  Register business
                </a>
                {' · '}Demo: <strong>owner@demo.local</strong>, <strong>sales@demo.local</strong>, or <strong>multi@demo.local</strong>
              </p>
            </section>
          )}

          {/* REGISTER BUSINESS VIEW */}
          {!signedInUser && mode === 'register' && (
            <section className="pine-formbox pine-enter" aria-labelledby="register-heading">
              <div className="pine-steps" aria-label="Onboarding progress">
                <span className={!regDone ? 'pine-step pine-step--active' : 'pine-step'}>
                  1. Business details
                </span>
                <span className={regDone ? 'pine-step pine-step--active' : 'pine-step'}>
                  2. Confirmation
                </span>
              </div>

              {regDone ? (
                <>
                  <div className="pine-badge pine-badge--ok">
                    <IconCheckCircle width={16} height={16} />
                    <span>Demo workspace requested</span>
                  </div>
                  <h1 id="register-heading">You’re on the list</h1>
                  <p className="pine-sub">
                    <strong>{bizName}</strong> has been prepared for owner <strong>{ownerName}</strong> ({ownerEmail}). Real provisioning connects with PostgreSQL and Prisma in backend integration.
                  </p>
                  <a
                    href="/login"
                    className="pine-btn"
                    onClick={(event) => handleNav(event, '/login')}
                  >
                    <span>Go to sign in</span>
                    <IconArrowRight width={18} height={18} />
                  </a>
                </>
              ) : (
                <>
                  <h1 id="register-heading">Register business</h1>
                  <p className="pine-sub">
                    Create a separate workspace for your business. Employees can be invited later under Settings → Team members.
                  </p>

                  <form onSubmit={handleRegisterSubmit} noValidate className="pine-form">
                    <div className="pine-field">
                      <label htmlFor="reg-biz">Business name</label>
                      <input
                        id="reg-biz"
                        type="text"
                        value={bizName}
                        onChange={(e) => {
                          setBizName(e.target.value);
                          if (regErrors.bizName) setRegErrors((p) => ({ ...p, bizName: undefined }));
                        }}
                        aria-invalid={Boolean(regErrors.bizName)}
                        className={`pine-input ${regErrors.bizName ? 'pine-input--error' : ''}`}
                        placeholder="Aarav Traders"
                      />
                      {regErrors.bizName && <span className="pine-field-err">{regErrors.bizName}</span>}
                    </div>

                    <div className="pine-field">
                      <label htmlFor="reg-owner">Owner name</label>
                      <input
                        id="reg-owner"
                        type="text"
                        value={ownerName}
                        onChange={(e) => {
                          setOwnerName(e.target.value);
                          if (regErrors.ownerName) setRegErrors((p) => ({ ...p, ownerName: undefined }));
                        }}
                        aria-invalid={Boolean(regErrors.ownerName)}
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
                        value={ownerEmail}
                        onChange={(e) => {
                          setOwnerEmail(e.target.value);
                          if (regErrors.ownerEmail) setRegErrors((p) => ({ ...p, ownerEmail: undefined }));
                        }}
                        aria-invalid={Boolean(regErrors.ownerEmail)}
                        className={`pine-input ${regErrors.ownerEmail ? 'pine-input--error' : ''}`}
                        placeholder="owner@company.com"
                      />
                      {regErrors.ownerEmail && <span className="pine-field-err">{regErrors.ownerEmail}</span>}
                    </div>

                    <button type="submit" className="pine-btn">
                      <span>Continue</span>
                      <IconArrowRight width={18} height={18} />
                    </button>
                  </form>

                  <p className="pine-note">
                    Already registered?{' '}
                    <a
                      href="/login"
                      className="pine-link"
                      onClick={(event) => handleNav(event, '/login')}
                    >
                      Sign in
                    </a>
                  </p>
                </>
              )}
            </section>
          )}

          {/* FORGOT PASSWORD — NEUTRAL RECOVERY REQUEST */}
          {!signedInUser && mode === 'reset-password' && (
            <section className="pine-formbox pine-enter" aria-labelledby="reset-heading">
              <div className="pine-badge">
                <IconLock width={15} height={15} />
                <span>Password recovery</span>
              </div>
              <h1 id="reset-heading">Forgot password</h1>
              <p className="pine-sub">
                Enter your work email and we’ll explain the next step for resetting your access.
              </p>

              {resetSubmitted ? (
                <>
                  <div className="pine-reset-ok" role="status">
                    <IconCheckCircle width={18} height={18} />
                    <span>
                      If an account matches <strong>{resetEmail}</strong>, recovery instructions will be sent. (Demo preview — no email sent.)
                    </span>
                  </div>
                  <div className="pine-demo-links">
                    <a
                      href="/reset-link"
                      className="pine-link"
                      onClick={(event) => handleNav(event, '/reset-link')}
                    >
                      Preview reset screen
                    </a>
                    <span aria-hidden="true">·</span>
                    <a
                      href="/reset-expired"
                      className="pine-link"
                      onClick={(event) => handleNav(event, '/reset-expired')}
                    >
                      Preview expired link
                    </a>
                  </div>
                </>
              ) : (
                <form onSubmit={handleResetSubmit} noValidate className="pine-form">
                  <div className="pine-field">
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
                      className={`pine-input ${resetError ? 'pine-input--error' : ''}`}
                      placeholder="name@company.com"
                    />
                    {resetError && <span className="pine-field-err">{resetError}</span>}
                  </div>
                  <button type="submit" className="pine-btn">
                    <span>Send recovery request</span>
                    <IconArrowRight width={18} height={18} />
                  </button>
                </form>
              )}

              <a
                href="/login"
                className="pine-back-text"
                onClick={(event) => handleNav(event, '/login')}
              >
                <IconArrowLeft width={15} height={15} />
                <span>Back to sign in</span>
              </a>
            </section>
          )}

          {/* PASSWORD RESET LINK SCREEN -> COMPLETED RESET */}
          {!signedInUser && mode === 'reset-link' && (
            <section className="pine-formbox pine-enter" aria-labelledby="newpass-heading">
              {newPassDone ? (
                <>
                  <div className="pine-badge pine-badge--ok">
                    <IconCheckCircle width={16} height={16} />
                    <span>Password updated</span>
                  </div>
                  <h1 id="newpass-heading">Reset complete</h1>
                  <p className="pine-sub">
                    Your demo password reset is finished. You can return to sign in.
                  </p>
                  <a
                    href="/login"
                    className="pine-btn"
                    onClick={(event) => handleNav(event, '/login')}
                  >
                    <span>Return to sign in</span>
                    <IconArrowRight width={18} height={18} />
                  </a>
                </>
              ) : (
                <>
                  <h1 id="newpass-heading">Set new password</h1>
                  <p className="pine-sub">Choose a strong password for your account.</p>
                  <form onSubmit={handleNewPassSubmit} noValidate className="pine-form">
                    <div className="pine-field">
                      <label htmlFor="new-pass">New password</label>
                      <input
                        id="new-pass"
                        type="password"
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (newPassError) setNewPassError('');
                        }}
                        className="pine-input"
                        placeholder="At least 8 characters"
                      />
                    </div>
                    <div className="pine-field">
                      <label htmlFor="confirm-pass">Confirm password</label>
                      <input
                        id="confirm-pass"
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (newPassError) setNewPassError('');
                        }}
                        className="pine-input"
                        placeholder="Repeat new password"
                      />
                      {newPassError && <span className="pine-field-err">{newPassError}</span>}
                    </div>
                    <button type="submit" className="pine-btn">
                      <span>Save password</span>
                      <IconArrowRight width={18} height={18} />
                    </button>
                  </form>
                </>
              )}
            </section>
          )}

          {/* EXPIRED RESET LINK SCREEN */}
          {!signedInUser && mode === 'reset-expired' && (
            <section className="pine-formbox pine-enter" aria-labelledby="link-exp-heading">
              <div className="pine-badge pine-badge--warn">
                <IconLock width={15} height={15} />
                <span>Link expired</span>
              </div>
              <h1 id="link-exp-heading">Reset link expired</h1>
              <p className="pine-sub">
                For security, recovery links expire after a short period. Request a new link to continue.
              </p>
              <a
                href="/reset-password"
                className="pine-btn"
                onClick={(event) => handleNav(event, '/reset-password')}
              >
                <span>Request a new link</span>
                <IconArrowRight width={18} height={18} />
              </a>
            </section>
          )}

          {/* SESSION EXPIRED VIEW */}
          {!signedInUser && mode === 'session-expired' && (
            <section className="pine-formbox pine-enter" aria-labelledby="expired-heading">
              <div className="pine-badge pine-badge--warn">
                <IconLock width={15} height={15} />
                <span>Session expired</span>
              </div>
              <h1 id="expired-heading">Sign in again</h1>
              <p className="pine-sub">
                You were signed out after a period of inactivity.
              </p>
              <a
                href="/login"
                className="pine-btn"
                onClick={(event) => handleNav(event, '/login')}
              >
                <span>Sign in</span>
                <IconArrowRight width={18} height={18} />
              </a>
            </section>
          )}
        </main>

        <footer className="pine-footer">
          <span>Demo data only · Planned backend: PostgreSQL + Prisma</span>
          <a
            href="/session-expired"
            onClick={(event) => handleNav(event, '/session-expired')}
          >
            Session info
          </a>
        </footer>
      </div>
    </div>
  );
}
