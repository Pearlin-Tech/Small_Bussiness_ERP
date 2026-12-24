// Friendly replies for greetings and small talk. These are answered directly, with no model call and no records read.
const PATTERNS = [
  ['thanks', /^(thanks?|thank you|thx|ty|dhanyavaad|shukriya)( so much| very much| a lot)?[\s!.?]*$/i],
  ['bye', /^(bye|goodbye|see you|see ya|good night|tata|alvida)[\s!.?]*$/i],
  ['wellbeing', /^(how are you|how r u|how're you|how are u|kaise ho|kem cho)[\s!.?]*$/i],
  ['identity', /^(who are you|what are you|are you a bot|are you ai|what is your name|your name)[\s!.?]*$/i],
  ['capabilities', /^(what can you do|what do you do|help|help me|how can you help|what can i ask( you)?|commands?|options?)[\s!.?]*$/i],
  ['greeting', /^(hi+|hey+|hello+|hii+|hola|namaste|namaskar|good (morning|afternoon|evening)|yo|sup|ok(ay)?|cool|great|nice|sure|alright)[\s!.?]*$/i],
];

/** Returns the kind of small talk, or null when the message is a real question. */
export function smallTalkKind(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 40) return null;
  for (const [kind, re] of PATTERNS) if (re.test(t)) return kind;
  return null;
}

const CAPABILITIES = {
  OWNER: 'your sales, customer dues, supplier dues, stock, expenses, profit and team, and how to set things up',
  MANAGER: 'your sales, customer dues, supplier dues, stock, purchases and expenses, and how to do things in Bizora',
  SALES: 'your invoices, customers, products and payments, and how to create or record them',
  PURCHASING: 'your purchases, suppliers, stock and expenses, and how to receive goods',
};

/** A short, warm reply in the same language as the greeting. Kept short so it reads like a conversation. */
export function smallTalkReply(kind, { name, role }) {
  const first = String(name || '').split(' ')[0];
  const hi = first ? `Hi ${first}!` : 'Hi!';
  const scope = CAPABILITIES[role] || CAPABILITIES.SALES;
  switch (kind) {
    case 'thanks': return 'You are welcome! Ask me anything else about the business whenever you like.';
    case 'bye': return `Bye${first ? `, ${first}` : ''}! I will be here whenever you need a figure or a quick how-to.`;
    case 'wellbeing': return `I am doing well, thank you for asking. ${hi} What would you like to check in the business today?`;
    case 'identity': return "I am Bizora's assistant. I answer questions about this business and show you how to do things in the app. I only read records; I do not change them.";
    case 'capabilities': return `${hi} I can answer questions about ${scope}. Try asking in plain words, like “overdue invoices” or “how do I record a payment”.`;
    default: return `${hi} What would you like to know? I can help with ${scope}.`;
  }
}
