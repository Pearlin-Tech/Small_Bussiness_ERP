import React, { useEffect, useRef, useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { usePwaInstall } from '../../lib/pwa';
import { Field, useAction, useLoad, View } from '../components/ViewKit';
import { useAssistant } from '../components/Assistant';
import { useDevices } from '../utils/devices';
import type { ModuleId } from '../types';

type Setting = { label: string; group: string; secret: boolean; configured: boolean; source: 'workspace' | 'server' | null; unreadable: boolean; value: string };
type Overview = {
  settings: Record<string, Setting>;
  channels: { EMAIL: boolean; WHATSAPP: boolean; SMS: boolean; emailProvider: string | null; smsProvider: string | null };
  ready: { payments: boolean; webhook: boolean; assistant: boolean; upi: boolean; gst: boolean };
  verified: Record<'payments' | 'email' | 'whatsapp' | 'sms' | 'assistant', string | null>;
  webhookPath: string; lastPaymentEvent: string | null; autoSettle: boolean; autoSend: boolean; autoSendLast: string | null; schedulerReady: boolean;
  assistantProvider: string | null; firebaseReady: boolean; canSaveSecrets: boolean; dedicatedKey: boolean; smsVars: Record<string, string[]>;
};
type Id = 'assistant' | 'payments' | 'upi' | 'email' | 'whatsapp' | 'sms' | 'reminders' | 'gst' | 'scanner' | 'printer' | 'app';
type Step = { title: string; done: boolean; body: React.ReactNode };

const ITEMS: { id: Id; name: string; about: string }[] = [
  { id: 'assistant', name: 'Ask Bizora', about: 'Written answers from Gemini or Claude' },
  { id: 'payments', name: 'Online payments', about: 'Razorpay links on invoices' },
  { id: 'upi', name: 'UPI and bank details', about: 'Printed on every invoice' },
  { id: 'email', name: 'Email', about: 'Your own mailbox' },
  { id: 'whatsapp', name: 'WhatsApp', about: 'Business number from Meta' },
  { id: 'sms', name: 'SMS', about: 'MSG91 or Twilio' },
  { id: 'reminders', name: 'Automatic reminders', about: 'Send without pressing a button' },
  { id: 'gst', name: 'GST details', about: 'For returns and e-invoices' },
  { id: 'scanner', name: 'Camera and scanner', about: 'On this device' },
  { id: 'printer', name: 'Receipt printer', about: 'On this device' },
  { id: 'app', name: 'Install the app', about: 'On this device' },
];
const MAIL: Record<string, { label: string; host: string; port: string; help: React.ReactNode }> = {
  gmail: { label: 'Gmail or Google Workspace', host: 'smtp.gmail.com', port: '465', help: <>Turn on 2-Step Verification, then create an app password at <A href="https://myaccount.google.com/apppasswords">myaccount.google.com/apppasswords</A>. It has 16 letters.</> },
  zoho: { label: 'Zoho Mail (India)', host: 'smtp.zoho.in', port: '465', help: <>In Zoho, open My Account, Security, App passwords, and create one for Bizora.</> },
  other: { label: 'Another mailbox', host: '', port: '465', help: <>Your email provider lists these under “SMTP settings”.</> },
};
const SMS_NAME: Record<string, string> = { OVERDUE_REMINDER: 'overdue reminder', PAYMENT_CONFIRMATION: 'payment confirmation', LOW_STOCK_DIGEST: 'low stock summary', CAMPAIGN: 'campaign' };
const WA_STATUS: Record<string, string> = { APPROVED: 'Approved', PENDING: 'Waiting for Meta', REJECTED: 'Rejected', PAUSED: 'Paused by Meta', DISABLED: 'Disabled by Meta', NOT_SUBMITTED: 'Not submitted' };

function A({ href, children }: { href: string; children: React.ReactNode }) { return <a href={href} target="_blank" rel="noreferrer" style={{ color: 'var(--e-teal-dark)', textDecoration: 'underline' }}>{children}</a>; }
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export function SetupView({ isLive, onOpenModule, onChanged }: { isLive: boolean; onOpenModule: (m: ModuleId) => void; onChanged: () => void }) {
  const { data, error, reload } = useLoad<Overview>(() => workspaceApi.integrations(), [], isLive);
  const { note, setNote, busy, run } = useAction();
  const devices = useDevices();
  const { home, openSetup } = useAssistant();
  // The guided AI setup saves on its own, so refresh the statuses here when it changes something.
  useEffect(() => { reload(); }, [home?.connected, home?.provider, reload]);
  const pwa = usePwaInstall();
  const [active, setActive] = useState<Id>('assistant');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [openStep, setOpenStep] = useState<number | null>(null);
  const [testTo, setTestTo] = useState('');
  const [hookSecret, setHookSecret] = useState('');
  const [models, setModels] = useState<{ id: string; name: string }[]>([]);
  const [templates, setTemplates] = useState<{ kind: string; name: string; body: string; status: string; reason: string | null }[] | null>(null);
  const panel = useRef<HTMLElement>(null);

  const pick = (id: Id) => { setActive(id); setOpenStep(null); setTestTo(''); setHookSecret(''); setNote(null); if (window.innerWidth < 900) setTimeout(() => panel.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); };
  useEffect(() => { if (active === 'assistant' && data?.settings.GEMINI_API_KEY.configured) workspaceApi.geminiModels().then((r: any) => setModels(r.models), () => {}); }, [active, data?.settings.GEMINI_API_KEY.configured, data?.settings.GEMINI_API_KEY.value]);
  useEffect(() => { if (active === 'whatsapp' && data?.channels.WHATSAPP && data.settings.WHATSAPP_BUSINESS_ACCOUNT_ID.configured) workspaceApi.waTemplates().then((r: any) => setTemplates(r.templates), (e: Error) => setNote({ tone: 'bad', text: e.message })); }, [active, data?.channels.WHATSAPP, data?.settings.WHATSAPP_BUSINESS_ACCOUNT_ID.value, setNote]);

  if (!data) return <View title="Setup centre" intro="Connect payments, messages, the assistant and your equipment." isLive={isLive} loading error={error} onRetry={reload}>{null}</View>;
  const s = data.settings;
  const val = (k: string) => draft[k] ?? (s[k].secret ? '' : s[k].source === 'workspace' ? s[k].value : '');
  const set = (patch: Record<string, string>) => setDraft((d) => ({ ...d, ...patch }));
  const has = (...keys: string[]) => keys.every((k) => s[k].configured);
  const copy = (text: string, what: string) => navigator.clipboard.writeText(text).then(() => setNote({ tone: 'ok', text: `${what} copied.` }), () => setNote({ tone: 'bad', text: 'Could not copy. Select the text and copy it yourself.' }));

  const save = (keys: string[], check?: string, extra: Record<string, string> = {}) => run('save', async () => {
    const values = { ...Object.fromEntries(keys.filter((k) => draft[k] !== undefined).map((k) => [k, draft[k]])), ...extra };
    if (Object.keys(values).length) await workspaceApi.saveIntegrations({ values });
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !keys.includes(k))));
    try {
      if (check) { const r: any = await workspaceApi.verifyIntegration(check); setTimeout(() => setNote({ tone: 'ok', text: r.message })); }
    } finally {
      await reload();
    }
    setOpenStep(null);
  }, check ? undefined : 'Saved.');
  const verify = (service: string) => run('verify', async () => { const r: any = await workspaceApi.verifyIntegration(service); await reload(); setTimeout(() => setNote({ tone: 'ok', text: r.message })); });
  const flag = (body: Record<string, boolean>) => run('flag', async () => { await workspaceApi.saveIntegrations(body); await reload(); }, 'Saved.');

  const input = (k: string, props: { hint?: React.ReactNode; type?: string; placeholder?: string } = {}) => (
    <Field key={k} label={s[k].label} hint={(s[k].unreadable ? 'This saved key can no longer be read. Enter it again.' : s[k].source === 'server' && draft[k] === undefined ? 'The server already has a value. Enter one here to use your own.' : props.hint) as string}>
      <input className="erp-input" type={s[k].secret ? 'password' : props.type || 'text'} autoComplete="off" spellCheck={false} value={val(k)} placeholder={s[k].secret && s[k].source === 'workspace' ? `Saved ${s[k].value}` : props.placeholder} onChange={(e) => set({ [k]: e.target.value })} />
    </Field>);
  const form = (keys: string[], fields: React.ReactNode, label: string, check?: string, extra?: Record<string, string>) => {
    const dirty = keys.some((k) => draft[k] !== undefined);
    const stored = keys.filter((k) => s[k].secret && s[k].source === 'workspace');
    return (
      <form className="x-stack" onSubmit={(e) => { e.preventDefault(); save(keys, check, extra); }}>
        {fields}
        <div className="x-row">
          <button type="submit" className="erp-btn erp-btn--primary" disabled={busy === 'save' || (!dirty && !check)}>{busy === 'save' ? (check ? 'Checking…' : 'Saving…') : label}</button>
          {stored.length > 0 && <button type="button" className="erp-btn" disabled={Boolean(busy)} onClick={() => window.confirm('Remove the saved key? This connection stops working until you add another.') && run('remove', async () => { await workspaceApi.saveIntegrations({ values: Object.fromEntries(stored.map((k) => [k, ''])) }); await reload(); }, 'Key removed.')}>Remove key</button>}
        </div>
      </form>);
  };
  const tester = (channel: 'EMAIL' | 'WHATSAPP' | 'SMS', hint?: string) => (
    <form className="x-stack" onSubmit={(e) => { e.preventDefault(); run('test', async () => { await workspaceApi.testChannel({ channel, to: testTo }); await reload(); }, channel === 'EMAIL' && data.channels.emailProvider === 'firebase' ? 'Handed to Firebase. It arrives once the extension sends it.' : 'Sent. Check that it arrived.'); }}>
      <Field label={channel === 'EMAIL' ? 'Your email address' : 'Your mobile number'} hint={hint}><input className="erp-input" required type={channel === 'EMAIL' ? 'email' : 'tel'} value={testTo} onChange={(e) => setTestTo(e.target.value)} /></Field>
      <div><button type="submit" className="erp-btn erp-btn--primary" disabled={busy === 'test'}>{busy === 'test' ? 'Sending…' : 'Send a test'}</button></div>
    </form>);

  const provider = val('ASSISTANT_PROVIDER') || data.assistantProvider || 'gemini';
  const mail = val('EMAIL_PROVIDER') || data.channels.emailProvider || 'smtp';
  const preset = val('SMTP_HOST') === 'smtp.gmail.com' || !val('SMTP_HOST') && draft.SMTP_HOST === undefined ? 'gmail' : val('SMTP_HOST') === 'smtp.zoho.in' ? 'zoho' : 'other';
  const sms = val('SMS_PROVIDER') || data.channels.smsProvider || 'msg91';
  const webhook = `${window.location.origin}${data.webhookPath}`;
  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const anyChannel = data.channels.EMAIL || data.channels.WHATSAPP || data.channels.SMS;
  const go = (m: ModuleId, label: string) => <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenModule(m)}>{label}</button>;

  const steps: Record<Id, Step[]> = {
    assistant: [
      { title: 'Choose who writes the answers', done: Boolean(data.assistantProvider), body: (
        <Field label="AI service"><select className="erp-input" value={provider} onChange={(e) => set({ ASSISTANT_PROVIDER: e.target.value })}><option value="gemini">Google Gemini</option><option value="claude">Claude</option></select></Field>) },
      { title: 'Paste your API key', done: provider === 'gemini' ? has('GEMINI_API_KEY') : has('ANTHROPIC_API_KEY'), body: (<>
        <p className="x-hint">{provider === 'gemini' ? <>Get a key at <A href="https://aistudio.google.com/api-keys">aistudio.google.com/api-keys</A>, then paste it here.</> : <>Get a key at <A href="https://platform.claude.com/settings/keys">platform.claude.com</A>, then paste it here.</>}</p>
        {form(['ASSISTANT_PROVIDER', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY'], input(provider === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY'), 'Save and check', 'assistant', { ASSISTANT_PROVIDER: provider })}
        <p className="x-hint">The records needed for each question are sent to {provider === 'gemini' ? 'Google' : 'Anthropic'} to write the answer. Individual salaries are never sent.{provider === 'gemini' && ' On Gemini’s free tier, Google may use what is sent to improve its products. Use a paid key for real business data.'}</p>
      </>) },
      { title: 'Confirm it works', done: Boolean(data.verified.assistant), body: (<>
        {provider === 'gemini' && models.length > 0 && form(['GEMINI_MODEL'], <Field label="Model" hint="Bizora picked the first quick model your key can use."><select className="erp-input" value={val('GEMINI_MODEL')} onChange={(e) => set({ GEMINI_MODEL: e.target.value })}>{!val('GEMINI_MODEL') && <option value="">Choose automatically</option>}{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>, 'Use this model', 'assistant')}
        <div className="x-row"><button type="button" className="erp-btn" disabled={Boolean(busy)} onClick={() => verify('assistant')}>{busy === 'verify' ? 'Checking…' : 'Check connection'}</button>{go('assistant', 'Ask a question')}</div>
      </>) },
    ],
    payments: [
      { title: 'Connect your Razorpay account', done: Boolean(data.verified.payments), body: (<>
        <p className="x-hint">In the <A href="https://dashboard.razorpay.com/app/keys">Razorpay dashboard</A>, open Account & Settings, API Keys, and generate a key. The secret is shown only once. Start with test mode keys.</p>
        {form(['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'], <>{input('RAZORPAY_KEY_ID', { placeholder: 'rzp_test_…' })}{input('RAZORPAY_KEY_SECRET')}</>, 'Save and check', 'payments')}
      </>) },
      { title: 'Let Razorpay tell Bizora about payments', done: data.ready.webhook, body: (<>
        <p className="x-hint">In Razorpay, open Account & Settings, Webhooks, Add new webhook. Paste this address and secret, and tick payment.captured and payment_link.paid.</p>
        {local && <div className="x-note x-note--warn">This address is on your own computer, so Razorpay cannot reach it. Do this step on your live website.</div>}
        <Field label="Webhook address"><input className="erp-input x-mono" readOnly value={webhook} onFocus={(e) => e.target.select()} /></Field>
        {hookSecret && <Field label="Webhook secret" hint="Shown only now. Paste it into Razorpay before leaving this page."><input className="erp-input x-mono" readOnly value={hookSecret} onFocus={(e) => e.target.select()} /></Field>}
        <div className="x-row">
          <button type="button" className="erp-btn" onClick={() => copy(webhook, 'Address')}>Copy address</button>
          {hookSecret ? <button type="button" className="erp-btn erp-btn--primary" onClick={() => copy(hookSecret, 'Secret')}>Copy secret</button>
            : <button type="button" className="erp-btn erp-btn--primary" disabled={Boolean(busy)} onClick={() => (!data.ready.webhook || window.confirm('Create a new secret? The old one stops working until you update Razorpay.')) && run('hook', async () => { const r: any = await workspaceApi.saveIntegrations({ newWebhookSecret: true }); setHookSecret(r.webhookSecret); await reload(); setOpenStep(1); })}>{data.ready.webhook ? 'Create a new secret' : 'Create secret'}</button>}
        </div>
      </>) },
      { title: 'Mark invoices paid automatically', done: data.autoSettle && Boolean(data.lastPaymentEvent), body: (<>
        <label className="x-switch"><input type="checkbox" checked={data.autoSettle} disabled={busy === 'flag'} onChange={(e) => flag({ autoSettle: e.target.checked })} />Record the payment when Razorpay confirms it</label>
        <p className="x-hint">{data.lastPaymentEvent ? `Razorpay last reached Bizora on ${when(data.lastPaymentEvent)}.` : 'Razorpay has not reached Bizora yet. Open an unpaid invoice, choose Payment link, and pay it with a Razorpay test card.'}</p>
        {go('invoices', 'Open invoices')}
      </>) },
    ],
    upi: [{ title: 'Add your UPI ID or bank account', done: data.ready.upi, body: <><p className="x-hint">Customers see these on every invoice, with a QR code for UPI. Payments made this way go straight to you and are recorded by hand.</p>{go('settings', 'Open Settings')}</> }],
    email: [
      { title: 'Choose how to send', done: data.channels.EMAIL, body: (
        <Field label="Send with" hint="Your own mailbox is the simplest choice. Gmail allows about 500 messages a day."><select className="erp-input" value={mail} onChange={(e) => { set({ EMAIL_PROVIDER: e.target.value }); setOpenStep(1); }}><option value="smtp">My own mailbox</option><option value="firebase">Firebase extension</option><option value="resend">Resend</option></select></Field>) },
      { title: 'Enter the details', done: data.channels.EMAIL, body: mail === 'smtp' ? (<>
        <Field label="Mailbox type"><select className="erp-input" value={preset} onChange={(e) => set({ SMTP_HOST: MAIL[e.target.value].host, SMTP_PORT: MAIL[e.target.value].port })}>{Object.entries(MAIL).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></Field>
        <p className="x-hint">{MAIL[preset].help}</p>
        {form(['EMAIL_PROVIDER', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD'], <>
          {preset === 'other' && <>{input('SMTP_HOST', { placeholder: 'smtp.yourprovider.com' })}<Field label="Port"><select className="erp-input" value={val('SMTP_PORT') || '465'} onChange={(e) => set({ SMTP_PORT: e.target.value })}><option>465</option><option>587</option><option>2525</option></select></Field></>}
          {input('SMTP_USER', { type: 'email', placeholder: 'accounts@yourcompany.in' })}{input('SMTP_PASSWORD', { hint: 'An app password, not your normal password.' })}</>, 'Save and check', 'email', { EMAIL_PROVIDER: 'smtp', ...(preset !== 'other' ? { SMTP_HOST: MAIL[preset].host, SMTP_PORT: MAIL[preset].port } : {}) })}
      </>) : mail === 'firebase' ? (<>
        <p className="x-hint">In the <A href="https://extensions.dev/extensions/firebase/firestore-send-email">Firebase console</A>, install “Trigger Email from Firestore”. Use “mail” as the collection name and enter your mailbox’s SMTP address there. Firestore must be switched on for the project.</p>
        {!data.firebaseReady && <div className="x-note x-note--bad">The server is not connected to Firebase, so this choice will not work yet.</div>}
        {form(['EMAIL_PROVIDER', 'EMAIL_FROM'], input('EMAIL_FROM', { hint: 'Optional. The extension has its own default.' }), 'Save', undefined, { EMAIL_PROVIDER: 'firebase' })}
      </>) : (<>
        <p className="x-hint">Create a key at <A href="https://resend.com/api-keys">resend.com/api-keys</A>, and verify your domain there so mail can come from your address.</p>
        {form(['EMAIL_PROVIDER', 'RESEND_API_KEY', 'EMAIL_FROM'], <>{input('RESEND_API_KEY')}{input('EMAIL_FROM', { placeholder: 'Accounts <accounts@yourcompany.in>' })}</>, 'Save', undefined, { EMAIL_PROVIDER: 'resend' })}
      </>) },
      { title: 'Send yourself a test', done: Boolean(data.verified.email), body: data.channels.EMAIL ? tester('EMAIL') : <p className="x-hint">Finish the details first.</p> },
    ],
    whatsapp: [
      { title: 'Connect your WhatsApp Business number', done: Boolean(data.verified.whatsapp), body: (<>
        <p className="x-hint">In <A href="https://developers.facebook.com/apps">Meta for Developers</A>, create a Business app and add WhatsApp. The API Setup page shows both IDs. For the token, create a system user in Business Settings and give it whatsapp_business_messaging and whatsapp_business_management. The token on the API Setup page expires after a day.</p>
        {form(['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_BUSINESS_ACCOUNT_ID', 'WHATSAPP_ACCESS_TOKEN'], <>{input('WHATSAPP_PHONE_NUMBER_ID', { hint: 'A long number, not your phone number.' })}{input('WHATSAPP_BUSINESS_ACCOUNT_ID')}{input('WHATSAPP_ACCESS_TOKEN')}</>, 'Save and check', 'whatsapp')}
      </>) },
      { title: 'Get your message templates approved', done: Boolean(templates?.length && templates.every((t) => t.status === 'APPROVED')), body: (<>
        <p className="x-hint">Meta must approve the wording before a business can message first. Bizora has the four templates ready and submits them for you. Approval often takes minutes, and can take a day.</p>
        {templates?.map((t) => <div key={t.name} className="slip"><div className="slip__head x-between"><span>{SMS_NAME[t.kind][0].toUpperCase() + SMS_NAME[t.kind].slice(1)}</span><span className={`erp-badge ${t.status === 'APPROVED' ? 'erp-badge--ok' : ['REJECTED', 'DISABLED', 'PAUSED'].includes(t.status) ? 'erp-badge--bad' : 'erp-badge--muted'}`}>{WA_STATUS[t.status] || t.status}</span></div><p>{t.body}</p>{t.reason && <p>Meta’s reason: {t.reason}</p>}</div>)}
        <div className="x-row"><button type="button" className="erp-btn erp-btn--primary" disabled={!has('WHATSAPP_BUSINESS_ACCOUNT_ID') || !data.channels.WHATSAPP || Boolean(busy) || Boolean(templates?.every((t) => t.status !== 'NOT_SUBMITTED'))} onClick={() => run('tpl', async () => { const r: any = await workspaceApi.submitWaTemplates(); setTemplates(r.templates); }, 'Templates submitted to Meta.')}>{busy === 'tpl' ? 'Submitting…' : 'Submit templates'}</button>{templates && <button type="button" className="erp-btn" disabled={Boolean(busy)} onClick={() => run('tplr', async () => { const r: any = await workspaceApi.waTemplates(); setTemplates(r.templates); }, 'Status updated.')}>Check status</button>}</div>
      </>) },
      { title: 'Send yourself a test', done: false, body: data.channels.WHATSAPP ? tester('WHATSAPP', 'Sends the payment confirmation template with example details. It must be approved first.') : <p className="x-hint">Connect your number first.</p> },
    ],
    sms: [
      { title: 'Choose your SMS service', done: data.channels.SMS, body: <Field label="Service" hint="MSG91 suits Indian numbers. Twilio suits customers abroad."><select className="erp-input" value={sms} onChange={(e) => { set({ SMS_PROVIDER: e.target.value }); setOpenStep(1); }}><option value="msg91">MSG91 (India)</option><option value="twilio">Twilio</option></select></Field> },
      { title: 'Enter the details', done: data.channels.SMS, body: sms === 'msg91' ? (<>
        <p className="x-hint">Indian law requires your business, sender name and each message to be registered on a DLT portal first. Then add the messages as templates in <A href="https://control.msg91.com">MSG91</A> and paste their IDs here. Use these variable names in each template:</p>
        {form(['SMS_PROVIDER', 'MSG91_AUTH_KEY', ...Object.keys(data.smsVars).map((k) => `MSG91_TEMPLATE_${k}`)], <>{input('MSG91_AUTH_KEY', { hint: 'If MSG91 has IP security on, allow your server’s address.' })}{Object.entries(data.smsVars).map(([k, v]) => input(`MSG91_TEMPLATE_${k}`, { hint: `Variables: ${v.join(', ')}` }))}</>, 'Save', undefined, { SMS_PROVIDER: 'msg91' })}
      </>) : (<>
        <p className="x-hint">These are on the front page of the <A href="https://console.twilio.com">Twilio console</A>.</p>
        {form(['SMS_PROVIDER', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'], <>{input('TWILIO_ACCOUNT_SID')}{input('TWILIO_AUTH_TOKEN')}{input('TWILIO_FROM', { type: 'tel', hint: 'With country code, for example +14155550100' })}</>, 'Save and check', 'sms', { SMS_PROVIDER: 'twilio' })}
      </>) },
      { title: 'Send yourself a test', done: Boolean(data.verified.sms), body: data.channels.SMS ? tester('SMS', sms === 'msg91' ? 'Uses your payment confirmation template with example details.' : undefined) : <p className="x-hint">Finish the details first.</p> },
    ],
    reminders: [
      { title: 'Connect at least one channel', done: anyChannel, body: <p className="x-hint">Set up email, WhatsApp or SMS from the list first. Email is the quickest.</p> },
      { title: 'Choose which reminders to send', done: false, body: <><p className="x-hint">Turn on overdue reminders, the low stock summary or payment confirmations, and edit their wording.</p>{go('alerts', 'Open Alerts & campaigns')}</> },
      { title: 'Turn on automatic sending', done: data.autoSend || data.schedulerReady, body: (<>
        <label className="x-switch"><input type="checkbox" checked={data.autoSend} disabled={busy === 'flag'} onChange={(e) => (!e.target.checked || window.confirm('Turn on automatic sending? Reminders that are due will go to real customers.')) && flag({ autoSend: e.target.checked })} />Send due reminders while Bizora is open</label>
        <p className="x-hint">Checks about every 20 minutes while an owner or manager has Bizora open.{data.autoSendLast && new Date(data.autoSendLast).getFullYear() > 2000 ? ` Last check: ${when(data.autoSendLast)}.` : ''} {data.schedulerReady ? 'The server also checks on its own schedule.' : 'To send when nobody has it open, your developer can set CRON_SECRET on the server.'}</p>
      </>) },
    ],
    gst: [{ title: 'Add your GSTIN, address and PIN code', done: data.ready.gst, body: <><p className="x-hint">These go on GST returns, e-invoices and e-way bills. The GST screen also lists products without an HSN code.</p>{go('gst', 'Open GST & e-invoice')}</> }],
    scanner: [
      { title: 'Connect a camera or a scanner', done: Boolean(devices.cameraId) || devices.scanner, body: <><p className="x-hint">Choose a camera, or test a USB or Bluetooth scanner. Repeat this on each computer or phone that scans.</p>{go('devices', 'Open Devices')}</> },
      { title: 'Give products their barcodes', done: false, body: <><p className="x-hint">Scan into the barcode field when you add or edit a product, or import a Barcode column from CSV.</p>{go('products', 'Open Products')}</> },
    ],
    printer: [{ title: 'Choose and test your printer', done: devices.printer !== 'none', body: <><p className="x-hint">Any printer works through the normal print window. Chrome and Edge can also print directly to a receipt printer and open a cash drawer.</p>{go('devices', 'Open Devices')}</> }],
    app: [{ title: 'Add Bizora to this device', done: pwa.installed, body: pwa.installed ? <p className="x-hint">Bizora is installed here.</p> : <><p className="x-hint">On iPhone, open Bizora in Safari, tap Share, then Add to Home Screen. On Mac, choose File, Add to Dock in Safari. On Android, or Chrome and Edge, use the button below. This is the web app in its own window, not an App Store app.</p>{pwa.canInstall && !pwa.isIos && <button type="button" className="erp-btn erp-btn--primary" onClick={pwa.triggerInstall}>Install Bizora</button>}</> }],
  };
  const state: Record<Id, 'ready' | 'started' | 'none'> = {
    assistant: data.verified.assistant ? 'ready' : data.ready.assistant ? 'started' : 'none',
    payments: data.verified.payments ? (data.ready.webhook ? 'ready' : 'started') : data.ready.payments ? 'started' : 'none',
    upi: data.ready.upi ? 'ready' : 'none',
    email: data.verified.email ? 'ready' : data.channels.EMAIL ? 'started' : 'none',
    whatsapp: data.verified.whatsapp ? (templates?.some((t) => t.status === 'APPROVED') ? 'ready' : 'started') : data.channels.WHATSAPP ? 'started' : 'none',
    sms: data.verified.sms ? 'ready' : data.channels.SMS ? 'started' : 'none',
    reminders: anyChannel && (data.autoSend || data.schedulerReady) ? 'ready' : 'none',
    gst: data.ready.gst ? 'ready' : 'none',
    scanner: devices.cameraId || devices.scanner ? 'ready' : 'none',
    printer: devices.printer !== 'none' ? 'ready' : 'none',
    app: pwa.installed ? 'ready' : 'none',
  };
  const list = steps[active];
  const firstOpen = list.findIndex((x) => !x.done);
  const current = openStep ?? (firstOpen === -1 ? list.length - 1 : firstOpen);
  const item = ITEMS.find((i) => i.id === active)!;
  const readyCount = ITEMS.filter((i) => state[i.id] === 'ready').length;

  return (
    <View title="Setup centre" intro={`Connect payments, messages, the assistant and your equipment. ${readyCount} of ${ITEMS.length} ready.`} isLive={isLive}>
      {!data.canSaveSecrets && <div className="x-note x-note--bad">Keys cannot be saved yet. Set APP_ENCRYPTION_KEY on the server first.</div>}
      {data.canSaveSecrets && !data.dedicatedKey && <div className="x-note x-note--warn">Before going live, set APP_ENCRYPTION_KEY on the server and then enter your keys. Keys saved without it stop working if the Firebase key is replaced.</div>}
      <div className="setup">
        <nav className="erp-card setup__list" aria-label="Connections">
          {ITEMS.map((i) => (
            <button key={i.id} type="button" className="setup__item" aria-current={active === i.id ? 'true' : undefined} onClick={() => pick(i.id)}>
              <span className={`setup__dot setup__dot--${state[i.id]}`} aria-hidden="true" /><span className="setup__name"><strong>{i.name}</strong><small>{i.about}</small></span>
              <span className="setup__state">{{ ready: 'Ready', started: 'Not finished', none: '' }[state[i.id]]}</span>
            </button>))}
        </nav>
        <section className="erp-card setup__panel" ref={panel} aria-labelledby="setup-h" key={active}>
          <div className="erp-card__head"><div><h2 id="setup-h">{item.name}</h2><p>{item.about}</p></div>{state[active] === 'ready' && <span className="erp-badge erp-badge--ok">Ready</span>}</div>
          <div aria-live="polite">{note && <div className={`x-note ${note.tone === 'bad' ? 'x-note--bad' : ''}`} style={{ marginBottom: 14 }}>{note.text}</div>}</div>
          {active === 'assistant' && <div className="dock__setup" style={{ marginBottom: 18 }}><strong>{data.ready.assistant ? 'Change the key or teach it more' : 'New to this?'}</strong><span>The guided setup opens Google’s key page, checks your key, and lets you add your business rules.</span><button type="button" className="erp-btn erp-btn--primary" onClick={openSetup}>Open guided setup</button></div>}
          <ol className="steps">
            {list.map((x, n) => (
              <li key={x.title} className={`steps__item ${x.done ? 'steps__item--done' : ''} ${n === current ? 'steps__item--open' : ''}`}>
                <button type="button" className="steps__head" aria-expanded={n === current} onClick={() => setOpenStep(n)}><span className="steps__n">{x.done ? '✓' : n + 1}</span>{x.title}{x.done && <span className="x-sr">, done</span>}</button>
                {n === current && <div className="steps__body">{x.body}</div>}
              </li>))}
          </ol>
        </section>
      </div>
    </View>
  );
}
