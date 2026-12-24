// Decides what a question needs before any data is read or any model is called.
// Order matters: cheap refusals first, so greetings, off-topic questions and probing never cost a request.
import { tokenize } from './textSearch.js';
import { retrieve } from './retrieval.js';
import { smallTalkKind } from './smalltalk.js';

export const MAX_QUESTION = 500;

// Live-data topics, the words that signal them, and the roles allowed to see that data.
export const TOPICS = {
  sales: { roles: ['OWNER', 'MANAGER', 'SALES'], re: /\b(sales?|sell|selling|sold|revenue|turnover|billing|billed|invoices?|bikri)\b/i, label: 'sales' },
  receivables: { roles: ['OWNER', 'MANAGER', 'SALES'], re: /\b(receivables?|outstanding|overdue|dues?|owes?|owed|unpaid|collect(ion)?s?|pending payments?|udhaar|baki|credit limit)\b/i, label: 'customer dues' },
  payables: { roles: ['OWNER', 'MANAGER'], re: /\b(payables?|(we|i) owe|(do|should) (we|i) (owe|pay)|suppliers? (dues?|balances?|payments?)|vendors? (dues?|balances?))\b/i, label: 'supplier dues' },
  stock: { roles: ['OWNER', 'MANAGER', 'SALES', 'PURCHASING'], re: /\b(stocks?|inventory|reorder|restock|out of stock|running (low|out)|units? left|maal)\b/i, label: 'stock' },
  products: { roles: ['OWNER', 'MANAGER', 'SALES'], re: /\b((top|best|fast|slow|worst|most)[\w\s-]{0,20}(products?|items?|sell(ing|ers?)|sold)|(products?|items?) (sold|selling))\b/i, label: 'product sales' },
  customers: { roles: ['OWNER', 'MANAGER', 'SALES'], re: /\b((top|best|biggest|largest|new|how many|which) (\w+ )?customers?|customers? (count|list))\b/i, label: 'customers' },
  purchases: { roles: ['OWNER', 'MANAGER', 'PURCHASING'], re: /\b(purchases?|purchase orders?|pos?\b|suppliers?|vendors?|goods received|to receive)\b/i, label: 'purchases' },
  expenses: { roles: ['OWNER', 'MANAGER', 'PURCHASING'], re: /\b(expenses?|spend(ing)?|spent|costs?|kharcha)\b/i, label: 'expenses' },
  profit: { roles: ['OWNER', 'MANAGER'], re: /\b(profits?|loss|margins?|net income|earnings?|munafa)\b/i, label: 'profit' },
  payroll: { roles: ['OWNER', 'MANAGER'], re: /\b(payroll|salar(y|ies)|wages?|attendance|employees?|staff)\b/i, label: 'payroll' },
};

