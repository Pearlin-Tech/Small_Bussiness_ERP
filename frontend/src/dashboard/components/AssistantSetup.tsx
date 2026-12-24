import React, { useEffect, useRef, useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { LedgerMark, Suggestions, TurnView, useAssistant } from './Assistant';
import { DashIcon } from './IconsDash';
import { Field } from './ViewKit';

type Provider = 'gemini' | 'claude';
const SERVICE: Record<Provider, { name: string; company: string; url: string; press: string }> = {
  gemini: { name: 'Gemini', company: 'Google', url: 'https://aistudio.google.com/api-keys', press: 'Create API key' },
  claude: { name: 'Claude', company: 'Anthropic', url: 'https://platform.claude.com/settings/keys', press: 'Create Key' },
};
// The rules customers and staff ask about most. Each filled answer becomes a business note.
const RULES = [
  { title: 'Returns and refunds', hint: 'For example: unused goods within 7 days, with the bill. Cut wire cannot be returned.' },
  { title: 'Delivery', hint: 'For example: free within the city above ₹5,000. Other cities by transport, paid by the customer.' },
  { title: 'Credit and payment terms', hint: 'For example: 15 days for regular customers. New customers pay in advance.' },
];
const RECORDS = { invoices: 'Invoices', customers: 'Customers', products: 'Products', suppliers: 'Suppliers', expenses: 'Expenses' } as const;

export function AssistantSetup({ onClose }: { onClose: () => void }) {
  const { home, reloadHome, turns, ask, working } = useAssistant();
  const [step, setStep] = useState(0);
  // Decided on opening, so the wording does not change under the person as their key connects.
  const [had] = useState(Boolean(home?.connected));
  const [provider, setProvider] = useState<Provider>('gemini');
  const [opened, setOpened] = useState(false);
  const [key, setKey] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'ok'>('idle');
  const [error, setError] = useState('');
  const [rules, setRules] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<{ title: string; content: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [asked, setAsked] = useState(0);
  const box = useRef<HTMLInputElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const alive = useRef(true);
  const s = SERVICE[provider];

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { heading.current?.focus(); }, [step]);
  // Coming back from the key page lands on the paste box.
  useEffect(() => {
    if (!opened || step !== 0) return undefined;
    const back = () => box.current?.focus();
    window.addEventListener('focus', back);
    return () => window.removeEventListener('focus', back);
  }, [opened, step]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key !== 'Tab' || !sheet.current) return;
      const all = [...sheet.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea, [tabindex="0"]')].filter((x) => x.offsetParent);
      const first = all[0];
      const last = all.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); before?.focus?.(); };
  }, [onClose]);

  const connect = async (raw: string) => {
    const value = raw.trim();
    if (!value || state === 'checking') return;
    setKey(value);
    setError('');
    setState('checking');
    try {
      await workspaceApi.connectAssistant({ provider, key: value });
      await reloadHome();
      if (!alive.current) return;
      setKey('');
      setState('ok');
      window.setTimeout(() => { if (alive.current) { setStep(1); setState('idle'); } }, 1100);
    } catch (e: any) {
      if (!alive.current) return;
      setState('idle');
      setError(e?.message || 'The key could not be checked. Try again.');
      window.setTimeout(() => box.current?.focus());
    }
  };
  const fromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) connect(text);
      else setError('Nothing has been copied yet.');
    } catch {
      setError('The browser did not allow pasting with this button. Click the box and paste the key yourself.');
      box.current?.focus();
    }
  };
  const readFiles = async (list: FileList | null) => {
    setError('');
    for (const f of Array.from(list || []).slice(0, 5)) {
      if (!/\.(txt|md)$/i.test(f.name)) { setError(`${f.name} was skipped. Use text files (.txt or .md), or copy the wording into a box above.`); continue; }
      const content = (await f.text()).trim();
      if (content.length < 10 || content.length > 20_000) { setError(`${f.name} was skipped. A file can hold up to 20,000 characters.`); continue; }
      setFiles((all) => [...all.filter((x) => x.title !== f.name), { title: f.name.replace(/\.(txt|md)$/i, '').slice(0, 120), content }]);
    }
  };
  const saveKnowledge = async () => {
    const todo = [...RULES.map((r) => ({ title: r.title, content: (rules[r.title] || '').trim() })).filter((r) => r.content), ...files];
    const short = todo.find((n) => n.content.length < 10);
    if (short) return setError(`Write a little more for “${short.title}”.`);
    setSaving(true);
    setError('');
    try {
      for (const n of todo) {
        await workspaceApi.addNote({ ...n, roles: [] });
        // Cleared one by one, so a retry after a dropped connection does not add the same note twice.
        setRules((r) => ({ ...r, [n.title]: '' }));
        setFiles((f) => f.filter((x) => x.title !== n.title));
      }
      await reloadHome();
      setStep(2);
      setAsked(turns.length);
    } catch (e: any) {
      setError(e?.message || 'The notes could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
    return undefined;
  };
  const has = (title: string) => home?.notes.some((n) => n.title === title);
  const hasInput = files.length > 0 || Object.values(rules).some((v) => v.trim());
  const mine = turns.slice(asked);

  return (
    <div className="ais x-view" role="dialog" aria-modal="true" aria-labelledby="ais-h">
      <div className="ais__sheet" ref={sheet}>
        <header className="ais__top">
          <LedgerMark active={state === 'checking' || saving || working} />
          <div className="ais__bar" role="img" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((n) => <i key={n} className={n <= step ? 'on' : ''} />)}</div>
          <button type="button" className="erp-btn erp-btn--sm" onClick={onClose}>{step === 2 || home?.connected ? 'Close' : 'Set up later'}</button>
        </header>

        <div className="ais__body" key={step}>
          {step === 0 && (<>
            <h2 id="ais-h" ref={heading} tabIndex={-1}>{had ? 'Change your AI key' : 'Set up your business assistant'}</h2>
            <p className="ais__lead">Ask about your sales, dues and stock in plain words. {s.company}’s {s.name} writes the answers from your own records, using a key that belongs to you.</p>
            <ol className="ais__do">
              <li><div><strong>Get your key from {s.company}</strong><span>Sign in, press “{s.press}”, then copy the key.</span></div>
                <a className={`erp-btn ${opened ? '' : 'erp-btn--primary'}`} href={s.url} target="_blank" rel="noreferrer" onClick={() => setOpened(true)}>{opened ? 'Open again' : `Open ${s.company}’s page`}</a></li>
              <li><div><strong>Come back and paste it here</strong><span>It is checked straight away and stored encrypted.</span></div></li>
            </ol>
            <form onSubmit={(e) => { e.preventDefault(); connect(key); }}>
              <div className={`ais__key ${state === 'ok' ? 'ais__key--ok' : ''}`}>
                <input ref={box} type="password" autoComplete="off" spellCheck={false} aria-label={`${s.name} API key`} aria-invalid={Boolean(error)} aria-describedby="ais-msg" placeholder={`Paste your ${s.name} key`} value={key} disabled={state !== 'idle'} onChange={(e) => setKey(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t.trim()) { e.preventDefault(); connect(t); } }} />
                {state === 'idle' && (key ? <button type="submit" className="erp-btn erp-btn--primary">Connect</button> : navigator.clipboard && 'readText' in navigator.clipboard ? <button type="button" className="erp-btn" onClick={fromClipboard}>Paste</button> : null)}
                {state === 'checking' && <span className="ais__state">Checking with {s.company}</span>}
                {state === 'ok' && <span className="ais__state">{DashIcon.check(16)} Connected</span>}
              </div>
              <div id="ais-msg" aria-live="assertive">{error && <p className="ais__err">{error}</p>}</div>
            </form>
            <p className="x-hint">For each question, only the matching records are sent to {s.company}. Individual salaries are never sent.{provider === 'gemini' && ' With a free Gemini key, Google may use what is sent to improve its products. Turn on billing at Google to avoid that.'}</p>
            <button type="button" className="ais__link" disabled={state !== 'idle'} onClick={() => { setProvider(provider === 'gemini' ? 'claude' : 'gemini'); setOpened(false); setError(''); setKey(''); }}>{provider === 'gemini' ? 'I have a Claude key instead' : 'Use a Google Gemini key instead'}</button>
            {had && <button type="button" className="ais__link" onClick={() => setStep(1)}>Keep my key and add business rules</button>}
          </>)}

          {step === 1 && (<>
            <h2 id="ais-h" ref={heading} tabIndex={-1}>Teach it how you work</h2>
            <p className="ais__lead">It already reads your live records, so there is nothing to upload for these:</p>
            {home?.records && <ul className="ais__recs">{(Object.keys(RECORDS) as (keyof typeof RECORDS)[]).map((k) => <li key={k}><strong className="erp-tabular">{home.records![k].toLocaleString('en-IN')}</strong>{RECORDS[k]}</li>)}</ul>}
            <p className="ais__lead">Add the rules only you know. All of these are optional.</p>
            {RULES.map((r) => has(r.title)
              ? <p key={r.title} className="ais__have">{DashIcon.check(14)} {r.title} is already added</p>
              : <Field key={r.title} label={r.title} hint={r.hint}><textarea className="erp-input erp-input--area" rows={2} maxLength={5000} value={rules[r.title] || ''} onChange={(e) => setRules({ ...rules, [r.title]: e.target.value })} /></Field>)}
            {files.map((f) => <div key={f.title} className="x-row x-between ais__file"><span>{f.title}</span><button type="button" className="erp-btn erp-btn--sm" onClick={() => setFiles(files.filter((x) => x !== f))}>Remove</button></div>)}
            <label className="erp-btn ais__up"><input type="file" className="x-sr" accept=".txt,.md,text/plain" multiple onChange={(e) => { readFiles(e.target.files); e.target.value = ''; }} />Add a text file</label>
            <div aria-live="assertive">{error && <p className="ais__err">{error}</p>}</div>
            <footer className="ais__foot"><button type="button" className="erp-btn erp-btn--primary" disabled={saving} onClick={saveKnowledge}>{saving ? 'Saving…' : hasInput ? 'Save and continue' : 'Continue without rules'}</button></footer>
          </>)}

          {step === 2 && (<>
            <h2 id="ais-h" ref={heading} tabIndex={-1}>{mine.length ? 'You are all set' : 'Ask your first question'}</h2>
            <p className="ais__lead">{mine.length ? 'Press the number under an answer to see the records behind it.' : 'Choose one to see it working.'}</p>
            {mine.length ? mine.map((t, i) => <TurnView key={t.id} turn={t} isLast={i === mine.length - 1} inlineSources />) : <Suggestions items={home?.suggestions || []} onPick={ask} />}
            <footer className="ais__foot"><button type="button" className={`erp-btn ${mine.length ? 'erp-btn--primary' : ''}`} disabled={working} onClick={onClose}>{mine.length ? 'Start using it' : 'Skip'}</button><span className="x-hint">You will find it under Ask, at the bottom right of every screen.</span></footer>
          </>)}
        </div>
      </div>
    </div>
  );
}
