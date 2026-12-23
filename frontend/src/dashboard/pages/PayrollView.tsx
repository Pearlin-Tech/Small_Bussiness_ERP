import React, { useEffect, useState } from 'react';
import { DashIcon } from '../components/IconsDash';
import { RiseHeading } from '../components/MotionPrimitives';
import { workspaceApi } from '../../lib/workspaceApi';
import { formatINR } from '../utils/format';
import { printPayslipPdf } from '../utils/payslipPdf';
import type { Business } from '../types';

interface EmployeeRow {
  id: string;
  userId?: string | null;
  name: string;
  email: string;
  phone: string;
  roleTitle: string;
  department: string;
  baseSalary: number;
  allowance: number;
  deduction: number;
  active: boolean;
  joinedAt: string;
}

interface AttendanceRow {
  id: string;
  employeeId: string;
  date: string;
  status: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE';
  note?: string;
}

interface PayrollSlipRow {
  id: string;
  employeeId: string;
  employeeName: string;
  roleTitle: string;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  leaveDays: number;
  gross: number;
  deduction: number;
  net: number;
}

interface PayrollRunRow {
  id: string;
  month: string;
  totalGross: number;
  totalDeduct: number;
  totalNet: number;
  status: 'DRAFT' | 'POSTED';
  slips: PayrollSlipRow[];
}

interface Props {
  business: Business;
  isLive: boolean;
  onExpensePosted?: () => void;
}

