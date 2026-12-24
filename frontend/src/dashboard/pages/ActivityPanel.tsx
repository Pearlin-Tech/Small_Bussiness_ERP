import React, { useEffect, useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';

type ActivityEvent = {
  id: string;
  userName: string;
  method: string;
  route: string;
  path: string;
  status: number;
  createdAt: string;
};

const ACTION_LABEL: Record<string, string> = { POST: 'Created / action', PATCH: 'Updated', DELETE: 'Deleted' };

// Read-only audit trail of successful changes made in this business (owners and managers).
export function ActivityPanel({ isLive }: { isLive: boolean }) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isLive) return;
    let active = true;
    setLoading(true);
    setError('');
    workspaceApi
      .listActivity(100)
      .then((res: { events: ActivityEvent[] }) => {
        if (active) setEvents(res.events);
      })
      .catch((e: Error) => {
        if (active) setError(e.message || 'Could not load activity.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isLive]);

  return (
    <section className="erp-content erp-page-enter" style={{ padding: 0 }}>
      <div className="erp-page-head">
        <div>
          <h2>Activity log</h2>
          <p>Every successful change made in this business, with who made it and when. Read-only.</p>
        </div>
      </div>

      {!isLive ? (
        <div className="erp-card erp-empty-box"><strong>Sign in to see activity</strong><span>The activity log is available for live workspaces only.</span></div>
      ) : loading ? (
        <div className="erp-card erp-empty-box"><strong>Loading activity…</strong></div>
      ) : error ? (
        <div className="erp-card erp-empty-box"><strong>Could not load activity</strong><span>{error}</span></div>
      ) : events.length === 0 ? (
        <div className="erp-card erp-empty-box"><strong>No activity yet</strong><span>Changes will appear here as people use the workspace.</span></div>
      ) : (
        <div className="erp-card" style={{ overflowX: 'auto' }}>
          <table className="erp-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>Path</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>{new Date(e.createdAt).toLocaleString('en-IN')}</td>
                  <td>{e.userName}</td>
                  <td>{ACTION_LABEL[e.method] || e.method}</td>
                  <td><code>{e.method} {e.path}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
