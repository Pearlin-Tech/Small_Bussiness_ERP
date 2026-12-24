import express from 'express';
import { nextDocumentNumber } from '../lib/sequence.js';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';

export const payrollRouter = express.Router();

// Strictly OWNER / MANAGER only — Sales & Purchasing staff receive 403.
payrollRouter.use(requireFirebaseAuth, requireActiveMembership, requireRole('OWNER', 'MANAGER'));

const toPaise = (r) => Math.round(Number(r || 0) * 100);
const toRupees = (p) => Math.round(Number(p || 0)) / 100;
const STANDARD_DAYS = 26;

const employeeSchema = z.object({
  name: z.string().trim().min(2, 'Employee name is required.').max(120),
  email: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  roleTitle: z.string().trim().min(1, 'Role / designation is required.').max(80),
  department: z.string().trim().max(60).default('Operations'),
  baseSalary: z.number().finite().min(0, 'Base salary cannot be negative.'),
  allowance: z.number().finite().min(0).default(0),
  deduction: z.number().finite().min(0).default(0),
  active: z.boolean().default(true),
});

payrollRouter.get('/overview', async (req, res) => {
  const businessId = req.auth.businessId;
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
    ? req.query.month
    : new Date().toISOString().slice(0, 7);

  try {
    const [employees, attendance, runs] = await Promise.all([
      prisma.employee.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' } }),
      prisma.attendance.findMany({ where: { businessId, date: { startsWith: month } }, orderBy: { date: 'desc' } }),
      prisma.payrollRun.findMany({ where: { businessId }, include: { slips: true }, orderBy: { month: 'desc' } }),
    ]);

    return res.json({
      month,
      employees: employees.map((e) => ({
        id: e.id,
        userId: e.userId || null,
        name: e.name,
        email: e.email || '',
        phone: e.phone || '',
        roleTitle: e.roleTitle,
        department: e.department,
        baseSalary: toRupees(e.baseSalaryP),
        allowance: toRupees(e.allowanceP),
        deduction: toRupees(e.deductionP),
        active: e.active,
        joinedAt: e.joinedAt.toISOString().slice(0, 10),
      })),
      attendance: attendance.map((a) => ({
        id: a.id,
        employeeId: a.employeeId,
        date: a.date,
        status: a.status,
        note: a.note || '',
      })),
      runs: runs.map((r) => ({
        id: r.id,
        month: r.month,
        totalGross: toRupees(r.totalGrossP),
        totalDeduct: toRupees(r.totalDeductP),
        totalNet: toRupees(r.totalNetP),
        status: r.status,
        expenseId: r.expenseId || null,
        slips: r.slips.map((s) => ({
          id: s.id,
          employeeId: s.employeeId,
          employeeName: s.employeeName,
          roleTitle: s.roleTitle,
          presentDays: s.presentDays,
          halfDays: s.halfDays,
          absentDays: s.absentDays,
          leaveDays: s.leaveDays,
          gross: toRupees(s.grossP),
          deduction: toRupees(s.deductionP),
          net: toRupees(s.netP),
        })),
      })),
    });
  } catch (err) {
    console.error('Payroll overview error:', err?.message);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load payroll data.' });
  }
});

// Sync existing Team Members into HR & Payroll (creates missing linked Employee records)
payrollRouter.post('/sync-team', async (req, res) => {
  const businessId = req.auth.businessId;
  const roleLabels = { OWNER: 'Business Owner', MANAGER: 'Manager', SALES: 'Sales Staff', PURCHASING: 'Purchasing Staff' };
  try {
    const members = await prisma.businessMembership.findMany({
      where: { businessId },
      include: { user: true },
    });
    let added = 0;
    for (const m of members) {
      const existing = await prisma.employee.findFirst({
        where: { businessId, OR: [{ userId: m.userId }, { email: m.user.email }] },
      });
      if (!existing) {
        await prisma.employee.create({
          data: {
            businessId,
            userId: m.userId,
            name: m.user.name,
            email: m.user.email,
            roleTitle: roleLabels[m.role] || m.role,
            department: m.role === 'SALES' ? 'Sales' : m.role === 'PURCHASING' ? 'Operations' : 'Management',
            active: m.status !== 'SUSPENDED',
          },
        });
        added += 1;
      } else if (!existing.userId) {
        await prisma.employee.update({ where: { id: existing.id }, data: { userId: m.userId } });
      }
    }
    return res.json({ ok: true, added });
  } catch (err) {
    console.error('Sync team error:', err?.message);
    return res.status(500).json({ error: 'SYNC_FAILED', message: 'Could not sync team members.' });
  }
});

