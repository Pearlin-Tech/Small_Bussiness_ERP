import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { AssistantSetup } from './AssistantSetup';
import { DashIcon } from './IconsDash';
import { useLoad } from './ViewKit';
import type { ModuleId, RoleKey } from '../types';

export type Source = { title: string; module: string; kind: 'live' | 'help' | 'note'; text: string };
export type Turn = { id: string; question: string; answer: string; sources: Source[]; cited: number[]; note?: string; suggestions?: string[]; state: 'waiting' | 'writing' | 'done' | 'declined' | 'error' };
export type AssistantHome = { connected: boolean; provider: 'gemini' | 'claude' | null; records: Record<'invoices' | 'customers' | 'products' | 'suppliers' | 'expenses', number> | null; suggestions: string[]; notes: { id: string; title: string; content: string; roles: string[] }[] };
type Ctx = { setupOpen: boolean; home: AssistantHome | null; homeError: string; reloadHome: () => Promise<void>; openSetup: () => void; turns: Turn[]; working: boolean; ask: (q: string) => void; stop: () => void; reset: () => void };

const AssistantContext = createContext<Ctx | null>(null);
export const useAssistant = () => useContext(AssistantContext)!;

/** Holds one conversation for the whole workspace, so it survives moving between screens. */
export function AssistantProvider({ isLive, role, businessId, children }: { isLive: boolean; role: RoleKey; businessId: string; children: React.ReactNode }) {
  const { data: home, error: homeError, reload: reloadHome } = useLoad<AssistantHome>(() => workspaceApi.assistant(), [businessId], isLive);
  const [setup, setSetup] = useState(false);
  const seenKey = `bizora_ai_setup_${businessId}`;
  const openSetup = useCallback(() => setSetup(true), []);
  const setupOpen = setup;
  const closeSetup = useCallback(() => { setSetup(false); try { localStorage.setItem(seenKey, '1'); } catch { /* asked again next visit */ } }, [seenKey]);
  // Offered once, to the owner only, when no key is connected.
  useEffect(() => {
    if (!home || home.connected || role !== 'owner') return undefined;
    try { if (localStorage.getItem(seenKey)) return undefined; } catch { return undefined; }
    const t = window.setTimeout(() => setSetup(true), 1200);
    return () => window.clearTimeout(t);
  }, [home, role, seenKey]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const conversation = useRef<string | undefined>(undefined);
  const abort = useRef<AbortController | null>(null);
  const last = turns.at(-1);
  const working = last?.state === 'waiting' || last?.state === 'writing';
  const busy = useRef(false);
  busy.current = working;
  useEffect(() => () => abort.current?.abort(), []);

  const ask = useCallback(async (question: string) => {
    const q = question.trim();
    if (!q || busy.current) return;
    busy.current = true;
    const id = crypto.randomUUID();
    const patch = (fn: (t: Turn) => Partial<Turn>) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...fn(t) } : t)));
    setTurns((all) => [...all, { id, question: q, answer: '', sources: [], cited: [], state: 'waiting' }]);
    abort.current = new AbortController();
    try {
      for await (const e of workspaceApi.askAssistant({ question: q, conversationId: conversation.current }, abort.current.signal) as AsyncIterable<any>) {
        if (e.type === 'meta') patch(() => ({ sources: e.sources }));
        else if (e.type === 'text') patch((t) => ({ answer: t.answer + e.text, state: 'writing' }));
        else if (e.type === 'source') patch((t) => ({ cited: t.cited.includes(e.index) ? t.cited : [...t.cited, e.index] }));
        else if (e.type === 'note') patch(() => ({ note: e.text }));
        else if (e.type === 'suggestions') patch(() => ({ suggestions: e.items }));
        else if (e.type === 'error') patch(() => ({ answer: e.message, state: 'error' }));
        else if (e.type === 'done') {
          conversation.current = e.conversationId;
          patch(() => ({ state: e.outcome === 'DECLINED' ? 'declined' : 'done' }));
        }
      }
      patch((t) => (t.state === 'waiting' || t.state === 'writing' ? { state: 'done', note: t.answer ? 'The answer stopped early.' : 'No answer arrived. Please ask again.' } : {}));
    } catch (e: any) {
      patch((t) => (e?.name === 'AbortError' ? { state: 'done', note: 'Stopped.' } : { state: 'error', answer: t.answer || e?.message || 'Could not reach the assistant.' }));
    }
  }, []);
  const value = useMemo(() => ({
    setupOpen, home, homeError, reloadHome, openSetup,
    turns, working, ask,
    stop: () => abort.current?.abort(),
    reset: () => { abort.current?.abort(); conversation.current = undefined; setTurns([]); },
  }), [setupOpen, home, homeError, reloadHome, openSetup, turns, working, ask]);
  return <AssistantContext.Provider value={value}>{children}{setup && <AssistantSetup onClose={closeSetup} />}</AssistantContext.Provider>;
}

