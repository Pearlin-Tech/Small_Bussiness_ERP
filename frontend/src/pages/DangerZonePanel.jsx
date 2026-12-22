import React, { useState } from 'react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DashIcon } from '../dashboard/components/IconsDash';

export function DangerZonePanel({ businessName, role }) {
  const { signOut, reloadProfile } = useAuth();
  const [scope, setScope] = useState(null); // 'BUSINESS' | 'ACCOUNT' | null
  const [step, setStep] = useState('request'); // 'request' | 'verify'
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const openModal = (nextScope) => {
    setScope(nextScope);
    setStep('request');
    setOtp('');
    setDevOtp('');
    setMsg('');
    setErr('');
  };

  const requestOtp = async () => {
    setBusy(true); setErr(''); setMsg('');
    try {
      const res = await apiFetch('/api/danger/request-delete-otp', {
        method: 'POST',
        body: { scope },
      });
      setMsg(res.message || 'Verification code sent.');
      if (res.devOtp) setDevOtp(res.devOtp);
      setStep('verify');
    } catch (e) {
      setErr(e.message || 'Could not send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setErr('Enter the 6-digit verification code.');
      return;
    }
    setBusy(true); setErr('');
    try {
      await apiFetch('/api/danger/confirm-delete', {
        method: 'POST',
        body: { scope, otp: otp.trim() },
      });
      setScope(null);
      if (scope === 'ACCOUNT') {
        await signOut();
      } else {
        await reloadProfile({ forceRefreshToken: true });
      }
    } catch (error) {
      setErr(error.message || 'Invalid or expired code.');
      setBusy(false);
    }
  };

  return (
    <>
      <section className="erp-card" style={{ borderColor: '#fecaca', background: '#fffafa' }}>
        <div className="erp-card__head" style={{ marginBottom: 10 }}>
          <div>
            <h2 style={{ color: '#991b1b' }}>Danger Zone</h2>
            <p>Permanent actions verified by a 6-digit one-time code (OTP) sent to your email.</p>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {role === 'owner' && (
            <button type="button" className="erp-btn erp-btn--danger" onClick={() => openModal('BUSINESS')}>
              Delete organization ({businessName})
            </button>
          )}
          <button type="button" className="erp-btn erp-btn--danger" onClick={() => openModal('ACCOUNT')}>
            Delete my account
          </button>
        </div>
      </section>

      {scope && (
        <div className="erp-backdrop" role="alertdialog" aria-modal="true" onClick={() => !busy && setScope(null)}>
          <div className="erp-modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal__head">
              <h2 style={{ color: '#991b1b' }}>
                {scope === 'BUSINESS' ? `Delete ${businessName}?` : 'Delete your account?'}
              </h2>
              <button type="button" className="erp-icon-btn" onClick={() => !busy && setScope(null)} aria-label="Close">
                {DashIcon.x(18)}
              </button>
            </div>

            {step === 'request' ? (
              <>
                <p style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>
                  {scope === 'BUSINESS'
                    ? `This permanently deletes ${businessName} and all of its customers, products, invoices, purchases, and payments. A 6-digit OTP is required to confirm.`
                    : 'This permanently deletes your Bizora account and Firebase sign-in. A 6-digit OTP is required to confirm.'}
                </p>
                {err && <span className="erp-form-err" role="alert">{err}</span>}
                <div className="erp-modal__foot">
                  <button type="button" className="erp-btn" onClick={() => setScope(null)}>Cancel</button>
                  <button type="button" className="erp-btn erp-btn--danger-solid" disabled={busy} onClick={requestOtp}>
                    {busy ? 'Sending code…' : 'Send 6-digit OTP'}
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={confirmDelete} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p style={{ fontSize: 13, color: '#475569' }}>{msg}</p>
                {devOtp && (
                  <div style={{ fontSize: 12.5, background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', padding: '8px 10px', borderRadius: 8 }}>
                    Dev OTP (no RESEND_API_KEY configured): <strong>{devOtp}</strong>
                  </div>
                )}
                <div className="erp-field">
                  <label htmlFor="del-otp">6-digit verification code</label>
                  <input
                    id="del-otp"
                    className="erp-input"
                    maxLength={6}
                    inputMode="numeric"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    style={{ letterSpacing: '0.2em', fontWeight: 700, textAlign: 'center' }}
                  />
                </div>
                {err && <span className="erp-form-err" role="alert">{err}</span>}
                <div className="erp-modal__foot">
                  <button type="button" className="erp-btn" onClick={() => setScope(null)}>Cancel</button>
                  <button type="submit" className="erp-btn erp-btn--danger-solid" disabled={busy}>
                    {busy ? 'Deleting…' : 'Confirm permanent delete'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
