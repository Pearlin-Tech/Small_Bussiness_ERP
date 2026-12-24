import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { fail, handle, parse } from '../lib/http.js';
import { assistantConfig, loadSettings } from '../lib/integrations.js';
import { helpIndex } from '../lib/ai/retrieval.js';
import { chunkText } from '../lib/ai/textSearch.js';
import { smallTalkReply } from '../lib/ai/smalltalk.js';
import { gateQuestion, parsePeriod, SUGGESTIONS } from '../lib/ai/gate.js';
import { retrieveLive } from '../lib/ai/retrievers.js';
import { describeAiError, streamAnswer } from '../lib/ai/assistant.js';

export const assistantRouter = express.Router();
assistantRouter.use(requireFirebaseAuth, requireActiveMembership);

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT) || 200;
const ROLES = ['OWNER', 'MANAGER', 'SALES', 'PURCHASING'];

async function notesFor(businessId, role) {
  const notes = await prisma.knowledgeDoc.findMany({ where: { businessId } });
  return notes.filter((n) => !n.roles.length || n.roles.includes(role)).flatMap((n) => chunkText(n.content).map((text, i) => ({ id: `note:${n.id}:${i}`, title: n.title, text, kind: 'note', module: 'assistant' })));
}

assistantRouter.get('/', handle(async (req, res) => {
  const { businessId, role, user } = req.auth;
  const where = { businessId };
  const [settings, notes, recent, invoices, customers, products, suppliers, expenses] = await Promise.all([
    loadSettings(businessId),
    prisma.knowledgeDoc.findMany({ where: { businessId }, orderBy: { updatedAt: 'desc' } }),
    prisma.aiQuery.findMany({ where: { businessId, userId: user.id }, orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, question: true, outcome: true, createdAt: true } }),
    ...(role === 'OWNER' ? [prisma.invoice.count({ where }), prisma.customer.count({ where: { ...where, archived: false } }), prisma.product.count({ where: { ...where, active: true } }), prisma.supplier.count({ where: { ...where, archived: false } }), prisma.expense.count({ where })] : []),
  ]);
  res.json({
    connected: Boolean(assistantConfig(settings)),
    provider: assistantConfig(settings)?.provider || null,
    records: role === 'OWNER' ? { invoices, customers, products, suppliers, expenses } : null,
    suggestions: SUGGESTIONS[role],
    recent,
    notes: notes.filter((n) => role === 'OWNER' || role === 'MANAGER' || !n.roles.length || n.roles.includes(role)).map((n) => ({ id: n.id, title: n.title, content: n.content, roles: n.roles, createdByName: n.createdByName, updatedAt: n.updatedAt })),
  });
}));

const askSchema = z.object({ question: z.string().trim().min(1, 'Type a question.').max(2000), conversationId: z.string().max(60).optional() });

