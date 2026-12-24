// Small BM25 index. The corpus (help articles plus a business's own notes) is small enough to rank in memory.
const STOP = new Set('a an and are as at be been by can could did do does for from had has have how i if in into is it its me my of on or our please should show tell that the their them then there these this to us was we were what when where which who why will with would you your about give'.split(' '));

export function tokenize(text) {
  return (String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map((t) => (/^[a-z]+$/.test(t) ? t.replace(/(ies)$/, 'y').replace(/(sses)$/, 'ss').replace(/([^s])s$/, '$1').replace(/(ing|ed)$/, (m, _g, at) => (at >= 4 ? '' : m)) : t));
}

/** Splits long text on paragraph boundaries into chunks of roughly `size` characters. */
export function chunkText(text, size = 900) {
  const chunks = [];
  let buf = '';
  for (const para of String(text).split(/\n\s*\n/).flatMap((p) => (p.length > size ? p.match(new RegExp(`[\\s\\S]{1,${size}}(?:\\s|$)|[\\s\\S]{1,${size}}`, 'g')) : [p]))) {
    if (buf && buf.length + para.length > size) {
      chunks.push(buf.trim());
      buf = '';
    }
    buf += `${para}\n\n`;
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

/**
 * Ranks docs ({ title, text }) for a query. `coverage` is the share of distinct query words found in the document;
 * it is what the relevance gate uses, because a raw BM25 score has no fixed scale.
 */
export function rank(query, docs, { k1 = 1.4, b = 0.7 } = {}) {
  const terms = [...new Set(tokenize(query))];
  if (!terms.length || !docs.length) return [];
  const indexed = docs.map((doc) => {
    const tokens = [...tokenize(doc.title), ...tokenize(doc.title), ...tokenize(doc.text)];
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    return { doc, tf, len: tokens.length };
  });
  const avg = indexed.reduce((s, d) => s + d.len, 0) / indexed.length || 1;
  const idf = new Map(terms.map((t) => {
    const n = indexed.filter((d) => d.tf.has(t)).length;
    return [t, Math.log(1 + (indexed.length - n + 0.5) / (n + 0.5))];
  }));
  return indexed
    .map(({ doc, tf, len }) => {
      let score = 0;
      let hits = 0;
      for (const t of terms) {
        const f = tf.get(t);
        if (!f) continue;
        hits += 1;
        score += (idf.get(t) * f * (k1 + 1)) / (f + k1 * (1 - b + (b * len) / avg));
      }
      return { doc, score, hits, coverage: hits / terms.length };
    })
    .filter((r) => r.hits > 0)
    .sort((a, b2) => b2.score - a.score);
}
