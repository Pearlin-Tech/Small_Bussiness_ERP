import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RiseHeading } from './MotionPrimitives';

export type Note = { tone: 'ok' | 'bad'; text: string } | null;

/** One message area per screen. `run` wraps an action: it shows the server's reason when something fails. */
export function useAction() {
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState('');
  const run = useCallback(async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    setNote(null);
    try {
      await fn();
      if (done) setNote({ tone: 'ok', text: done });
      return true;
    } catch (e: any) {
      setNote({ tone: 'bad', text: e?.message || 'Something went wrong. Please try again.' });
      return false;
    } finally {
      setBusy('');
    }
  }, []);
  return { note, setNote, busy, run };
}

/** Loads data for a live workspace and ignores answers that arrive after leaving the screen. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[], enabled = true) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const reload = useCallback(async () => {
    if (!enabled) return;
    const n = ++seq.current;
    try {
      const d = await fn();
      if (n === seq.current) {
        setData(d);
        setError('');
      }
    } catch (e: any) {
      if (n === seq.current) setError(e?.message || 'Could not load this screen.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);
  useEffect(() => {
    reload();
    return () => {
      seq.current += 1;
    };
  }, [reload]);
  return { data, error, reload };
}

export function View({ title, intro, actions, note, error, isLive, loading, onRetry, children }: { title: string; intro: string; actions?: React.ReactNode; note?: Note; error?: string; isLive: boolean; loading?: boolean; onRetry?: () => void; children: React.ReactNode }) {
  return (
    <div className="x-view erp-page-enter">
      <div className="erp-page-head">
        <div><RiseHeading text={title} /><p>{intro}</p></div>
        {isLive && actions && <div className="erp-actions-row">{actions}</div>}
      </div>
      <div aria-live="polite">{note && <div className={`x-note ${note.tone === 'bad' ? 'x-note--bad' : ''}`}>{note.text}</div>}</div>
      {!isLive ? (
        <div className="erp-card erp-empty-box"><strong>Sign in to use this</strong><span>This screen works with your own business records.</span></div>
      ) : error ? (
        <div className="erp-card erp-empty-box" role="alert"><strong>This screen could not load</strong><span>{error}</span>{onRetry && <button type="button" className="erp-btn erp-btn--sm" style={{ alignSelf: 'center', marginTop: 8 }} onClick={onRetry}>Try again</button>}</div>
      ) : loading ? (
        <div className="erp-skeleton" style={{ height: 220 }} role="status" aria-label="Loading" />
      ) : children}
    </div>
  );
}

export function Field({ label, hint, full, children }: { label: string; hint?: string; full?: boolean; children: React.ReactElement<any> }) {
  const id = React.useId();
  return (
    <div className={`erp-field ${full ? 'erp-field--full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {React.cloneElement(children, { id, 'aria-describedby': hint ? `${id}-h` : undefined })}
      {hint && <span className="x-hint" id={`${id}-h`}>{hint}</span>}
    </div>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="erp-backdrop x-dialog" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="erp-modal" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div className="erp-modal__head"><h2>{title}</h2><button type="button" className="erp-btn erp-btn--sm" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </div>
  );
}