export function PayrollView({ business, isLive, onExpensePosted }: Props) {
  const [tab, setTab] = useState<'employees' | 'attendance' | 'runs'>('employees');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [runs, setRuns] = useState<PayrollRunRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [form, setForm] = useState({ name: '', roleTitle: '', department: 'Operations', email: '', phone: '', baseSalary: '25000', allowance: '2000', deduction: '0', active: true });
  const [attNotes, setAttNotes] = useState<Record<string, string>>({});

  const load = React.useCallback(async () => {
    if (!isLive) return;
    setLoading(true);
    try {
      const data = await workspaceApi.payrollOverview(month);
      setEmployees(data.employees || []);
      setAttendance(data.attendance || []);
      setRuns(data.runs || []);
      setErr('');
    } catch {
      setErr('Could not load HR & Payroll data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [isLive, month]);

  useEffect(() => {
    load();
  }, [load]);

  const showOk = (msg: string) => {
    setNotice(msg);
    setErr('');
    window.setTimeout(() => setNotice(''), 2800);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', roleTitle: '', department: 'Operations', email: '', phone: '', baseSalary: '25000', allowance: '2000', deduction: '0', active: true });
    setModalOpen(true);
  };

  const openEdit = (emp: EmployeeRow) => {
    setEditing(emp);
    setForm({
      name: emp.name,
      roleTitle: emp.roleTitle,
      department: emp.department,
      email: emp.email,
      phone: emp.phone,
      baseSalary: String(emp.baseSalary),
      allowance: String(emp.allowance),
      deduction: String(emp.deduction),
      active: emp.active,
    });
    setModalOpen(true);
  };

  const saveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2 || !form.roleTitle.trim()) {
      setErr('Employee name and role title are required.');
      return;
    }
    const payload = {
      name: form.name.trim(),
      roleTitle: form.roleTitle.trim(),
      department: form.department.trim() || 'Operations',
      email: form.email.trim(),
      phone: form.phone.trim(),
      baseSalary: Math.max(0, Number(form.baseSalary) || 0),
      allowance: Math.max(0, Number(form.allowance) || 0),
      deduction: Math.max(0, Number(form.deduction) || 0),
      active: form.active,
    };
    try {
      if (isLive) {
        if (editing) await workspaceApi.updateEmployee(editing.id, payload);
        else await workspaceApi.addEmployee(payload);
        await load();
      } else {
        setEmployees((prev) => editing ? prev.map((x) => (x.id === editing.id ? { ...x, ...payload } : x)) : [{ id: `emp-${Date.now()}`, joinedAt: attDate, ...payload }, ...prev]);
      }
      setModalOpen(false);
      showOk(editing ? 'Employee updated.' : 'Employee added.');
    } catch (ex: any) {
      setErr(ex?.message || 'Could not save employee.');
    }
  };

  const markAtt = async (employeeId: string, status: AttendanceRow['status'], noteOverride?: string) => {
    const note = (noteOverride ?? attNotes[employeeId] ?? '').trim();
    try {
      if (isLive) {
        await workspaceApi.markAttendance({ employeeId, date: attDate, status, ...(note ? { note } : {}) });
        await load();
      } else {
        setAttendance((prev) => [...prev.filter((a) => !(a.employeeId === employeeId && a.date === attDate)), { id: `att-${Date.now()}`, employeeId, date: attDate, status, note }]);
      }
      showOk('Attendance saved.');
    } catch {
      setErr('Could not save attendance.');
    }
  };

  const handleRunPayroll = async () => {
    try {
      if (!isLive) {
        setErr('Payroll auto-run saves directly when signed in.');
        return;
      }
      await workspaceApi.runPayroll(month);
      await load();
      setTab('runs');
      showOk(`Draft payroll calculated for ${month}.`);
    } catch (ex: any) {
      setErr(ex?.message || 'Could not run payroll.');
    }
  };

  const handlePostPayroll = async (runId: string) => {
    try {
      await workspaceApi.postPayroll(runId);
      await load();
      onExpensePosted?.();
      showOk('Payroll posted and recorded in Expenses.');
    } catch (ex: any) {
      setErr(ex?.message || 'Could not post payroll.');
    }
  };

  const handleSyncTeam = async () => {
    try {
      const res = await workspaceApi.syncPayrollFromTeam();
      await load();
      showOk(res.added > 0 ? `Synced ${res.added} team member(s) into HR & Payroll.` : 'All team members are already synced.');
    } catch {
      setErr('Could not sync team members.');
    }
  };

  const activeEmployees = employees.filter((e) => e.active);
  const monthlyCommitment = activeEmployees.reduce((s, e) => s + Math.max(0, e.baseSalary + e.allowance - e.deduction), 0);
  const currentRun = runs.find((r) => r.month === month) || null;

  return (
    <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
      <div className="erp-page-head">
        <div>
          <RiseHeading text="HR & Payroll" />
          <p>Owner &amp; Manager only · Employee salaries, daily attendance, monthly payroll runs, and PDF payslips.</p>
        </div>
        <div className="erp-actions-row">
          <input type="month" className="erp-input" style={{ height: 36, width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Payroll month" />
          {isLive && <button type="button" className="erp-btn" onClick={handleSyncTeam}>{DashIcon.refresh(14)} Sync from Team</button>}
          <button type="button" className="erp-btn" onClick={handleRunPayroll}>Run {month} payroll</button>
          <button type="button" className="erp-btn erp-btn--primary" onClick={openCreate}>{DashIcon.plus(15)} Add employee</button>
        </div>
      </div>

      {notice && <div className="erp-card" role="status" style={{ background: '#f0fdfa', borderColor: '#99f6e4', fontSize: 13, color: '#0f766e', padding: '10px 14px' }}>{notice}</div>}
      {err && <div className="erp-card" role="alert" style={{ background: '#fef2f2', borderColor: '#fecaca', fontSize: 13, color: '#b91c1c', padding: '10px 14px' }}>{err}</div>}

      <section className="erp-summary-strip">
        <div className="erp-mini-stat"><span>Active staff</span><strong className="erp-tabular">{activeEmployees.length}</strong><small>{employees.length} total records</small></div>
        <div className="erp-mini-stat"><span>Monthly net est.</span><strong className="erp-tabular">{formatINR(monthlyCommitment)}</strong><small>Base + allowance − ded.</small></div>
        <div className="erp-mini-stat"><span>{month} run</span><strong className="erp-tabular">{currentRun ? currentRun.status : 'Pending'}</strong><small>{currentRun ? formatINR(currentRun.totalNet) : 'Click Run payroll'}</small></div>
        <div className="erp-mini-stat"><span>Completed runs</span><strong className="erp-tabular">{runs.filter((r) => r.status === 'POSTED').length}</strong><small>Auto-posted to Expenses</small></div>
      </section>

      <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content' }}>
        {[{ id: 'employees', label: `Employees (${employees.length})` }, { id: 'attendance', label: 'Attendance' }, { id: 'runs', label: `Payroll runs (${runs.length})` }].map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`erp-seg-btn ${tab === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setTab(t.id as typeof tab)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'employees' && (
        <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Employee</th><th>Role / Dept</th><th className="erp-num">Base</th><th className="erp-num">Allowance</th><th className="erp-num">Deduction</th><th className="erp-num">Est. Net</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {employees.map((emp) => (
                  <tr key={emp.id} className="erp-hover-row">
                    <td>
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {emp.name}
                        {emp.userId && <span className="erp-badge erp-badge--info" style={{ fontSize: 10 }}>Team linked</span>}
                      </strong>
                      <br />
                      <span style={{ fontSize: 11.5, color: '#64748b' }}>{emp.email || emp.phone || '—'}</span>
                    </td>
                    <td>{emp.roleTitle}<br /><span style={{ fontSize: 11.5, color: '#64748b' }}>{emp.department}</span></td>
                    <td className="erp-num">{formatINR(emp.baseSalary)}</td>
                    <td className="erp-num">{formatINR(emp.allowance)}</td>
                    <td className="erp-num">{formatINR(emp.deduction)}</td>
                    <td className="erp-num"><strong>{formatINR(Math.max(0, emp.baseSalary + emp.allowance - emp.deduction))}</strong></td>
                    <td><span className={`erp-badge ${emp.active ? 'erp-badge--ok' : 'erp-badge--muted'}`}>{emp.active ? 'Active' : 'Inactive'}</span></td>
                    <td className="erp-num">
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => openEdit(emp)}>{DashIcon.edit(13)} Edit</button>
                    </td>
                  </tr>
                ))}
                {!loading && !employees.length && <tr><td colSpan={8}><div className="erp-empty-box"><span>No employees yet. Click Add employee to start payroll tracking.</span></div></td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'attendance' && (
        <section className="erp-card erp-row-enter" style={{ padding: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
            <strong>Daily Attendance</strong>
            <input type="date" className="erp-input" style={{ height: 34, width: 'auto' }} value={attDate} onChange={(e) => setAttDate(e.target.value)} aria-label="Attendance date" />
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Employee</th><th>Role</th><th>Status on {attDate}</th><th>Note</th></tr></thead>
              <tbody>
                {activeEmployees.map((emp) => {
                  const rec = attendance.find((a) => a.employeeId === emp.id && a.date === attDate);
                  const cur = rec?.status || 'PRESENT';
                  const noteVal = attNotes[emp.id] !== undefined ? attNotes[emp.id] : (rec?.note || '');
                  return (
                    <tr key={emp.id} className="erp-hover-row">
                      <td><strong>{emp.name}</strong></td>
                      <td>{emp.roleTitle}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {([
                            { id: 'PRESENT', label: 'Present' },
                            { id: 'HALF_DAY', label: 'Half day' },
                            { id: 'ABSENT', label: 'Absent' },
                            { id: 'LEAVE', label: 'Leave' },
                          ] as const).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              className={`erp-btn erp-btn--sm ${cur === opt.id ? 'erp-btn--primary' : ''}`}
                              onClick={() => markAtt(emp.id, opt.id, noteVal)}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td style={{ minWidth: 180 }}>
                        <input
                          className="erp-input"
                          style={{ height: 32, fontSize: 12 }}
                          placeholder="Optional note..."
                          value={noteVal}
                          onChange={(e) => setAttNotes((prev) => ({ ...prev, [emp.id]: e.target.value }))}
                          onBlur={() => {
                            if (noteVal.trim() !== (rec?.note || '')) markAtt(emp.id, cur, noteVal);
                          }}
                          aria-label={`Attendance note for ${emp.name}`}
                        />
                      </td>
                    </tr>
                  );
                })}
                {!activeEmployees.length && <tr><td colSpan={4}><div className="erp-empty-box"><span>Add active employees first to mark attendance.</span></div></td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'runs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {runs.map((run) => (
            <section key={run.id} className="erp-card erp-row-enter" style={{ padding: 14 }}>
              <div className="erp-card__head">
                <div>
                  <h2>Payroll · {run.month}</h2>
                  <p>Gross {formatINR(run.totalGross)} · Deductions {formatINR(run.totalDeduct)} · Net <strong>{formatINR(run.totalNet)}</strong></p>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className={`erp-badge ${run.status === 'POSTED' ? 'erp-badge--ok' : 'erp-badge--warn'}`}>{run.status}</span>
                  {run.status === 'DRAFT' && (
                    <button type="button" className="erp-btn erp-btn--primary erp-btn--sm" onClick={() => handlePostPayroll(run.id)}>
                      Post to Expenses
                    </button>
                  )}
                </div>
              </div>
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead><tr><th>Employee</th><th>Attendance</th><th className="erp-num">Gross</th><th className="erp-num">Deduction</th><th className="erp-num">Net Pay</th><th></th></tr></thead>
                  <tbody>
                    {run.slips.map((sl) => (
                      <tr key={sl.id}>
                        <td><strong>{sl.employeeName}</strong><br /><span style={{ fontSize: 11.5, color: '#64748b' }}>{sl.roleTitle}</span></td>
                        <td style={{ fontSize: 12 }}>P:{sl.presentDays} · H:{sl.halfDays} · A:{sl.absentDays} · L:{sl.leaveDays}</td>
                        <td className="erp-num">{formatINR(sl.gross)}</td>
                        <td className="erp-num">{formatINR(sl.deduction)}</td>
                        <td className="erp-num"><strong>{formatINR(sl.net)}</strong></td>
                        <td className="erp-num">
                          <button type="button" className="erp-btn erp-btn--sm" onClick={() => printPayslipPdf({ business, month: run.month, slip: sl })}>
                            {DashIcon.printer(13)} Payslip PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
          {!runs.length && <section className="erp-card"><div className="erp-empty-box"><span>No payroll runs yet. Click <strong>Run {month} payroll</strong> above to auto-calculate salaries.</span></div></section>}
        </div>
      )}

      {modalOpen && (
        <div className="erp-backdrop" role="dialog" aria-modal="true" onClick={() => setModalOpen(false)}>
          <form className="erp-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveEmployee}>
            <div className="erp-modal__head">
              <h2>{editing ? 'Edit employee' : 'Add employee'}</h2>
              <button type="button" className="erp-icon-btn" onClick={() => setModalOpen(false)} aria-label="Close">{DashIcon.x(18)}</button>
            </div>
            <div className="erp-form-grid">
              <div className="erp-field erp-field--full"><label htmlFor="em-name">Full name *</label><input id="em-name" className="erp-input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="em-role">Role / title *</label><input id="em-role" className="erp-input" placeholder="Sales Executive" value={form.roleTitle} onChange={(e) => setForm((f) => ({ ...f, roleTitle: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="em-dept">Department</label><input id="em-dept" className="erp-input" value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="em-email">Email</label><input id="em-email" type="email" className="erp-input" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="em-phone">Phone</label><input id="em-phone" className="erp-input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="em-base">Base salary (₹/mo)</label><input id="em-base" type="number" min="0" className="erp-input" value={form.baseSalary} onChange={(e) => setForm((f) => ({ ...f, baseSalary: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="em-allow">Allowance (₹/mo)</label><input id="em-allow" type="number" min="0" className="erp-input" value={form.allowance} onChange={(e) => setForm((f) => ({ ...f, allowance: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="em-ded">Fixed deduction (₹/mo)</label><input id="em-ded" type="number" min="0" className="erp-input" value={form.deduction} onChange={(e) => setForm((f) => ({ ...f, deduction: e.target.value }))} /></div>
              <div className="erp-field erp-field--full">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}>
                  <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
                  <span>Active employee (included in attendance &amp; monthly payroll runs)</span>
                </label>
              </div>
            </div>
            <div className="erp-modal__foot">
              <button type="button" className="erp-btn" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="erp-btn erp-btn--primary">{editing ? 'Save changes' : 'Add employee'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
