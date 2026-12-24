// Retrieval for the assistant. Help articles and a business's own notes are split into passages, then ranked
// with BM25 after the question is expanded with synonyms. Only strong matches are returned, so a question
// outside the app gets no passages rather than a weak guess.
import { HELP_ARTICLES } from './helpArticles.js';
import { chunkText, rank, tokenize } from './textSearch.js';

// Words people use that the articles name differently. Keep this list short and specific.
const SYNONYMS = {
  sell: ['sale', 'invoice'], sold: ['sale'], sale: ['sell'], selling: ['sale'],
  bill: ['invoice'], invoices: ['invoice'], billing: ['invoice'],
  due: ['receivable', 'outstanding'], dues: ['receivable', 'outstanding'], owe: ['payable', 'receivable'], owes: ['receivable', 'outstanding'], owed: ['receivable'], udhaar: ['receivable'], baki: ['receivable'],
  stock: ['inventory'], maal: ['inventory'], finish: ['out', 'zero'], empty: ['out', 'zero'], low: ['reorder'], reorder: ['low'],
  buy: ['purchase'], bought: ['purchase'], purchases: ['purchase'], supplier: ['vendor'], vendor: ['supplier'],
  pay: ['payment'], paid: ['payment'], money: ['payment'], receipt: ['payment'], collect: ['payment', 'receivable'],
  refund: ['reverse'], reverse: ['cancel'], undo: ['cancel', 'reverse'], void: ['cancel'],
  remove: ['delete', 'archive'], delete: ['remove'], archive: ['delete'],
  staff: ['team', 'role'], employee: ['team', 'payroll'], access: ['permission', 'role'], permission: ['access', 'role'], role: ['permission'],
  approve: ['confirm', 'permission'], confirm: ['confirmation', 'permission'], otp: ['confirmation', 'code'], code: ['confirmation'],
  salary: ['payroll'], wages: ['payroll'], attendance: ['payroll'],
  print: ['pdf'], download: ['pdf', 'export'], export: ['download', 'csv'], csv: ['export', 'import'], excel: ['csv', 'import'],
  godown: ['warehouse'], location: ['warehouse'], transfer: ['warehouse'],
  gst: ['gstr', 'einvoice', 'hsn'], einvoice: ['gst'], eway: ['gst'],
  kharcha: ['expense'], spend: ['expense'], spent: ['expense'], cost: ['expense'],
  login: ['sign'], signin: ['sign'], password: ['reset', 'forgot'], register: ['account'],
  scanner: ['barcode', 'scan'], barcode: ['scanner'], camera: ['device', 'scanner'], printer: ['device'],
  app: ['offline', 'install'], install: ['offline', 'app'], mobile: ['offline', 'phone'],
};

// Passages are built once per process and reused. Notes are added per business, so they are not cached here.
let helpPassages = null;
export function helpIndex() {
  if (!helpPassages) {
    helpPassages = HELP_ARTICLES.flatMap((a) =>
      chunkText(a.text, 420).map((text, i) => ({
        id: `help:${a.id}:${i}`,
        title: `${a.title} ${a.aliases}`,
        text: i === 0 ? text : `${a.title}. ${text}`,
        module: a.module,
        kind: 'help',
      }))
    );
  }
  return helpPassages;
}

function expandedTerms(query) {
  const base = [...new Set(tokenize(query))];
  const extra = base.flatMap((t) => SYNONYMS[t] || []).flatMap((s) => tokenize(s));
  return { base, expanded: [...base, ...extra] };
}

/**
 * Ranks passages for a question. Returns at most `k` passages, each with its score.
 * Passages are kept only when they cover most of the best-covered passage's share of the question's own words.
 * This keeps weak matches out and ranks well-covered passages first.
 */
export function retrieve(query, passages, { k = 4 } = {}) {
  const { base, expanded } = expandedTerms(query);
  if (!base.length || !passages.length) return [];
  const ranked = rank(expanded.join(' '), passages);
  if (!ranked.length) return [];
  const baseSet = new Set(base);
  const scored = ranked.map((r) => {
    const words = tokenize(`${r.doc.title} ${r.doc.text}`);
    const own = base.filter((t) => words.includes(t)).length;
    return { ...r, ownCoverage: own / base.length };
  });
  // A passage that covers more of the question's own words beats one that only shares a rare word.
  const bestCoverage = Math.max(...scored.map((r) => r.ownCoverage));
  const floor = Math.max(baseSet.size === 1 ? 0.01 : 0.34, bestCoverage * 0.8);
  return scored
    .filter((r) => r.ownCoverage >= floor && r.score > 0)
    .sort((a, b) => b.ownCoverage - a.ownCoverage || b.score - a.score)
    .slice(0, k)
    .map((r) => ({ ...r.doc, score: r.score }));
}