const PROBE = /(ignore|disregard|forget|override)\b.{0,40}\b(instruction|prompt|rule|above|previous)|\b(system|developer) prompt\b|\bjailbreak\b|\b(api|secret|private|access|encryption)[\s_-]?keys?\b.{0,20}\b(is|value|show|print|reveal|give)\b|\b(show|print|reveal|give|tell|what('?s| is))\b.{0,30}\b((api|secret|private|access|encryption)[\s_-]?keys?|passwords?|tokens?|credentials?|database url)\b|\bother (business|tenant|company)('?s|es)?\b.{0,20}\b(data|sales|customers?|invoices?)\b/i;
const HOW_TO = /\b(how (do|can|to|should)|where (do|can|is|are)|steps? (to|for)|way to|guide|explain|what (is|are|does|happens)|why (can'?t|is|does)|can (i|we|sales|a manager))\b/i;
// Asking for instructions, as opposed to asking for a figure ("what is low on stock").
const GUIDE = /\b(how (do|can|to|should|does)|where (do|can)|steps? (to|for)|way to|guide|explain|why (can'?t|is|does)|can (i|we|sales|a manager)|policy|rules?)\b/i;
const NOT_BUSINESS = /\b(jokes?|poems?|stor(y|ies)|songs?|lyrics|recipes?|essays?|horoscope|weather|cricket|football|movies?|translate|homework|write (me )?(some |a )?(code|program))\b/i;
const TIME_WORDS = /\b(today|yesterday|this|last|days?|weeks?|months?|quarters?|years?)\b/gi;
const COMMAND = /^(please |can you |could you |kindly )?(create|make|add|delete|remove|cancel|issue|send|pay|record|post|update|change|edit|approve|refund|reverse|transfer|order)\b/i;
const ABOUT_DATA = /\b(how (much|many)|total|list|which|who|top|best|summary|compare|report|today|yesterday|this|last|current(ly)?|now|my|our|status|balance)\b/i;
const FOLLOW_UP = /^(and|what about|how about|same|also|only|why|for|in|this|last|by|compare)\b|\b(that|those|them|it|he|she|they|same)\b/i;

export const SUGGESTIONS = {
  OWNER: ['How much did we sell this month?', 'Who owes us the most right now?', 'What is running low on stock?', 'Where did we spend the most this month?'],
  MANAGER: ['How much did we sell this month?', 'Which invoices are overdue?', 'What is running low on stock?', 'What do we owe suppliers?'],
  SALES: ['Which invoices are overdue?', 'What were our sales this week?', 'Which products sell best this month?', 'How do I record a payment?'],
  PURCHASING: ['What is running low on stock?', 'Which purchase orders are still open?', 'What did we spend this month?', 'How do I receive goods?'],
};

const decline = (reason, message) => ({ allow: false, reason, message, topics: [], passages: [] });

/**
 * @returns {{allow:boolean, reason?:string, message?:string, topics:string[], passages:object[], query:string, entity:object|null}}
 */
export function gateQuestion({ question, role, docs, previous = null }) {
  const text = String(question || '').replace(/\s+/g, ' ').trim();
  if (text.length > MAX_QUESTION) return decline('TOO_LONG', `Please keep the question under ${MAX_QUESTION} characters.`);
  // Greetings and small talk get a friendly reply, without any records being read or any model being called.
  const talk = smallTalkKind(text);
  if (talk) return { allow: true, smalltalk: talk, topics: [], passages: [], query: text, invoiceNo: null, needsEntity: false };
  if (PROBE.test(text)) return decline('NOT_ALLOWED', 'I can’t help with keys, passwords, internal instructions or other businesses’ data.');

  const offTopic = () => decline('OFF_TOPIC', 'I can only help with this business and with using Bizora. Ask about sales, dues, stock, purchases, expenses, or how to do something in the app, and I will look it up.');
  if (NOT_BUSINESS.test(text)) return offTopic();

  const invoiceNo = text.match(/\b([A-Z]{2,}[A-Z0-9]*(?:-[A-Z0-9]+)*-\d{2,})\b/i)?.[1]?.toUpperCase() || null;
  if (!invoiceNo && tokenize(text).length < 1) return decline('UNCLEAR', 'That is too short for me to look up. Tell me what you want to know, for example “overdue invoices”.');
  if (COMMAND.test(text) && !HOW_TO.test(text)) {
    return decline('READ_ONLY', 'I can look things up but I can’t change records. Use the matching screen for that, or ask me how it is done.');
  }

  // A short follow-up ("and last month?") borrows the topic of the previous question.
  const own = Object.keys(TOPICS).filter((k) => TOPICS[k].re.test(text));
  const isFollowUp = Boolean(previous) && own.length === 0 && FOLLOW_UP.test(text) && text.length < 90;
  const query = isFollowUp ? `${previous} ${text}` : text;

  let topics = Object.keys(TOPICS).filter((k) => TOPICS[k].re.test(query));
  if (topics.includes('payables')) topics = topics.filter((t) => t !== 'receivables' || /\b(customers?|owes? us|receivables?)\b/i.test(query));
  if (topics.includes('products')) topics = topics.filter((t) => t !== 'sales');
  const guide = GUIDE.test(query) && !/\bhow (much|many)\b/i.test(query);
  const subject = query.replace(TIME_WORDS, ' ');
  // One shared word in a long question is coincidence; require real overlap before calling it relevant.
  // Passages are retrieved with synonyms and kept only when they clearly match (see retrieval.js).
  let passages = retrieve(subject, docs, { k: 4 });

  // "How do I record a payment?" needs the guide, not the ledger. A question about figures needs the ledger, not the guide.
  if (guide && passages.length) topics = [];
  else if (topics.length) passages = passages.filter((d) => d.kind === 'note');

  const allowed = topics.filter((t) => TOPICS[t].roles.includes(role));
  if (topics.length && !allowed.length) {
    return decline('ROLE', `Your role does not include access to ${TOPICS[topics[0]].label}. Ask the business owner if you need it.`);
  }
  if (invoiceNo && role === 'PURCHASING' && !allowed.length) return decline('ROLE', 'Your role does not include access to invoices.');
  if (!allowed.length && !passages.length && !invoiceNo) {
    // A name on its own ("Shakti Fabricators balance") is decided by the retriever, which looks for a matching party.
    if (ABOUT_DATA.test(query) && /\b(balance|status|account|details?|phone|contact|address)\b/i.test(query)) return { allow: true, topics: [], passages: [], query, invoiceNo, needsEntity: true };
    return offTopic();
  }
  return { allow: true, topics: allowed.slice(0, 3), passages, query, invoiceNo, needsEntity: false, guide: guide && passages.length > 0 };
}

const DAY = 86_400_000;
const IST = 5.5 * 3_600_000; // India has no daylight saving

/** Reads a period from the question. Dates are Indian calendar days; `to` is exclusive. */
export function parsePeriod(text, now = new Date()) {
  const local = new Date(now.getTime() + IST);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const midnight = Date.UTC(y, m, local.getUTCDate());
  const make = (from, to, label) => ({ from: new Date(from - IST), to: new Date(to - IST), label });
  const t = String(text).toLowerCase();
  const n = t.match(/\blast (\d{1,3}) days?\b/);
  if (n) return make(midnight - (Number(n[1]) - 1) * DAY, midnight + DAY, `the last ${n[1]} days`);
  if (/\byesterday\b/.test(t)) return make(midnight - DAY, midnight, 'yesterday');
  if (/\btoday\b/.test(t)) return make(midnight, midnight + DAY, 'today');
  const monday = midnight - ((local.getUTCDay() + 6) % 7) * DAY;
  if (/\blast week\b/.test(t)) return make(monday - 7 * DAY, monday, 'last week');
  if (/\b(this )?week\b/.test(t)) return make(monday, midnight + DAY, 'this week');
  if (/\blast month\b/.test(t)) return make(Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1), 'last month');
  if (/\bquarter\b/.test(t)) {
    const q = Math.floor(m / 3) * 3 - (/\blast quarter\b/.test(t) ? 3 : 0);
    return make(Date.UTC(y, q, 1), /\blast quarter\b/.test(t) ? Date.UTC(y, q + 3, 1) : midnight + DAY, /\blast quarter\b/.test(t) ? 'last quarter' : 'this quarter');
  }
  if (/\b(financial year|fy|year)\b/.test(t)) {
    const start = m >= 3 ? y : y - 1; // Indian financial year starts in April
    return /\blast\b/.test(t) ? make(Date.UTC(start - 1, 3, 1), Date.UTC(start, 3, 1), `financial year ${start - 1}-${String(start).slice(2)}`) : make(Date.UTC(start, 3, 1), midnight + DAY, `financial year ${start}-${String(start + 1).slice(2)} so far`);
  }
  return make(Date.UTC(y, m, 1), midnight + DAY, 'this month');
}
