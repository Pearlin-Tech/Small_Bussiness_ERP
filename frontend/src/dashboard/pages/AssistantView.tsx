import React, { useEffect, useRef, useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { AskBox, Suggestions, TurnView, useAssistant } from '../components/Assistant';
import { DashIcon } from '../components/IconsDash';
import { Dialog, Field, useAction, View } from '../components/ViewKit';
import { ALL_MODULES, ROLE_LABEL } from '../data/demoData';
import type { ModuleId, RoleKey } from '../types';

const KIND = { live: 'Your records', help: 'Bizora help', note: 'Business note' };

export function AssistantView({ isLive, role, canOpen, onOpenModule }: { isLive: boolean; role: RoleKey; canOpen: (m: string) => boolean; onOpenModule: (m: ModuleId) => void }) {
  const { home: data, homeError: error, reloadHome: reload, openSetup, turns, working, ask, reset } = useAssistant();
  const { note, busy, run } = useAction();
  const [picked, setPicked] = useState<{ turn: string; source: number } | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [draft, setDraft] = useState({ title: '', content: '', roles: [] as string[] });
  const log = useRef<HTMLDivElement>(null);
  const canEdit = role === 'owner' || role === 'manager';
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); setPicked(null); }, [turns]);

  const latest = [...turns].reverse().find((t) => t.sources.length && t.state !== 'declined');
  const shown = picked ? turns.find((t) => t.id === picked.turn) || latest : latest;
  const slips = shown ? (shown.cited.length ? shown.cited : shown.sources.map((_, i) => i)) : [];

  return (
    <View title="Ask Bizora" intro="Answers come from your records and notes, and only from what your role can see." isLive={isLive} loading={!data} error={error} onRetry={reload} note={note}
      actions={<>
        {turns.length > 0 && <button type="button" className="erp-btn" onClick={reset}>New conversation</button>}
        {canEdit && data && <button type="button" className="erp-btn" onClick={() => setNotesOpen(true)}>Business notes ({data.notes.length})</button>}
      </>}>
      {data && (
        <div className="ask">
          <section className="erp-card ask__main" aria-label="Conversation">
            <div className="ask__log" ref={log} role="log" aria-live="polite" aria-busy={working}>
              {!turns.length && (
                <div className="ask__empty">
                  <h2>What do you want to know about the business?</h2>
                  <p>Ask about sales, dues, stock, a customer, an invoice number, or how to do something in Bizora. {!data.connected && 'No AI key is connected yet, so you will see the matching records instead of a written answer.'}</p>
                  {!data.connected && role === 'owner' && <button type="button" className="erp-btn erp-btn--sm" style={{ marginTop: 12 }} onClick={openSetup}>Set up AI answers</button>}
                  <Suggestions items={data.suggestions} onPick={ask} />
                </div>)}
              {turns.map((t, i) => <TurnView key={t.id} turn={t} isLast={i === turns.length - 1} activeSource={picked?.turn === t.id ? picked.source : null} onSource={(source) => setPicked({ turn: t.id, source })} />)}
            </div>
            <AskBox />
          </section>
          <aside className="ask__side" aria-label="Where the answer came from">
            <h3>Where this came from</h3>
            {!shown && <p className="x-hint">The records behind each answer appear here, so you can check them.</p>}
            {shown && slips.map((s, n) => {
              const src = shown.sources[s];
              return (
                <div key={s} className={`slip ${picked?.turn === shown.id && picked.source === s ? 'slip--on' : ''}`}>
                  <div className="slip__head"><span className="slip__n">{n + 1}</span><span>{src.title}</span></div>
                  <p tabIndex={0}>{src.text}</p>
                  <div className="x-row x-between" style={{ marginTop: 8 }}><span className="x-hint">{KIND[src.kind]}</span>{canOpen(src.module) && <button type="button" className="erp-btn erp-btn--sm" onClick={() => onOpenModule(src.module as ModuleId)}>Open {ALL_MODULES.find((m) => m.id === src.module)?.label}</button>}</div>
                </div>);
            })}
          </aside>
        </div>)}

      {notesOpen && data && (
        <Dialog title="Business notes" onClose={() => setNotesOpen(false)}>
          <p className="x-hint">Write down policies the assistant should know, such as return rules, delivery areas or credit terms.</p>
          {data.notes.map((n) => (
            <div key={n.id} className="x-row x-between" style={{ borderBottom: '1px solid var(--e-border)', paddingBottom: 10 }}>
              <div style={{ minWidth: 0 }}><strong style={{ fontSize: 13.5 }}>{n.title}</strong><div className="x-hint">{n.roles.length ? n.roles.map((r) => ROLE_LABEL[r.toLowerCase() as RoleKey]).join(', ') : 'Everyone'}</div></div>
              <button type="button" className="erp-btn erp-btn--sm" aria-label={`Delete ${n.title}`} disabled={busy === n.id} onClick={() => window.confirm(`Delete “${n.title}”?`) && run(n.id, async () => { await workspaceApi.deleteNote(n.id); await reload(); })}>{DashIcon.x(12)} Delete</button>
            </div>))}
          <form className="x-stack" onSubmit={(e) => { e.preventDefault(); run('note', async () => { await workspaceApi.addNote(draft); setDraft({ title: '', content: '', roles: [] }); await reload(); }); }}>
            <Field label="Title"><input className="erp-input" required maxLength={120} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
            <Field label="Note"><textarea className="erp-input erp-input--area" required minLength={10} maxLength={20000} rows={5} value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} /></Field>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="x-hint">Who can get answers from this note. Leave empty for everyone.</legend>
              <div className="x-row">{(['OWNER', 'MANAGER', 'SALES', 'PURCHASING'] as const).map((r) => <label key={r} className="x-switch"><input type="checkbox" checked={draft.roles.includes(r)} onChange={(e) => setDraft({ ...draft, roles: e.target.checked ? [...draft.roles, r] : draft.roles.filter((x) => x !== r) })} />{ROLE_LABEL[r.toLowerCase() as RoleKey]}</label>)}</div></fieldset>
            {note?.tone === 'bad' && <div className="x-note x-note--bad" role="alert">{note.text}</div>}
            <div><button type="submit" className="erp-btn erp-btn--primary" disabled={busy === 'note'}>{busy === 'note' ? 'Saving…' : 'Add note'}</button></div>
          </form>
        </Dialog>)}
    </View>
  );
}
