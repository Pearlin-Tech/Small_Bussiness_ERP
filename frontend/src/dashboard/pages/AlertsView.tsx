import React, { useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { Dialog, Field, useAction, useLoad, View } from '../components/ViewKit';
import type { ModuleId, RoleKey } from '../types';

type Channel = 'EMAIL' | 'WHATSAPP' | 'SMS';
type Rule = { kind: string; label: string; audience: string; vars: string[]; enabled: boolean; channels: Channel[]; subject: string; body: string; repeatDays: number; whatsappTemplate: string };
type Data = { rules: Rule[]; logs: any[]; campaigns: any[]; customers: { id: string; name: string; email: string; phone: string; marketingOptIn: boolean }[]; channels: Record<Channel, boolean> };
const NAME: Record<Channel, string> = { EMAIL: 'Email', WHATSAPP: 'WhatsApp', SMS: 'SMS' };
const ALL: Channel[] = ['EMAIL', 'WHATSAPP', 'SMS'];
const BLANK = { name: '', channel: 'EMAIL' as Channel, audience: 'OPTED_IN', subject: '', body: 'Hello {{name}},\n\n\n\n{{business}}', whatsappTemplate: '', when: '' };

export function AlertsView({ isLive, role, onOpenModule }: { isLive: boolean; role: RoleKey; onOpenModule: (m: ModuleId) => void }) {
  const { data, error, reload } = useLoad<Data>(() => workspaceApi.alerts(), [], isLive);
  const { note, setNote, busy, run } = useAction();
  const [tab, setTab] = useState<'rules' | 'campaigns' | 'consent' | 'log'>('rules');
  const [edit, setEdit] = useState<Rule | null>(null);
  const [camp, setCamp] = useState<typeof BLANK | null>(null);
  const [find, setFind] = useState('');
  const anyChannel = data && ALL.some((c) => data.channels[c]);

  const save = (r: Rule) => workspaceApi.saveAlertRule(r.kind, { enabled: r.enabled, channels: r.channels, subject: r.subject, body: r.body, repeatDays: r.repeatDays, whatsappTemplate: r.whatsappTemplate || null });
  const toggle = (r: Rule) => run(r.kind, async () => { await save({ ...r, enabled: !r.enabled }); await reload(); }, r.enabled ? `${r.label} is off.` : `${r.label} is on.`);
  const send = async (c: any) => {
    let count = 0;
    if (!(await run(c.id, async () => { count = (await workspaceApi.campaignAudience(c.id)).count; }))) return;
    if (!count) return setNote({ tone: 'bad', text: 'Nobody would receive this. Customers need marketing consent and contact details for this channel.' });
    if (!window.confirm(`Send “${c.name}” by ${NAME[c.channel as Channel]} to ${count} ${count === 1 ? 'customer' : 'customers'} now? This cannot be undone.`)) return undefined;
    await run(c.id, async () => { const r = await workspaceApi.sendCampaign(c.id); await reload(); setTimeout(() => setNote({ tone: r.failed ? 'bad' : 'ok', text: `Sent to ${r.sent}.${r.failed ? ` ${r.failed} failed; see Message log.` : ''}` })); });
    return undefined;
  };

  return (
    <View title="Alerts & campaigns" intro="Reminders that go out for you, and messages to customers who agreed to hear from you." isLive={isLive} loading={!data} error={error} onRetry={reload} note={note}
      actions={
        <>
          <button type="button" className="erp-btn" disabled={busy === 'run' || !data?.rules.some((r) => r.enabled)} onClick={() => window.confirm('Send all reminders that are due now? Customers will receive real messages.') && run('run', async () => { const r = await workspaceApi.runAlerts(); await reload(); setTimeout(() => setNote({ tone: r.failed || r.notes.length ? 'bad' : 'ok', text: `${r.sent} sent${r.failed ? `, ${r.failed} failed` : ''}. ${r.notes.join(' ')}` })); })}>{busy === 'run' ? 'Sending…' : 'Send due reminders now'}</button>
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => setCamp({ ...BLANK })}>New campaign</button>
        </>
      }>
      {data && (
        <>
          {!anyChannel && <div className="x-note x-note--warn x-row x-between"><span>No channel is connected, so nothing can be sent yet.{role !== 'owner' && ' Ask the owner to connect one in the Setup centre.'}</span>{role === 'owner' && <button type="button" className="erp-btn erp-btn--sm" onClick={() => onOpenModule('integrations')}>Connect a channel</button>}</div>}
          <div className="erp-seg-group" role="group" aria-label="Section" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
            {([['rules', 'Reminders'], ['campaigns', `Campaigns (${data.campaigns.length})`], ['consent', 'Marketing consent'], ['log', 'Message log']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} className={`erp-seg-btn ${tab === id ? 'erp-seg-btn--active' : ''}`} onClick={() => setTab(id)}>{label}</button>)}
          </div>

          {tab === 'rules' && (
            <section className="erp-card">
              {data.rules.map((r, i) => (
                <div key={r.kind} className="x-row x-between" style={{ padding: '14px 0', borderTop: i ? '1px solid var(--e-border)' : 0 }}>
                  <div style={{ flex: '1 1 260px' }}><strong style={{ fontSize: 14 }}>{r.label}</strong><div className="x-hint">{r.audience}. {r.channels.map((c) => NAME[c]).join(', ')}{r.kind !== 'PAYMENT_CONFIRMATION' && `, every ${r.repeatDays === 1 ? 'day' : `${r.repeatDays} days`}`}.</div></div>
                  <div className="x-row"><button type="button" className="erp-btn erp-btn--sm" onClick={() => setEdit({ ...r })}>Edit message</button><label className="x-switch"><input type="checkbox" role="switch" checked={r.enabled} disabled={busy === r.kind} onChange={() => toggle(r)} aria-label={r.label} />{r.enabled ? 'On' : 'Off'}</label></div>
                </div>
              ))}
            </section>
          )}

          {tab === 'campaigns' && (data.campaigns.length ? (
            <section className="erp-card"><div className="erp-table-wrap"><table className="erp-table"><thead><tr><th>Campaign</th><th>Channel</th><th>Status</th><th className="erp-num">Sent</th><th className="erp-num">Failed</th><th /></tr></thead>
              <tbody>{data.campaigns.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td><td>{NAME[c.channel as Channel]}</td>
                  <td>{c.status === 'SCHEDULED' ? `Scheduled for ${new Date(c.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : { DRAFT: 'Draft', SENDING: 'Sending', SENT: 'Sent' }[c.status as string]}</td>
                  <td className="erp-num">{c.sentCount}</td><td className="erp-num">{c.failedCount}</td>
                  <td>{['DRAFT', 'SCHEDULED'].includes(c.status) && (
                    <div className="x-row" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => { const to = window.prompt(c.channel === 'EMAIL' ? 'Send a test to which email address?' : 'Send a test to which phone number?'); if (to) run(c.id, () => workspaceApi.testCampaign(c.id, to), 'Test sent.'); }}>Send test</button>
                      <button type="button" className="erp-btn erp-btn--sm erp-btn--primary" disabled={busy === c.id} onClick={() => send(c)}>{busy === c.id ? 'Working…' : 'Send now'}</button>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => window.confirm(`Delete “${c.name}”?`) && run(c.id, async () => { await workspaceApi.deleteCampaign(c.id); await reload(); }, 'Campaign deleted.')}>Delete</button>
                    </div>)}</td>
                </tr>))}</tbody></table></div></section>
          ) : <div className="erp-card erp-empty-box"><strong>No campaigns yet</strong><span>Write a message once and send it to every customer who agreed to receive marketing.</span></div>)}

          {tab === 'consent' && (
            <section className="erp-card x-stack">
              <p className="x-hint">Tick a customer only after they agree to receive marketing. Payment reminders do not need this.</p>
              <Field label="Find a customer"><input className="erp-input" type="search" style={{ maxWidth: 340 }} value={find} onChange={(e) => setFind(e.target.value)} /></Field>
              <div className="erp-table-wrap" style={{ maxHeight: 460, overflow: 'auto' }}><table className="erp-table"><thead><tr><th>Agreed</th><th>Customer</th><th>Email</th><th>Phone</th></tr></thead>
                <tbody>{data.customers.filter((c) => c.name.toLowerCase().includes(find.trim().toLowerCase())).map((c) => (
                  <tr key={c.id}><td><input type="checkbox" style={{ width: 18, height: 18 }} aria-label={`${c.name} agreed to marketing`} checked={c.marketingOptIn} disabled={busy === c.id} onChange={() => run(c.id, async () => { await workspaceApi.setConsent(c.id, !c.marketingOptIn); await reload(); })} /></td><td>{c.name}</td><td>{c.email || 'None'}</td><td>{c.phone || 'None'}</td></tr>))}</tbody></table></div>
            </section>
          )}

          {tab === 'log' && (data.logs.length ? (
            <section className="erp-card"><div className="erp-table-wrap"><table className="erp-table"><thead><tr><th>When</th><th>To</th><th>Channel</th><th>Message</th><th>Result</th></tr></thead>
              <tbody>{data.logs.map((l) => <tr key={l.id}><td>{new Date(l.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>{l.partyName || l.recipient}<div className="x-hint">{l.recipient}</div></td><td>{NAME[l.channel as Channel]}</td><td>{l.subject}</td><td><span className={`erp-badge ${l.status === 'SENT' ? 'erp-badge--ok' : l.status === 'FAILED' ? 'erp-badge--bad' : 'erp-badge--muted'}`}>{{ SENT: 'Sent', FAILED: 'Failed' }[l.status as string] || 'Pending'}</span>{l.error && <div className="x-hint">{l.error}</div>}</td></tr>)}</tbody></table></div></section>
          ) : <div className="erp-card erp-empty-box"><strong>Nothing sent yet</strong><span>Every message, and any reason it failed, is listed here.</span></div>)}

          {edit && (
            <Dialog title={edit.label} onClose={() => setEdit(null)}>
              <form className="x-stack" onSubmit={async (e) => { e.preventDefault(); if (await run('edit', async () => { await save(edit); await reload(); }, 'Message saved.')) setEdit(null); }}>
                <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="x-hint">Send by</legend><div className="x-row">{ALL.map((c) => <label key={c} className="x-switch"><input type="checkbox" checked={edit.channels.includes(c)} onChange={(e) => setEdit({ ...edit, channels: e.target.checked ? [...edit.channels, c] : edit.channels.filter((x) => x !== c) })} />{NAME[c]}{!data.channels[c] && ' (not connected)'}</label>)}</div></fieldset>
                {edit.kind !== 'PAYMENT_CONFIRMATION' && <Field label="Repeat after how many days"><input className="erp-input" type="number" min={1} max={60} required value={edit.repeatDays} onChange={(e) => setEdit({ ...edit, repeatDays: Number(e.target.value) })} /></Field>}
                <Field label="Email subject"><input className="erp-input" required maxLength={160} value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} /></Field>
                <Field label="Message" hint={`You can use ${edit.vars.map((v) => `{{${v}}}`).join(', ')}`}><textarea className="erp-input erp-input--area" required rows={8} maxLength={2000} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></Field>
                {edit.channels.includes('WHATSAPP') && <Field label="Different WhatsApp template (optional)" hint="WhatsApp uses the approved Bizora template, not the wording above. To use your own, name a template whose body has one variable."><input className="erp-input" value={edit.whatsappTemplate} onChange={(e) => setEdit({ ...edit, whatsappTemplate: e.target.value })} /></Field>}
                {note?.tone === 'bad' && <div className="x-note x-note--bad" role="alert">{note.text}</div>}
                <div><button type="submit" className="erp-btn erp-btn--primary" disabled={busy === 'edit'}>Save message</button></div>
              </form>
            </Dialog>
          )}
          {camp && (
            <Dialog title="New campaign" onClose={() => setCamp(null)}>
              <form className="x-stack" onSubmit={async (e) => { e.preventDefault(); const { when, ...rest } = camp; if (await run('camp', async () => { await workspaceApi.createCampaign({ ...rest, whatsappTemplate: camp.whatsappTemplate || null, scheduledAt: when ? new Date(when).toISOString() : null }); await reload(); }, when ? 'Campaign scheduled.' : 'Draft saved. Send yourself a test, then press Send now.')) { setCamp(null); setTab('campaigns'); } }}>
                <Field label="Campaign name" hint="Only your team sees this."><input className="erp-input" required maxLength={80} value={camp.name} onChange={(e) => setCamp({ ...camp, name: e.target.value })} /></Field>
                <div className="erp-form-grid">
                  <Field label="Send by"><select className="erp-input" value={camp.channel} onChange={(e) => setCamp({ ...camp, channel: e.target.value as Channel })}>{ALL.map((c) => <option key={c} value={c}>{NAME[c]}{data.channels[c] ? '' : ' (not connected)'}</option>)}</select></Field>
                  <Field label="Who receives it"><select className="erp-input" value={camp.audience} onChange={(e) => setCamp({ ...camp, audience: e.target.value })}><option value="OPTED_IN">Everyone who agreed</option><option value="OPTED_IN_DUE">Agreed, with an unpaid invoice</option></select></Field>
                </div>
                {camp.channel === 'EMAIL' && <Field label="Subject"><input className="erp-input" required maxLength={160} value={camp.subject} onChange={(e) => setCamp({ ...camp, subject: e.target.value })} /></Field>}
                <Field label="Message" hint="You can use {{name}} and {{business}}"><textarea className="erp-input erp-input--area" required rows={7} maxLength={2000} value={camp.body} onChange={(e) => setCamp({ ...camp, body: e.target.value })} /></Field>
                {camp.channel === 'WHATSAPP' && <Field label="Different WhatsApp template (optional)" hint="Leave empty to send your message inside the approved Bizora announcement."><input className="erp-input" value={camp.whatsappTemplate} onChange={(e) => setCamp({ ...camp, whatsappTemplate: e.target.value })} /></Field>}
                <Field label="Send later" hint="Leave empty to save a draft. Scheduled campaigns need automatic sending, which the owner turns on in the Setup centre."><input className="erp-input" type="datetime-local" value={camp.when} onChange={(e) => setCamp({ ...camp, when: e.target.value })} /></Field>
                {note?.tone === 'bad' && <div className="x-note x-note--bad" role="alert">{note.text}</div>}
                <div><button type="submit" className="erp-btn erp-btn--primary" disabled={busy === 'camp'}>{camp.when ? 'Schedule campaign' : 'Save draft'}</button></div>
              </form>
            </Dialog>
          )}
        </>
      )}
    </View>
  );
}
