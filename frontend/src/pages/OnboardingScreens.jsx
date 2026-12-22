import React, { useState } from 'react';
import { BrandMark, IconArrowRight, IconCheckCircle, IconLock } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import salesTeamImg from '../assets/team-playbook.jpg';

function GateShell({ children }) {
  const { signOut } = useAuth();
  return (
    <div className="pine-shell">
      <aside className="pine-left" aria-label="Bizora workspace">
        <div className="pine-photo-wrap">
          <img
            src={salesTeamImg}
            alt="Small business team collaborating around an oak desk"
            decoding="async"
            width="1152"
            height="864"
          />
          <div className="pine-photo-scrim" aria-hidden="true" />
          <div className="pine-photo-content">
            <h2 className="pine-photo-heading">One calm workspace for your entire team.</h2>
          </div>
        </div>
      </aside>

      <div className="pine-right">
        <header className="pine-header">
          <div className="pine-brand">
            <BrandMark className="brand-mark--sm" tone="pine" />
            <span><strong>Bizora</strong></span>
          </div>
          <button type="button" className="pine-back" onClick={signOut}>
            Sign out
          </button>
        </header>
        <main className="pine-main">{children}</main>
        <footer className="pine-footer">
          <span>Secured with Firebase Authentication · PostgreSQL + Prisma</span>
        </footer>
      </div>
    </div>
  );
}

export function VerifyEmailScreen() {
  const { fbUser, resendVerification, refreshVerificationStatus } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleResend = async () => {
    setBusy(true); setMsg(''); setErr('');
    try {
      await resendVerification();
      setMsg('Verification email sent. Check your inbox and spam folder.');
    } catch (e) {
      setErr(e.message || 'Could not resend verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true); setMsg(''); setErr('');
    try {
      const verified = await refreshVerificationStatus();
      if (!verified) setMsg('Still waiting for email verification. Click the link in your email first.');
    } catch (e) {
      setErr(e.message || 'Could not refresh status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GateShell>
      <section className="pine-formbox pine-enter">
        <div className="pine-badge">
          <IconLock width={15} height={15} />
          <span>Email verification required</span>
        </div>
        <h1>Verify your email</h1>
        <p className="pine-sub">
          We sent a verification link to <strong>{fbUser?.email}</strong>. Click it, then press the button below.
        </p>

        {msg && <div className="pine-reset-ok" role="status"><IconCheckCircle width={16} height={16} /><span>{msg}</span></div>}
        {err && <div className="pine-error-summary" role="alert">{err}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button type="button" className="pine-btn" disabled={busy} onClick={handleRefresh}>
            <span>{busy ? 'Checking…' : "I've verified — continue"}</span>
            <IconArrowRight width={18} height={18} />
          </button>
          <button type="button" className="pine-google-btn" style={{ cursor: 'pointer', opacity: 1, color: '#1e4d3b' }} disabled={busy} onClick={handleResend}>
            <span>Resend verification email</span>
          </button>
        </div>
      </section>
    </GateShell>
  );
}

export function SetupBusinessScreen() {
  const { fbUser, setupBusiness } = useAuth();
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('Ahmedabad');
  const [ownerName, setOwnerName] = useState(fbUser?.displayName || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (businessName.trim().length < 2) {
      setErr('Please enter your business name.');
      return;
    }
    setBusy(true); setErr('');
    try {
      await setupBusiness({
        businessName: businessName.trim(),
        city: city.trim() || 'Ahmedabad',
        ownerName: ownerName.trim() || undefined,
      });
    } catch (error) {
      setErr(error.message || 'Could not create your business.');
      setBusy(false);
    }
  };

  return (
    <GateShell>
      <section className="pine-formbox pine-enter">
        <div className="pine-badge pine-badge--ok">
          <IconCheckCircle width={15} height={15} />
          <span>Email verified</span>
        </div>
        <h1>Set up your business</h1>
        <p className="pine-sub">
          Create your isolated business workspace. You will be assigned as the Business Owner.
        </p>

        {err && <div className="pine-error-summary" role="alert">{err}</div>}

        <form onSubmit={handleSubmit} className="pine-form" noValidate>
          <div className="pine-field">
            <label htmlFor="setup-biz">Business name</label>
            <input id="setup-biz" className="pine-input" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Aarav Traders" />
          </div>
          <div className="pine-field">
            <label htmlFor="setup-owner">Owner name</label>
            <input id="setup-owner" className="pine-input" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Ananya Mehta" />
          </div>
          <div className="pine-field">
            <label htmlFor="setup-city">City</label>
            <input id="setup-city" className="pine-input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ahmedabad" />
          </div>
          <button type="submit" className="pine-btn" disabled={busy}>
            <span>{busy ? 'Creating workspace…' : 'Create business workspace'}</span>
            <IconArrowRight width={18} height={18} />
          </button>
        </form>
      </section>
    </GateShell>
  );
}

export function SuspendedScreen() {
  const { profile, switchBusiness } = useAuth();
  const activeMembership = profile?.activeMembership;
  const otherBusinesses = (profile?.memberships || []).filter((m) => m.status !== 'SUSPENDED');

  return (
    <GateShell>
      <section className="pine-formbox pine-enter">
        <div className="pine-badge pine-badge--warn">
          <IconLock width={15} height={15} />
          <span>Access suspended</span>
        </div>
        <h1>Access suspended</h1>
        <p className="pine-sub">
          Your access to <strong>{activeMembership?.business?.name || 'this business'}</strong> has been suspended by the owner.
        </p>

        {otherBusinesses.length > 0 && (
          <div className="pine-biz-list">
            <span style={{ fontSize: 13, fontWeight: 600, color: '#3a423e' }}>Switch to another active business:</span>
            {otherBusinesses.map((m) => (
              <button key={m.businessId} type="button" className="pine-biz-item" onClick={() => switchBusiness(m.businessId)}>
                <div>
                  <strong>{m.businessName}</strong>
                  <span>{m.role} · {m.city}</span>
                </div>
                <IconArrowRight width={17} height={17} />
              </button>
            ))}
          </div>
        )}
      </section>
    </GateShell>
  );
}
