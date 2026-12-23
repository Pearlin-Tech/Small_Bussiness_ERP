import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DashIcon } from '../dashboard/components/IconsDash';

const ROLE_LABELS = {
  OWNER: 'Business Owner',
  MANAGER: 'Manager',
  SALES: 'Sales Staff',
  PURCHASING: 'Purchasing Staff',
};

const statusBadge = (s) => {
  if (s === 'ACTIVE') return 'erp-badge--ok';
  if (s === 'INVITED') return 'erp-badge--warn';
  if (s === 'SUSPENDED') return 'erp-badge--bad';
  return 'erp-badge--muted';
};

export function LiveTeamPanel({ currentUserId, currentRole }) {
  const { sendPasswordReset } = useAuth();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Invite modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('SALES');
  const [addToPayroll, setAddToPayroll] = useState(true);
  const [department, setDepartment] = useState('Sales');
  const [baseSalary, setBaseSalary] = useState('');
  const [allowance, setAllowance] = useState('');
  const [deduction, setDeduction] = useState('');
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');

  // Confirm modal state
  const [confirmTarget, setConfirmTarget] = useState(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/api/team');
      setMembers(data.members || []);
    } catch (err) {
      setError(err.message || 'Could not load team members.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentRole === 'OWNER') {
      loadMembers();
    } else {
      setLoading(false);
    }
  }, [currentRole, loadMembers]);

  if (currentRole !== 'OWNER') {
    return (
      <section className="erp-card">
        <div className="erp-empty-box">
          <strong>Owner access required</strong>
          <span>Only the Business Owner can view or manage team members.</span>
        </div>
      </section>
    );
  }

  const handleInvite = async (e) => {
    e.preventDefault();
    setFormErr('');
    if (name.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormErr('Enter a valid employee name and work email.');
      return;
    }

    setBusy(true);
    setNotice('');
    try {
      const res = await apiFetch('/api/team/invite', {
        method: 'POST',
        body: {
          name: name.trim(),
          email: email.trim(),
          role,
          addToPayroll,
          department: department.trim() || undefined,
          baseSalary: baseSalary.trim() === '' ? undefined : Math.max(0, Number(baseSalary) || 0),
          allowance: allowance.trim() === '' ? undefined : Math.max(0, Number(allowance) || 0),
          deduction: deduction.trim() === '' ? undefined : Math.max(0, Number(deduction) || 0),
        },
      });

      if (res.shouldSendPasswordSetup) {
        await sendPasswordReset(email.trim());
        setNotice(`Invited ${name.trim()} and sent a password setup email to ${email.trim()}.${addToPayroll ? ' Linked to HR & Payroll.' : ''}`);
      } else {
        setNotice(`Added ${name.trim()} (${email.trim()}) to this business.${addToPayroll ? ' Linked to HR & Payroll.' : ''}`);
      }

      setName('');
      setEmail('');
      setRole('SALES');
      setAddToPayroll(true);
      setDepartment('Sales');
      setBaseSalary('');
      setAllowance('');
      setDeduction('');
      setInviteOpen(false);
      await loadMembers();
    } catch (err) {
      setFormErr(err.message || 'Could not invite employee.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendReset = async (memberEmail) => {
    setError('');
    setNotice('');
    try {
      await sendPasswordReset(memberEmail);
      setNotice(`Password setup email resent to ${memberEmail}.`);
    } catch (err) {
      setError(err.message || 'Could not send reset email.');
    }
  };

  const handleStatusToggle = async (member, nextStatus) => {
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/team/${member.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setNotice(`${member.name} is now ${nextStatus}.`);
      await loadMembers();
    } catch (err) {
      setError(err.message || 'Could not update employee status.');
    }
  };

  return (
    <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
      <div className="erp-page-head">
        <div>
          <h1>Team Members</h1>
          <p>Invite employees, assign roles, configure HR &amp; Payroll salary details, or manage access.</p>
        </div>
        <button type="button" className="erp-btn erp-btn--primary" onClick={() => { setFormErr(''); setInviteOpen(true); }}>
          {DashIcon.plus(15)} Invite employee
        </button>
      </div>

      {notice && (
        <div className="erp-card" role="status" style={{ background: '#f0fdfa', borderColor: '#99f6e4', fontSize: 13, color: '#0f766e', padding: '12px 16px' }}>
          {notice}
        </div>
      )}
      {error && (
        <div className="erp-card" role="alert" style={{ background: '#fef2f2', borderColor: '#fecaca', fontSize: 13, color: '#b91c1c', padding: '12px 16px' }}>
          {error}
        </div>
      )}

      <section className="erp-card">
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="erp-skeleton" style={{ height: 34 }} />
            <div className="erp-skeleton" style={{ height: 34 }} />
          </div>
        ) : (
          <>
          <div className="erp-table-wrap erp-team-table">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Role</th>
                  <th>Modules</th>
                  <th>Status</th>
                  <th className="erp-num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.name}</strong>
                      <br />
                      <span style={{ fontSize: 12, color: '#64748b' }}>{m.email}</span>
                    </td>
                    <td>{ROLE_LABELS[m.role] || m.role}</td>
                    <td>{m.modules?.length || 0} modules</td>
                    <td><span className={`erp-badge ${statusBadge(m.status)}`}>{m.status}</span></td>
                    <td className="erp-num">
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="erp-btn erp-btn--sm" onClick={() => handleResendReset(m.email)}>
                          Reset email
                        </button>
                        {m.userId !== currentUserId && (
                          m.status === 'SUSPENDED' ? (
                            <button type="button" className="erp-btn erp-btn--sm" onClick={() => handleStatusToggle(m, 'ACTIVE')}>
                              Reactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="erp-btn erp-btn--sm erp-btn--danger"
                              onClick={() => setConfirmTarget(m)}
                            >
                              Suspend
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!members.length && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: '#64748b', padding: 20 }}>
                      No team members yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="erp-team-cards" aria-label="Team members list">
            {members.map((m) => (
              <div key={m.id} className="erp-team-card">
                <div className="erp-team-card__top">
                  <div style={{ minWidth: 0 }}>
                    <strong>{m.name}</strong>
                    <span className="erp-team-card__email">{m.email}</span>
                  </div>
                  <span className={`erp-badge ${statusBadge(m.status)}`}>{m.status}</span>
                </div>
                <div className="erp-team-card__meta">
                  <span>{ROLE_LABELS[m.role] || m.role}</span>
                  <span>{m.modules?.length || 0} modules</span>
                </div>
                <div className="erp-team-card__actions">
                  <button type="button" className="erp-btn erp-btn--sm" onClick={() => handleResendReset(m.email)}>
                    Reset email
                  </button>
                  {m.userId !== currentUserId && (
                    m.status === 'SUSPENDED' ? (
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => handleStatusToggle(m, 'ACTIVE')}>
                        Reactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="erp-btn erp-btn--sm erp-btn--danger"
                        onClick={() => setConfirmTarget(m)}
                      >
                        Suspend
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
            {!members.length && (
              <div className="erp-empty-box"><span>No team members yet.</span></div>
            )}
          </div>
          </>
        )}
      </section>

      {inviteOpen && (
        <div className="erp-backdrop" role="dialog" aria-modal="true" onClick={() => setInviteOpen(false)}>
          <form className="erp-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleInvite}>
            <div className="erp-modal__head">
              <h2>Invite employee</h2>
              <button type="button" className="erp-icon-btn" onClick={() => setInviteOpen(false)} aria-label="Close">
                {DashIcon.x(18)}
              </button>
            </div>
            <div className="erp-form-grid">
              <div className="erp-field erp-field--full">
                <label htmlFor="inv-name">Employee name</label>
                <input id="inv-name" className="erp-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Karan Desai" />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="inv-email">Work email</label>
                <input id="inv-email" type="email" className="erp-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="karan@company.com" />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="inv-role">Role</label>
                <select
                  id="inv-role"
                  className="erp-input"
                  value={role}
                  onChange={(e) => {
                    const next = e.target.value;
                    setRole(next);
                    setDepartment(next === 'SALES' ? 'Sales' : next === 'PURCHASING' ? 'Operations' : 'Management');
                  }}
                >
                  <option value="MANAGER">Manager</option>
                  <option value="SALES">Sales Staff</option>
                  <option value="PURCHASING">Purchasing Staff</option>
                </select>
              </div>
              <div className="erp-field erp-field--full" style={{ paddingTop: 6, borderTop: '1px solid #f1f5f9' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}>
                  <input type="checkbox" checked={addToPayroll} onChange={(e) => setAddToPayroll(e.target.checked)} />
                  <span>Also create HR &amp; Payroll record for this employee</span>
                </label>
              </div>
              {addToPayroll && (
                <>
                  <div className="erp-field">
                    <label htmlFor="inv-dept">Department</label>
                    <input id="inv-dept" className="erp-input" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Sales / Operations" />
                  </div>
                  <div className="erp-field">
                    <label htmlFor="inv-base">Base salary (₹/mo)</label>
                    <input id="inv-base" type="number" min="0" className="erp-input" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} placeholder="Optional — set now or later" />
                  </div>
                  <div className="erp-field">
                    <label htmlFor="inv-allow">Allowance (₹/mo)</label>
                    <input id="inv-allow" type="number" min="0" className="erp-input" value={allowance} onChange={(e) => setAllowance(e.target.value)} placeholder="0" />
                  </div>
                  <div className="erp-field">
                    <label htmlFor="inv-ded">Fixed deduction (₹/mo)</label>
                    <input id="inv-ded" type="number" min="0" className="erp-input" value={deduction} onChange={(e) => setDeduction(e.target.value)} placeholder="0" />
                  </div>
                </>
              )}
            </div>
            {formErr && <span className="erp-form-err" role="alert">{formErr}</span>}
            <div className="erp-modal__foot">
              <button type="button" className="erp-btn" onClick={() => setInviteOpen(false)}>Cancel</button>
              <button type="submit" className="erp-btn erp-btn--primary" disabled={busy}>
                {busy ? 'Inviting…' : 'Send invite'}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmTarget && (
        <div className="erp-backdrop" role="alertdialog" aria-modal="true" onClick={() => setConfirmTarget(null)}>
          <div className="erp-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal__head">
              <h2>Suspend {confirmTarget.name}?</h2>
              <button type="button" className="erp-icon-btn" onClick={() => setConfirmTarget(null)} aria-label="Close">
                {DashIcon.x(18)}
              </button>
            </div>
            <p style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>
              Are you sure you want to suspend <strong>{confirmTarget.name}</strong> ({confirmTarget.email})? They will be blocked from this business immediately.
            </p>
            <div className="erp-modal__foot">
              <button type="button" className="erp-btn" onClick={() => setConfirmTarget(null)}>Cancel</button>
              <button
                type="button"
                className="erp-btn erp-btn--warn-solid"
                onClick={async () => {
                  const target = confirmTarget;
                  setConfirmTarget(null);
                  await handleStatusToggle(target, 'SUSPENDED');
                }}
              >
                Yes, suspend member
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
