// Templates Bizora can submit to Meta. Each {{n}} is filled from `vars` in order.
// Meta rejects templates that start or end with a variable, so every body opens and closes with fixed words.
export const WA_TEMPLATES = {
  OVERDUE_REMINDER: {
    name: 'bizora_overdue_reminder', category: 'UTILITY', vars: ['name', 'invoice', 'amount', 'dueDate', 'business'],
    body: 'Hello {{1}}, this is a reminder that invoice {{2}} for {{3}} was due on {{4}}. Please arrange the payment, or reply here if you have already paid. Regards, {{5}}. Thank you.',
    example: ['Asha', 'INV-26-0012', '₹4,500', '2026-12-01', 'Example Traders'],
  },
  PAYMENT_CONFIRMATION: {
    name: 'bizora_payment_received', category: 'UTILITY', vars: ['name', 'amount', 'date', 'ref', 'business'],
    body: 'Hello {{1}}, we received your payment of {{2}} on {{3}}. Your receipt number is {{4}}. Regards, {{5}}. Thank you.',
    example: ['Asha', '₹4,500', '2026-12-05', 'RCPT-0042', 'Example Traders'],
  },
  LOW_STOCK_DIGEST: {
    name: 'bizora_low_stock', category: 'UTILITY', vars: ['name', 'count', 'items', 'business'],
    body: 'Hello {{1}}, {{2}} products are at or below their reorder level: {{3}}. This is the stock summary for {{4}} from Bizora.',
    example: ['Asha', '2', 'Copper Wire: 3 left, Switch Board: 0 left', 'Example Traders'],
  },
  CAMPAIGN: {
    name: 'bizora_announcement', category: 'MARKETING', vars: ['name', 'business', 'message'],
    body: 'Hello {{1}}, here is a message from {{2}}: {{3}} Reply STOP if you do not want these messages.',
    example: ['Asha', 'Example Traders', 'Our new range of switches is now in the shop.'],
  },
};
export const templateByName = (name) => Object.values(WA_TEMPLATES).find((t) => t.name === name) || null;