/** Streams server-sent events: meta, text, source, done. Declined questions finish without any model call. */
assistantRouter.post('/ask', createRateLimiter({ windowMs: 60_000, max: 20, message: 'That is a lot of questions at once. Wait a minute and try again.' }), handle(async (req, res) => {
  const { question, conversationId = crypto.randomUUID() } = parse(askSchema, req.body);
  const { businessId, role, user } = req.auth;
  const history = (await prisma.aiQuery.findMany({ where: { businessId, userId: user.id, conversationId, outcome: { in: ['ANSWERED', 'EXTRACTED'] } }, orderBy: { createdAt: 'desc' }, take: 3 })).reverse();
  const gate = gateQuestion({ question, role, docs: [...helpIndex(), ...(await notesFor(businessId, role))], previous: history.at(-1)?.question });

  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  const send = (type, data) => res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`);
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  const finish = async ({ answer, outcome, reason = null, sources = [], usage = {} }) => {
    const row = await prisma.aiQuery.create({
      data: { businessId, userId: user.id, conversationId, question: question.slice(0, 500), answer, outcome, reason, sources, inputTokens: (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0), outputTokens: usage.output_tokens || 0 },
    }).catch((err) => console.error('Assistant log failed:', err.message));
    send('done', { outcome, reason, conversationId, id: row?.id });
    res.end();
  };
  const declined = (reason, message) => {
    send('text', { text: message });
    if (reason !== 'ROLE') send('suggestions', { items: SUGGESTIONS[role] });
    return finish({ answer: message, outcome: 'DECLINED', reason });
  };

  try {
    if (gate.smalltalk) {
      const message = smallTalkReply(gate.smalltalk, { name: user.name, role });
      send('text', { text: message });
      send('suggestions', { items: SUGGESTIONS[role] });
      return await finish({ answer: message, outcome: 'SMALLTALK' });
    }
    if (!gate.allow) return await declined(gate.reason, gate.message);
    const period = parsePeriod(gate.query === question ? question : `${question} ${gate.query}`);
    const live = await retrieveLive({ businessId, role, topics: gate.topics, query: gate.query, invoiceNo: gate.invoiceNo, period, guide: gate.guide });
    const docs = [...live, ...gate.passages];
    if (!docs.length) return await declined('NOT_FOUND', gate.invoiceNo ? `I could not find ${gate.invoiceNo} in the records you can see.` : 'I could not find a matching customer, supplier or topic in the records you can see.');

    const sources = docs.map((d) => ({ title: d.title, module: d.module, kind: d.kind, text: d.text }));
    send('meta', { sources });

    const ai = assistantConfig(await loadSettings(businessId));
    const since = new Date(Date.now() - 86_400_000);
    const used = ai ? await prisma.aiQuery.count({ where: { businessId, outcome: 'ANSWERED', createdAt: { gte: since } } }) : 0;
    // Without a key (or past the daily limit) the retrieved facts are still useful, so show them as they are.
    const plain = async (note, reason) => {
      const answer = docs.slice(0, 2).map((d) => d.text).join('\n\n');
      send('text', { text: answer });
      if (note) send('note', { text: note });
      docs.slice(0, 2).forEach((_, i) => send('source', { index: i }));
      return finish({ answer, outcome: 'EXTRACTED', reason, sources: sources.slice(0, 2) });
    };
    if (!ai) return await plain('Shown straight from your records. Connect an AI key in the Setup centre for written answers.', 'NO_KEY');
    if (used >= DAILY_LIMIT) return await plain('Today’s limit for written answers is used up, so this is straight from your records.', 'DAILY_LIMIT');

    let started = false;
    try {
      const r = await streamAnswer({
        ...ai, question, history, docs, signal: abort.signal,
        onText: (text) => { started = true; send('text', { text }); },
        onSource: (index) => send('source', { index }),
      });
      if (r.declined || !r.text) {
        if (!started) return await plain('The AI did not answer this one, so this is straight from your records.', 'MODEL_DECLINED');
        send('note', { text: 'This answer was cut short.' });
      }
      return await finish({ answer: r.text, outcome: 'ANSWERED', sources: r.cited.map((i) => sources[i]), usage: r.usage });
    } catch (err) {
      if (abort.signal.aborted) return undefined;
      console.error('Assistant model error:', err.status || '', err.name);
      if (!started) return await plain(`${describeAiError(err)} This is straight from your records.`, 'MODEL_ERROR');
      send('note', { text: 'The connection was lost before the answer finished.' });
      return await finish({ answer: '', outcome: 'FAILED', reason: 'STREAM_LOST' });
    }
  } catch (err) {
    console.error('Assistant failed:', err.message);
    send('error', { message: 'I could not read the records just now. Please try again.' });
    return res.end();
  }
}));

const noteSchema = z.object({ title: z.string().trim().min(2, 'Add a title.').max(120), content: z.string().trim().min(10, 'Write a little more.').max(20_000, 'Keep a note under 20,000 characters.'), roles: z.array(z.enum(ROLES)).default([]) });
assistantRouter.post('/notes', requireRole('OWNER', 'MANAGER'), handle(async (req, res) => {
  const d = parse(noteSchema, req.body);
  if ((await prisma.knowledgeDoc.count({ where: { businessId: req.auth.businessId } })) >= 100) throw fail(409, 'You have reached 100 notes. Delete one first.');
  const n = await prisma.knowledgeDoc.create({ data: { ...d, businessId: req.auth.businessId, createdByName: req.auth.user.name } });
  res.status(201).json({ id: n.id });
}));
assistantRouter.delete('/notes/:id', requireRole('OWNER', 'MANAGER'), handle(async (req, res) => {
  const r = await prisma.knowledgeDoc.deleteMany({ where: { id: req.params.id, businessId: req.auth.businessId } });
  if (!r.count) throw fail(404, 'Note not found.');
  res.json({ ok: true });
}));
