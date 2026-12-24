import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

const ROLE_ORDER = ['OWNER', 'MANAGER', 'SALES', 'PURCHASING'];
const ROLE_SHORT = { OWNER: 'Owner', MANAGER: 'Manager', SALES: 'Sales', PURCHASING: 'Purchasing' };

/**
 * Owner-only settings card. Choose who can perform each protected action, whether it needs an emailed code,
 * and who may confirm that code. Rules apply to this business only. The owner is always included.
 */
export function PermissionsPanel() {
  const [rows, setRows] = useState(null);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch('/api/permissions')
      .then((data) => setRows(data.actions))
      .catch((err) => setError(err.message));
  }, []);

  if (!rows) {
    return (
      <section className="erp-card">
        <p>{error || 'Loading permissions…'}</p>
      </section>
    );
  }

  const toggleRole = (id, key, role) => {
    setSaved('');
    setRows((list) => list.map((r) => {
      if (r.id !== id) return r;
      if (role === 'OWNER') return r;
      const set = new Set(r[key]);
      if (set.has(role)) set.delete(role);
      else set.add(role);
      return { ...r, [key]: [...set] };
    }));
  };

  const toggleConfirm = (id) => {
    setSaved('');
    setRows((list) => list.map((r) => (r.id === id ? { ...r, confirm: !r.confirm } : r)));
  };

  const save = async () => {
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const actions = Object.fromEntries(rows.map((r) => [r.id, { allowed: r.allowed, confirm: r.confirm, confirmBy: r.confirmBy }]));
      await apiFetch('/api/permissions', { method: 'PUT', body: { actions } });
      setSaved('Permissions saved for this business.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const roleBoxes = (row, key, disabledOwner = true) => (
    <div className="perm-roles">
      {ROLE_ORDER.map((role) => {
        const checked = role === 'OWNER' ? true : row[key].includes(role);
        const isOwner = role === 'OWNER';
        return (
          <label key={role} className="perm-role">
            <input
              type="checkbox"
              checked={checked}
              disabled={isOwner && disabledOwner}
              onChange={() => toggleRole(row.id, key, role)}
            />
            <span>{ROLE_SHORT[role]}</span>
          </label>
        );
      })}
    </div>
  );

  return (
    <section className="erp-card" aria-labelledby="perm-title">
      <div className="erp-card__head">
        <div>
          <h2 id="perm-title">Who can do what, and who confirms</h2>
          <p>These rules apply to this business only. The owner always keeps access. Deletes ask for an emailed code by default.</p>
        </div>
      </div>
      <div className="erp-table-wrap">
        <table className="erp-table">
          <thead>
            <tr>
              <th scope="col">Action</th>
              <th scope="col">Allowed for</th>
              <th scope="col">Emailed code</th>
              <th scope="col">Code sent to</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><strong>{row.label}</strong></td>
                <td>{roleBoxes(row, 'allowed')}</td>
                <td>
                  <label className="perm-role">
                    <input type="checkbox" checked={row.confirm} onChange={() => toggleConfirm(row.id)} />
                    <span>{row.confirm ? 'Required' : 'Not required'}</span>
                  </label>
                </td>
                <td>{row.confirm ? roleBoxes(row, 'confirmBy') : <span className="erp-badge erp-badge--muted">Not needed</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="erp-card__actions" style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 16, flexWrap: 'wrap' }}>
        <button type="button" className="erp-btn erp-btn--primary" onClick={save} disabled={busy}>Save permissions</button>
        {saved && <span className="erp-badge erp-badge--ok" role="status">{saved}</span>}
        {error && <span role="alert" className="erp-badge erp-badge--danger">{error}</span>}
      </div>
    </section>
  );
}
