// Google Gemini over its REST API. The key travels in a header, never in the URL.
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
// Quick general models first. Only ones the key can actually use are ever chosen.
const PREFERRED = ['gemini-helium', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];
const NOT_TEXT = /(image|banana|tts|live|audio|transcribe|embedding|veo|lyria|omni|genie|robotics|computer|translate|aqa)/i;

export class GeminiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function call(apiKey, path, { body, signal } = {}) {
  const res = await fetch(`${BASE}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': apiKey, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60_000)]) : AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const e = (Array.isArray(data) ? data[0] : data)?.error;
    throw new GeminiError(e?.details?.some((d) => d.reason === 'API_KEY_INVALID') ? 401 : res.status, e?.message || `Gemini returned ${res.status}`);
  }
  return res;
}

export async function listGeminiModels(apiKey) {
  const { models = [] } = await (await call(apiKey, 'models?pageSize=1000')).json();
  const usable = models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && /gemini/i.test(m.name) && !NOT_TEXT.test(m.name))
    .map((m) => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name }));
  return usable.sort((a, b) => (PREFERRED.indexOf(a.id) + 1 || 99) - (PREFERRED.indexOf(b.id) + 1 || 99));
}

/** Finds a model that answers with this key. Some listed models have no free quota, so each is tried in turn. */
export async function checkGemini(apiKey, wanted) {
  const models = await listGeminiModels(apiKey);
  if (!models.length) throw new GeminiError(404, 'This key has no text models available.');
  const order = [...models.filter((m) => m.id === wanted), ...models.filter((m) => m.id !== wanted)].slice(0, wanted ? 1 : 5);
  let last;
  for (const m of order) {
    try {
      await call(apiKey, `models/${encodeURIComponent(m.id)}:generateContent`, { body: { contents: [{ role: 'user', parts: [{ text: 'Reply with the word OK.' }] }], generationConfig: { maxOutputTokens: 256 } } });
      return { model: m.id, models };
    } catch (err) {
      last = err;
      if (err.status === 401) throw err;
    }
  }
  throw last;
}

/**
 * Streams an answer. Gemini has no document citations in this mode, so it is asked to mark sources as [1], [2].
 * The markers are removed from the text and reported through onSource.
 */
export async function streamGemini({ apiKey, model, system, question, history, docs, onText, onSource, signal }) {
  const passages = docs.map((d, i) => `<source id="${i + 1}" title="${d.title.replace(/"/g, "'")}">\n${d.text}\n</source>`).join('\n\n');
  const res = await call(apiKey, `models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    signal,
    body: {
      systemInstruction: { parts: [{ text: `${system}\n\nAfter each statement, mark the source it came from with its number in square brackets, such as [1]. Use only the numbers given.` }] },
      contents: [
        ...history.flatMap((h) => [{ role: 'user', parts: [{ text: h.question }] }, { role: 'model', parts: [{ text: h.answer }] }]),
        { role: 'user', parts: [{ text: `${passages}\n\nQuestion: ${question}` }] },
      ],
      generationConfig: { maxOutputTokens: 8000 },
    },
  });

  let text = '';
  let held = '';
  let usage = {};
  let reason = null;
  const cited = [];
  const release = (chunk, last) => {
    held += chunk;
    // Hold back a marker that is still arriving, e.g. " [1", so it is never shown half-written.
    const open = last ? -1 : held.search(/\s*\[[\d,\s]*$|\s+$/);
    const ready = open >= 0 ? held.slice(0, open) : held;
    held = open >= 0 ? held.slice(open) : '';
    const clean = ready.replace(/\s*\[(\d+(?:\s*,\s*\d+)*)\]/g, (_, ids) => {
      for (const n of ids.split(',')) {
        const i = Number(n) - 1;
        if (i >= 0 && i < docs.length && !cited.includes(i)) {
          cited.push(i);
          onSource(i);
        }
      }
      return '';
    });
    if (clean) {
      text += clean;
      onText(clean);
    }
  };

  const decoder = new TextDecoder();
  let buf = '';
  for await (const part of res.body) {
    buf += decoder.decode(part, { stream: true });
    const lines = buf.split(/\r?\n/);
    buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = JSON.parse(line.slice(5));
      if (data.promptFeedback?.blockReason) reason = 'BLOCKED';
      const c = data.candidates?.[0];
      if (c?.finishReason) reason = c.finishReason;
      for (const p of c?.content?.parts || []) if (p.text && !p.thought) release(p.text, false);
      if (data.usageMetadata) usage = { input_tokens: data.usageMetadata.promptTokenCount || 0, output_tokens: (data.usageMetadata.candidatesTokenCount || 0) + (data.usageMetadata.thoughtsTokenCount || 0) };
    }
  }
  release('', true);
  return { text: text.trim(), cited, usage, declined: Boolean(reason) && !['STOP', 'MAX_TOKENS'].includes(reason), truncated: reason === 'MAX_TOKENS' };
}
