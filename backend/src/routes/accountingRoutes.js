import express from 'express';
import { nextDocumentNumber } from '../lib/sequence.js';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';

export const accountingRouter = express.Router();

// Strictly OWNER / MANAGER only
accountingRouter.use(requireFirebaseAuth, requireActiveMembership, requireRole('OWNER', 'MANAGER'));

const toPaise = (r) => Math.round(Number(r || 0) * 100);
const toRupees = (p) => Math.round(Number(p || 0)) / 100;

const DEFAULT_ACCOUNTS = [
  { code: '1000', name: 'Cash & Bank', type: 'ASSET' },
  { code: '1100', name: 'Accounts Receivable', type: 'ASSET' },
  { code: '1200', name: 'Inventory Asset', type: 'ASSET' },
  { code: '2000', name: 'Accounts Payable', type: 'LIABILITY' },
  { code: '2100', name: 'Tax Payable (GST)', type: 'LIABILITY' },
  { code: '3000', name: 'Owner Equity', type: 'EQUITY' },
  { code: '4000', name: 'Sales Revenue', type: 'INCOME' },
  { code: '5000', name: 'Purchases / COGS', type: 'EXPENSE' },
  { code: '5100', name: 'Operating Expenses', type: 'EXPENSE' },
  { code: '5200', name: 'Payroll Expense', type: 'EXPENSE' },
];

async function ensureDefaultAccounts(businessId) {
  const existing = await prisma.account.findMany({ where: { businessId } });
  const codes = new Set(existing.map((a) => a.code));
  for (const acc of DEFAULT_ACCOUNTS) {
    if (!codes.has(acc.code)) {
      await prisma.account.create({
        data: { businessId, code: acc.code, name: acc.name, type: acc.type, isSystem: true },
      }).catch(() => {});
    }
  }
  return prisma.account.findMany({ where: { businessId }, orderBy: { code: 'asc' } });
}

