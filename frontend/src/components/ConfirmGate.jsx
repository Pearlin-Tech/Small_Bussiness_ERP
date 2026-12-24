import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { setConfirmHandler } from '../lib/confirmBus';

/**
 * Asks for the emailed code before a protected action (delete, cancel, reverse) runs.
 * Mounted once at the top of the app; the API client opens it when the server asks for a code.
 */
export function ConfirmGate() {
  const [pending, setPending] = useState(null);
  const [step, setStep] = useState('send');
  const [requestId, setRequestId] = useState('');
  const [message, setMessage] = useState('');
  const [devCode, setDevCode] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => setConfirmHandler((req) => {
    setPending(req);
    setStep('send');
    setRequestId('');
    setMessage('');
    setDevCode('');
    setCode('');
    setError('');
  }), []);

  // Ask the server to email the code as soon as the dialog opens.
  useEffect(() => {
    if (!pending || step !== 'send') return undefined;
    let cancelled = false;
    setBusy(true);
    apiFetch('/api/permissions/confirmations', { method: 'POST', body: { action: pending.action, targetId: pending.targetId || 'none' } })
      .then((r) => {
        if (cancelled) return;
        if (r.required === false) {
          pending.resolve('');
          setPending(null);
          return;
        }
        setRequestId(r.requestId);
        setMessage(r.message);
        setDevCode(r.devCode || '');
        setStep('enter');
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not send the code.');
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pending, step]);

  useEffect(() => {
    if (step === 'enter') inputRef.current?.focus();
  }, [step]);

  if (!pending) return null;

  const close = () => setPending(null);
  const cancel = () => {
    pending.reject(new Error('Cancelled. The action was not carried out.'));
    close();
  };

  const confirm = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/permissions/confirmations/${requestId}/confirm`, { method: 'POST', body: { code } });
      pending.resolve(requestId);
      close();
    } catch (err) {
      setError(err.message || 'That code is not right.');
    } finally {
      setBusy(false);
    }
  };

  const who = (pending.confirmBy || []).map((r) => ({ OWNER: 'the Owner', MANAGER: 'a Manager' }[r] || r)).join(' or ');

  return (
    <div className="confirm-gate" role="presentation" onKeyDown={(e) => { if (e.key === 'Escape') cancel(); }}>
      <div className="confirm-gate__panel" role="dialog" aria-modal="true" aria-labelledby="confirm-gate-title">
        <p className="confirm-gate__eyebrow">Email confirmation</p>
        <h2 id="confirm-gate-title">{pending.label || 'Confirm this action'}</h2>
        {step === 'send' && !error && <p className="confirm-gate__hint">Sending a code by email…</p>}
        {step === 'enter' && (
          <>
            <p className="confirm-gate__hint">{message || `Enter the 6-digit code emailed to ${who || 'the people who can confirm this'}.`}</p>
            {devCode && <p className="confirm-gate__dev">Development code: <strong>{devCode}</strong></p>}
            <form onSubmit={confirm} className="confirm-gate__form">
              <label htmlFor="confirm-gate-code">Verification code</label>
              <input
                id="confirm-gate-code"
                ref={inputRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="erp-input"
                aria-describedby={error ? 'confirm-gate-error' : undefined}
              />
              <div className="confirm-gate__actions">
                <button type="button" className="erp-btn" onClick={cancel} disabled={busy}>Cancel</button>
                <button type="submit" className="erp-btn erp-btn--primary" disabled={busy || code.length !== 6}>Confirm</button>
              </div>
            </form>
          </>
        )}
        {error && <p id="confirm-gate-error" className="confirm-gate__error" role="alert">{error}</p>}
        {step === 'send' && error && (
          <div className="confirm-gate__actions">
            <button type="button" className="erp-btn" onClick={cancel}>Close</button>
          </div>
        )}
      </div>
    </div>
  );
}