/** Three ledger lines. They write themselves while Bizora is reading records. */
export const LedgerMark = ({ active }: { active: boolean }) => (
  <svg className={`lm ${active ? 'lm--on' : ''}`} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path pathLength={1} d="M5 7h14" /><path pathLength={1} d="M5 12h9" /><path pathLength={1} d="M5 17h12" /></svg>
);

export function AskBox({ autoFocus }: { autoFocus?: boolean }) {
  const { ask, stop, working } = useAssistant();
  const [text, setText] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (autoFocus) box.current?.focus({ preventScroll: true }); }, [autoFocus]);
  const submit = () => { if (!text.trim() || working) return; ask(text); setText(''); box.current?.focus(); };
  return (
    <form className="ask__form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <textarea ref={box} rows={1} maxLength={500} value={text} aria-label="Your question" placeholder="Ask a question" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
      {working ? <button type="button" className="erp-btn" onClick={stop}>Stop</button> : <button type="submit" className="erp-btn erp-btn--primary" disabled={!text.trim()}>Ask</button>}
    </form>
  );
}

export function TurnView({ turn, isLast, onSource, activeSource, inlineSources, onOpenModule, canOpen }: { turn: Turn; isLast: boolean; onSource?: (i: number) => void; activeSource?: number | null; inlineSources?: boolean; onOpenModule?: (m: ModuleId) => void; canOpen?: (m: string) => boolean }) {
  const { ask } = useAssistant();
  const [open, setOpen] = useState<number | null>(null);
  const shown = inlineSources ? open : activeSource;
  const src = open !== null ? turn.sources[open] : null;
  return (
    <article className="ask__turn">
      <h2 className="ask__q">{turn.question}</h2>
      {turn.answer && <div className={`ask__a ${turn.state === 'writing' ? 'ask__a--writing' : ''} ${turn.state === 'declined' || turn.state === 'error' ? 'ask__a--declined' : ''}`}>{turn.answer}</div>}
      {turn.state === 'waiting' && <div className="ask__wait"><LedgerMark active />{turn.sources.length ? 'Writing the answer' : 'Checking your records'}</div>}
      {turn.cited.length > 0 && (
        <div className="ask__refs" role="group" aria-label="Sources">
          {turn.cited.map((s, n) => <button key={s} type="button" className="ask__ref" aria-pressed={shown === s} aria-label={`Source ${n + 1}: ${turn.sources[s]?.title}`} title={turn.sources[s]?.title} onClick={() => (inlineSources ? setOpen(open === s ? null : s) : onSource?.(s))}>{n + 1}</button>)}
        </div>)}
      {inlineSources && src && (
        <div className="slip slip--on ask__inline">
          <div className="slip__head"><span>{src.title}</span></div>
          <p tabIndex={0}>{src.text}</p>
          {canOpen?.(src.module) && <button type="button" className="erp-btn erp-btn--sm" style={{ marginTop: 8 }} onClick={() => onOpenModule?.(src.module as ModuleId)}>Open this screen</button>}
        </div>)}
      {turn.note && <p className="x-hint" style={{ marginTop: 8 }}>{turn.note}</p>}
      {turn.suggestions && isLast && <Suggestions items={turn.suggestions} onPick={ask} />}
    </article>
  );
}

export const Suggestions = ({ items, onPick }: { items: string[]; onPick: (q: string) => void }) => (
  <div className="ask__sugs">{items.map((s) => <button key={s} type="button" className="ask__sug" onClick={() => onPick(s)}>{s}<span aria-hidden="true">→</span></button>)}</div>
);