// GET /api/accounting/overview — live Chart of Accounts, Journals, Trial Balance, P&L & Balance Sheet
accountingRouter.get('/overview', async (req, res) => {
  const businessId = req.auth.businessId;
  try {
    const accounts = await ensureDefaultAccounts(businessId);
    const [journals, invoices, purchases, payments, expenses, products, customers, suppliers] = await Promise.all([
      prisma.journalEntry.findMany({ where: { businessId }, include: { lines: true }, orderBy: { date: 'desc' }, take: 100 }),
      prisma.invoice.findMany({ where: { businessId, status: { notIn: ['DRAFT', 'CANCELLED'] } } }),
      prisma.purchaseOrder.findMany({ where: { businessId, status: { notIn: ['DRAFT', 'CANCELLED'] } } }),
      prisma.payment.findMany({ where: { businessId, status: 'COMPLETED' } }),
      prisma.expense.findMany({ where: { businessId, status: 'POSTED' } }),
      prisma.product.findMany({ where: { businessId, active: true } }),
      prisma.customer.findMany({ where: { businessId, archived: false } }),
      prisma.supplier.findMany({ where: { businessId, archived: false } }),
    ]);

    // Roll up manual journal lines per account
    const manualDebit = new Map();
    const manualCredit = new Map();
    for (const j of journals) {
      for (const l of j.lines) {
        manualDebit.set(l.accountId, (manualDebit.get(l.accountId) || 0) + l.debitP);
        manualCredit.set(l.accountId, (manualCredit.get(l.accountId) || 0) + l.creditP);
      }
    }

    // Derive operational balances cleanly from live ERP records (integer paise)
    const salesNetP = invoices.reduce((s, i) => s + Math.max(0, i.subtotalP - (i.discountP || 0)), 0);
    const taxOutP = invoices.reduce((s, i) => s + i.taxP, 0);
    const receivablesP =
      customers.reduce((s, c) => s + (c.openingBalP || 0), 0) +
      invoices.reduce((s, i) => s + Math.max(0, i.totalP - i.paidAmountP), 0);
    const inventoryP = products.reduce((s, p) => s + Math.max(0, p.stock) * p.costPriceP, 0);
    const purchasesP = purchases.reduce((s, p) => s + p.totalP, 0);
    const payablesP =
      suppliers.reduce((s, x) => s + (x.openingBalP || 0), 0) +
      purchases.reduce((s, p) => s + Math.max(0, p.totalP - p.paidAmountP), 0);
    const cashInP = payments.filter((p) => p.type === 'INCOMING').reduce((s, p) => s + p.amountP, 0);
    const cashOutP = payments.filter((p) => p.type === 'OUTGOING').reduce((s, p) => s + p.amountP, 0);
    const payrollExpP = expenses.filter((e) => e.category === 'Payroll').reduce((s, e) => s + e.amountP, 0);
    const otherExpP = expenses.filter((e) => e.category !== 'Payroll').reduce((s, e) => s + e.amountP, 0);
    const cashBankP = cashInP - cashOutP - payrollExpP - otherExpP;

    const systemBalances = {
      '1000': { d: Math.max(0, cashBankP), c: Math.max(0, -cashBankP) },
      '1100': { d: receivablesP, c: 0 },
      '1200': { d: inventoryP, c: 0 },
      '2000': { d: 0, c: payablesP },
      '2100': { d: 0, c: taxOutP },
      '3000': { d: 0, c: 0 },
      '4000': { d: 0, c: salesNetP },
      '5000': { d: purchasesP, c: 0 },
      '5100': { d: otherExpP, c: 0 },
      '5200': { d: payrollExpP, c: 0 },
    };

    const trialBalance = accounts.map((acc) => {
      const sys = systemBalances[acc.code] || { d: 0, c: 0 };
      const debitP = sys.d + (manualDebit.get(acc.id) || 0);
      const creditP = sys.c + (manualCredit.get(acc.id) || 0);
      return {
        id: acc.id,
        code: acc.code,
        name: acc.name,
        type: acc.type,
        isSystem: acc.isSystem,
        debit: toRupees(debitP),
        credit: toRupees(creditP),
        balance: toRupees(acc.type === 'ASSET' || acc.type === 'EXPENSE' ? debitP - creditP : creditP - debitP),
      };
    });

    const totalDebit = trialBalance.reduce((s, a) => s + a.debit, 0);
    const totalCredit = trialBalance.reduce((s, a) => s + a.credit, 0);

    const totalIncome = trialBalance.filter((a) => a.type === 'INCOME').reduce((s, a) => s + a.balance, 0);
    const totalExpenses = trialBalance.filter((a) => a.type === 'EXPENSE').reduce((s, a) => s + a.balance, 0);
    const netProfit = totalIncome - totalExpenses;

    const totalAssets = trialBalance.filter((a) => a.type === 'ASSET').reduce((s, a) => s + a.balance, 0);
    const totalLiabilities = trialBalance.filter((a) => a.type === 'LIABILITY').reduce((s, a) => s + a.balance, 0);
    const totalEquity = trialBalance.filter((a) => a.type === 'EQUITY').reduce((s, a) => s + a.balance, 0) + netProfit;

    const accMap = new Map(accounts.map((a) => [a.id, a]));
    return res.json({
      accounts: accounts.map((a) => ({ id: a.id, code: a.code, name: a.name, type: a.type, isSystem: a.isSystem })),
      trialBalance,
      totals: { totalDebit, totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.01 },
      pnl: { totalIncome, totalExpenses, netProfit, incomeRows: trialBalance.filter((a) => a.type === 'INCOME'), expenseRows: trialBalance.filter((a) => a.type === 'EXPENSE') },
      balanceSheet: {
        totalAssets,
        totalLiabilities,
        totalEquity,
        assets: trialBalance.filter((a) => a.type === 'ASSET'),
        liabilities: trialBalance.filter((a) => a.type === 'LIABILITY'),
        equity: trialBalance.filter((a) => a.type === 'EQUITY'),
      },
      journals: journals.map((j) => ({
        id: j.id,
        number: j.number,
        date: j.date.toISOString().slice(0, 10),
        memo: j.memo,
        refType: j.refType,
        createdByName: j.createdByName || 'System',
        total: toRupees(j.lines.reduce((s, l) => s + l.debitP, 0)),
        lines: j.lines.map((l) => ({
          accountCode: accMap.get(l.accountId)?.code || '',
          accountName: accMap.get(l.accountId)?.name || 'Account',
          debit: toRupees(l.debitP),
          credit: toRupees(l.creditP),
        })),
      })),
    });
  } catch (err) {
    console.error('Accounting overview error:', err?.message);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load accounting ledger.' });
  }
});