payrollRouter.post('/employees', async (req, res) => {
  const parsed = employeeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid employee details.' });
  const d = parsed.data;
  try {
    const emp = await prisma.employee.create({
      data: {
        businessId: req.auth.businessId,
        name: d.name,
        email: d.email || null,
        phone: d.phone || null,
        roleTitle: d.roleTitle,
        department: d.department || 'Operations',
        baseSalaryP: toPaise(d.baseSalary),
        allowanceP: toPaise(d.allowance),
        deductionP: toPaise(d.deduction),
        active: d.active,
      },
    });
    return res.status(201).json({ id: emp.id });
  } catch (err) {
    console.error('Create employee error:', err?.message);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not add employee.' });
  }
});

payrollRouter.patch('/employees/:id', async (req, res) => {
  const parsed = employeeSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid update.' });
  const d = parsed.data;
  try {
    const updated = await prisma.employee.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.email !== undefined ? { email: d.email || null } : {}),
        ...(d.phone !== undefined ? { phone: d.phone || null } : {}),
        ...(d.roleTitle !== undefined ? { roleTitle: d.roleTitle } : {}),
        ...(d.department !== undefined ? { department: d.department } : {}),
        ...(d.baseSalary !== undefined ? { baseSalaryP: toPaise(d.baseSalary) } : {}),
        ...(d.allowance !== undefined ? { allowanceP: toPaise(d.allowance) } : {}),
        ...(d.deduction !== undefined ? { deductionP: toPaise(d.deduction) } : {}),
        ...(d.active !== undefined ? { active: d.active } : {}),
      },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Employee not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Update employee error:', err?.message);
    return res.status(500).json({ error: 'UPDATE_FAILED', message: 'Could not update employee.' });
  }
});

const attendanceSchema = z.object({
  employeeId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE']),
  note: z.string().trim().max(160).optional(),
});