// What people most often want to know on each screen. Limited by role, so nobody is offered a question they cannot ask.
const BY_SCREEN: Partial<Record<ModuleId, [string, RoleKey[]][]>> = {
  dashboard: [['How much did we sell this month?', ['owner', 'manager', 'sales']], ['What is running low on stock?', ['owner', 'manager', 'sales', 'purchasing']], ['What is our profit this month?', ['owner', 'manager']]],
  invoices: [['Which invoices are overdue?', ['owner', 'manager', 'sales']], ['What were our sales last month?', ['owner', 'manager', 'sales']], ['How do I cancel an invoice?', ['owner', 'manager', 'sales']]],
  customers: [['Who owes us the most right now?', ['owner', 'manager', 'sales']], ['Who are our top customers this quarter?', ['owner', 'manager', 'sales']]],
  products: [['Which products sell best this month?', ['owner', 'manager', 'sales']], ['What is out of stock?', ['owner', 'manager', 'sales', 'purchasing']]],
  inventory: [['What is running low on stock?', ['owner', 'manager', 'sales', 'purchasing']], ['How do I adjust stock?', ['owner', 'manager', 'purchasing']]],
  purchases: [['Which purchase orders are still open?', ['owner', 'manager', 'purchasing']], ['How do I receive goods?', ['owner', 'manager', 'purchasing']]],
  suppliers: [['What do we owe suppliers?', ['owner', 'manager']], ['Which purchase orders are still open?', ['purchasing']]],
  payments: [['Who owes us the most right now?', ['owner', 'manager', 'sales']], ['How do I record a payment?', ['owner', 'manager', 'sales']]],
  expenses: [['Where did we spend the most this month?', ['owner', 'manager', 'purchasing']], ['What were our expenses last month?', ['owner', 'manager', 'purchasing']]],
  accounting: [['What is our profit this month?', ['owner', 'manager']]],
  payroll: [['What was the last payroll total?', ['owner', 'manager']]],
  gst: [['How do I prepare the GST return?', ['owner', 'manager']]],
  imports: [['How do I import products from CSV?', ['owner', 'manager']]],
  alerts: [['How do payment reminders work?', ['owner', 'manager']], ['Which invoices are overdue?', ['owner', 'manager']]],
  integrations: [['How do I connect email or WhatsApp?', ['owner']]],
  devices: [['How do I connect a barcode scanner?', ['owner', 'manager', 'sales', 'purchasing']]],
};
const suggestionsFor = (m: ModuleId, role: RoleKey) => {
  const pick = (id: ModuleId) => (BY_SCREEN[id] || []).filter(([, r]) => r.includes(role)).map(([q]) => q);
  return [...new Set([...pick(m), ...pick('dashboard'), ...pick('inventory')])].slice(0, 3);
};

export function AssistantDock({ module, moduleLabel, role, canOpen, onOpenModule }: { module: ModuleId; moduleLabel: string; role: RoleKey; canOpen: (m: string) => boolean; onOpenModule: (m: ModuleId) => void }) {
  const { turns, working, ask, reset, home, openSetup, setupOpen } = useAssistant();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [unread, setUnread] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const wasWorking = useRef(false);

  const close = useCallback(() => {
    setClosing(true);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => { setOpen(false); setClosing(false); launcher.current?.focus({ preventScroll: true }); }, still ? 0 : 170);
  }, []);
  // The guided setup is a full dialog of its own, so the launcher steps aside while it is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (setupOpen) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); if (open) close(); else { setOpen(true); setUnread(false); } }
      if (e.key === 'Escape' && open) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close, setupOpen]);
  useEffect(() => {
    if (wasWorking.current && !working && !open && turns.length) setUnread(true);
    wasWorking.current = working;
  }, [working, open, turns.length]);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [turns, open]);

  if (setupOpen) return null;
  return (
    <div className="dock x-view">
      {open && (
        <section className={`dock__panel ${closing ? 'dock__panel--out' : ''}`} role="dialog" aria-label="Ask Bizora">
          <header className="dock__head">
            <LedgerMark active={working} />
            <div><strong>Ask Bizora</strong><span>{working ? 'Reading your records' : `On ${moduleLabel}`}</span></div>
            {turns.length > 0 && <button type="button" className="erp-btn erp-btn--sm" onClick={reset}>New</button>}
            <button type="button" className="erp-btn erp-btn--sm" onClick={() => { setOpen(false); onOpenModule('assistant'); }}>Full page</button>
            <button type="button" className="erp-icon-btn" aria-label="Close" onClick={close}>{DashIcon.x(17)}</button>
          </header>
          <div className="dock__log" ref={log} role="log" aria-live="polite" aria-busy={working}>
            {turns.length ? turns.map((t, i) => <TurnView key={t.id} turn={t} isLast={i === turns.length - 1} inlineSources canOpen={canOpen} onOpenModule={(m) => { close(); onOpenModule(m); }} />) : (
              <div className="dock__empty">{home && !home.connected && role === 'owner' && <div className="dock__setup"><strong>Get written answers</strong><span>Connect a Google Gemini key. It takes about two minutes.</span><button type="button" className="erp-btn erp-btn--primary" onClick={() => { close(); openSetup(); }}>Set up AI</button></div>}<h2>What would you like to know?</h2><Suggestions items={suggestionsFor(module, role)} onPick={ask} /></div>
            )}
          </div>
          <AskBox autoFocus />
        </section>
      )}
      {!open && (
        <button ref={launcher} type="button" className="dock__btn" aria-label={unread ? 'Ask Bizora, answer ready' : 'Ask Bizora'} aria-keyshortcuts="Meta+J Control+J" title="Ask Bizora (⌘J or Ctrl+J)" onClick={() => { setOpen(true); setUnread(false); }}>
          <LedgerMark active={working} /><span>{unread ? 'Answer ready' : working ? 'Working' : 'Ask'}</span>
        </button>
      )}
    </div>
  );
}