// POST /api/accounting/accounts — add custom account
const accountSchema = z.object({
  code: z.string().trim().min(2).max(16),
  name: z.string().trim().min(2).max(100),
  type: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE']),
});

accountingRouter.post('/accounts', async (req, res) => {
  const parsed = accountSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid account.' });
  try {
    const acc = await prisma.account.create({
      data: { businessId: req.auth.businessId, code: parsed.data.code, name: parsed.data.name, type: parsed.data.type, isSystem: false },
    });
    return res.status(201).json({ id: acc.id });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'DUPLICATE_CODE', message: 'Account code already exists.' });
    console.error(err?.message);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create account.' });
  }
});

// POST /api/accounting/journals — balanced double-entry manual journal entry
const journalSchema = z.object({
  date: z.string().optional(),
  memo: z.string().trim().min(2, 'Enter a memo / description.').max(200),
  lines: z
    .array(
      z.object({
        accountId: z.string().min(1),
        debit: z.number().finite().min(0),
        credit: z.number().finite().min(0),
      })
    )
    .min(2, 'A journal entry needs at least 2 lines.'),
});

accountingRouter.post('/journals', async (req, res) => {
  const parsed = journalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid journal entry.' });
  const linesP = parsed.data.lines.map((l) => ({ accountId: l.accountId, debitP: toPaise(l.debit), creditP: toPaise(l.credit) }));
  const sumD = linesP.reduce((s, l) => s + l.debitP, 0);
  const sumC = linesP.reduce((s, l) => s + l.creditP, 0);
  if (sumD <= 0 || sumD !== sumC) {
    return res.status(400).json({ error: 'UNBALANCED', message: 'Total debits must equal total credits and be greater than zero.' });
  }

  try {
    const accountIds = [...new Set(linesP.map((l) => l.accountId))];
    const ownedAccounts = await prisma.account.findMany({
      where: { id: { in: accountIds }, businessId: req.auth.businessId },
      select: { id: true },
    });
    if (ownedAccounts.length !== accountIds.length) {
      return res.status(400).json({ error: 'INVALID_ACCOUNT', message: 'One or more selected accounts were not found in this business.' });
    }

    const entry = await prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id: req.auth.businessId }, data: { updatedAt: new Date() }, select: { id: true } });
      const { number } = await nextDocumentNumber(tx, { businessId: req.auth.businessId, model: 'journalEntry', field: 'number', prefix: 'JE-' });
      return tx.journalEntry.create({
        data: {
          businessId: req.auth.businessId,
          number,
          date: parsed.data.date && !Number.isNaN(Date.parse(parsed.data.date)) ? new Date(parsed.data.date) : new Date(),
          memo: parsed.data.memo,
          refType: 'MANUAL',
          createdById: req.auth.user.id,
          createdByName: req.auth.user.name,
          lines: { create: linesP },
        },
      });
    });
    return res.status(201).json({ id: entry.id, number: entry.number });
  } catch (err) {
    console.error('Journal entry error:', err?.message);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not post journal entry.' });
  }
});