payrollRouter.post('/attendance', async (req, res) => {
  const parsed = attendanceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid attendance.' });
  try {
    const emp = await prisma.employee.findFirst({ where: { id: parsed.data.employeeId, businessId: req.auth.businessId } });
    if (!emp) return res.status(404).json({ error: 'NOT_FOUND', message: 'Employee not found.' });
    await prisma.attendance.upsert({
      where: { employeeId_date: { employeeId: emp.id, date: parsed.data.date } },
      update: { status: parsed.data.status, note: parsed.data.note || null },
      create: {
        businessId: req.auth.businessId,
        employeeId: emp.id,
        date: parsed.data.date,
        status: parsed.data.status,
        note: parsed.data.note || null,
      },
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Attendance error:', err?.message);
    return res.status(500).json({ error: 'SAVE_FAILED', message: 'Could not save attendance.' });
  }
});

// Auto-generate monthly draft payroll run from active employees & attendance
payrollRouter.post('/runs', async (req, res) => {
  const month = typeof req.body?.month === 'string' && /^\d{4}-\d{2}$/.test(req.body.month)
    ? req.body.month
    : new Date().toISOString().slice(0, 7);

  try {
    const run = await prisma.$transaction(async (tx) => {
      const existing = await tx.payrollRun.findFirst({ where: { businessId: req.auth.businessId, month } });
      if (existing && existing.status === 'POSTED') {
        throw Object.assign(new Error(`Payroll for ${month} is already posted.`), { status: 409 });
      }
      const employees = await tx.employee.findMany({ where: { businessId: req.auth.businessId, active: true } });
      if (!employees.length) {
        throw Object.assign(new Error('Add at least one active employee before running payroll.'), { status: 400 });
      }
      const att = await tx.attendance.findMany({ where: { businessId: req.auth.businessId, date: { startsWith: month } } });

      let totalGrossP = 0;
      let totalDeductP = 0;
      let totalNetP = 0;
      const slipData = employees.map((e) => {
        const myAtt = att.filter((a) => a.employeeId === e.id);
        const absentDays = myAtt.filter((a) => a.status === 'ABSENT').length;
        const halfDays = myAtt.filter((a) => a.status === 'HALF_DAY').length;
        const leaveDays = myAtt.filter((a) => a.status === 'LEAVE').length;
        const payableDays = Math.max(0, STANDARD_DAYS - absentDays - halfDays * 0.5);
        const monthlyGrossP = e.baseSalaryP + e.allowanceP;
        const grossP = Math.round((monthlyGrossP * payableDays) / STANDARD_DAYS);
        const deductionP = Math.min(grossP, e.deductionP);
        const netP = Math.max(0, grossP - deductionP);
        totalGrossP += grossP;
        totalDeductP += deductionP;
        totalNetP += netP;
        return {
          employeeId: e.id,
          employeeName: e.name,
          roleTitle: e.roleTitle,
          presentDays: Math.max(0, STANDARD_DAYS - absentDays - halfDays - leaveDays),
          halfDays,
          absentDays,
          leaveDays,
          grossP,
          deductionP,
          netP,
        };
      });

      if (existing) {
        await tx.payrollSlip.deleteMany({ where: { payrollRunId: existing.id } });
        return tx.payrollRun.update({
          where: { id: existing.id },
          data: { totalGrossP, totalDeductP, totalNetP, slips: { create: slipData } },
          include: { slips: true },
        });
      }

      return tx.payrollRun.create({
        data: {
          businessId: req.auth.businessId,
          month,
          totalGrossP,
          totalDeductP,
          totalNetP,
          status: 'DRAFT',
          createdById: req.auth.user.id,
          createdByName: req.auth.user.name,
          slips: { create: slipData },
        },
        include: { slips: true },
      });
    });

    return res.status(201).json({ id: run.id, month: run.month });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'RUN_FAILED', message: err.message || 'Could not generate payroll run.' });
  }
});

// Post payroll run atomically & record corresponding Payroll Expense in Expenses table
payrollRouter.post('/runs/:id/post', async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id: req.auth.businessId }, data: { updatedAt: new Date() }, select: { id: true } });
      const run = await tx.payrollRun.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId } });
      if (!run) throw Object.assign(new Error('Payroll run not found.'), { status: 404 });
      if (run.status === 'POSTED') throw Object.assign(new Error('Payroll run is already posted.'), { status: 409 });

      const guard = await tx.payrollRun.updateMany({
        where: { id: run.id, businessId: req.auth.businessId, status: 'DRAFT' },
        data: { status: 'POSTED' },
      });
      if (guard.count === 0) throw Object.assign(new Error('Payroll run was already posted.'), { status: 409 });

      const { number: expNumber } = await nextDocumentNumber(tx, { businessId: req.auth.businessId, model: 'expense', field: 'number', prefix: 'EXP-' });
      const expense = await tx.expense.create({
        data: {
          businessId: req.auth.businessId,
          number: expNumber,
          category: 'Payroll',
          vendor: `Staff Payroll (${run.month})`,
          method: 'Bank Transfer',
          reference: `PAYROLL-${run.month}`,
          note: `Auto-posted from HR & Payroll run for ${run.month}`,
          amountP: run.totalNetP,
          status: 'POSTED',
          createdById: req.auth.user.id,
          createdByName: req.auth.user.name,
        },
      });
      await tx.payrollRun.update({ where: { id: run.id }, data: { expenseId: expense.id } });
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'POST_FAILED', message: err.message || 'Could not post payroll.' });
  }
});
