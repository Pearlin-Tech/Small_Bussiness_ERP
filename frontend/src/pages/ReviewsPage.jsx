import React, { useEffect, useState } from 'react';
import { Header } from '../components/Header';
import { IconArrowUpRight } from '../components/Icons';

const SAMPLE_REVIEWS = [
  {
    id: 'sample-1',
    userName: 'Rajesh Patel',
    businessName: 'Shreeji Electricals · Ahmedabad',
    rating: 5,
    message: 'Switching from spreadsheets to Bizora cut our daily invoicing time in half. The A4 Tax Invoice PDF with our logo looks sharp to every client.',
    createdAt: '2026-12-18',
    sample: true,
  },
  {
    id: 'sample-2',
    userName: 'Neha Sharma',
    businessName: 'Kiran Hardware Supplies · Surat',
    rating: 5,
    message: 'Low-stock alerts saved us from running out of fast-moving items twice this month. Our staff only see the modules they need.',
    createdAt: '2026-12-14',
    sample: true,
  },
  {
    id: 'sample-3',
    userName: 'Vikram Mehta',
    businessName: 'Mehta Packaging · Vadodara',
    rating: 4,
    message: 'Customer ledgers, supplier payables, and CSV exports all stay in sync automatically. Dark mode is super easy on the eyes late at night.',
    createdAt: '2026-12-10',
    sample: true,
  },
];

export function ReviewsPage({ onNavigate }) {
  const [liveReviews, setLiveReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterRating, setFilterRating] = useState('all');

  useEffect(() => {
    document.title = 'Reviews — Bizora';
    fetch('/api/public/reviews')
      .then((r) => (r.ok ? r.json() : { reviews: [] }))
      .then((data) => {
        if (Array.isArray(data?.reviews)) setLiveReviews(data.reviews);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const showingSamples = liveReviews.length === 0;
  const allReviews = showingSamples ? SAMPLE_REVIEWS : liveReviews;
  const filtered = filterRating === 'all'
    ? allReviews
    : allReviews.filter((r) => (r.rating || 5) === Number(filterRating));

  const avg = allReviews.length
    ? (allReviews.reduce((s, r) => s + (r.rating || 5), 0) / allReviews.length).toFixed(1)
    : '5.0';

  return (
    <div style={{ minHeight: '100vh', background: '#0b0d17', color: '#f8fafc', fontFamily: 'var(--font-sans)' }}>
      <Header onNavigate={onNavigate} scrolled={true} scrollProgress={0} />

      <main style={{ maxWidth: 1120, margin: '0 auto', padding: 'clamp(92px, 12vw, 120px) clamp(16px, 4vw, 24px) 64px' }}>
        <div style={{ textAlign: 'center', marginBottom: 42 }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#5eead4' }}>
            Customer Reviews
          </span>
          <h1 style={{ fontSize: 'clamp(34px, 5vw, 52px)', fontWeight: 800, letterSpacing: '-0.03em', margin: '12px 0 12px', color: '#ffffff' }}>
            What businesses say about Bizora
          </h1>
          <p style={{ color: '#94a3b8', fontSize: 16, maxWidth: 580, margin: '0 auto 24px', lineHeight: 1.6 }}>
            Feedback from owners, managers, and teams running daily sales, inventory, and billing on Bizora.
          </p>

          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '8px 16px', padding: '12px 20px', borderRadius: 24, maxWidth: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 22, fontWeight: 800, color: '#ffffff' }}>{avg}</span>
              <span style={{ color: '#fbbf24', fontSize: 16, letterSpacing: 1 }}>★★★★★</span>
            </div>
            <span style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.16)' }} />
            <span style={{ fontSize: 13.5, color: '#cbd5e1' }}>
              {allReviews.length} {showingSamples ? 'sample' : 'verified'} reviews
            </span>
          </div>
        </div>

        {/* Rating filter */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 30 }}>
          {[
            { id: 'all', label: 'All ratings' },
            { id: '5', label: '5 stars' },
            { id: '4', label: '4 stars' },
            { id: '3', label: '3 stars' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilterRating(opt.id)}
              style={{
                borderRadius: 999,
                padding: '7px 16px',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                border: filterRating === opt.id ? '1px solid #14b8a6' : '1px solid rgba(255,255,255,0.14)',
                background: filterRating === opt.id ? 'rgba(20,184,166,0.18)' : 'rgba(255,255,255,0.04)',
                color: filterRating === opt.id ? '#5eead4' : '#cbd5e1',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: '#94a3b8' }}>Loading reviews…</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 20 }}>
            {filtered.map((rev) => (
              <article
                key={rev.id}
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 18,
                  padding: 24,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ color: '#fbbf24', fontSize: 16, letterSpacing: 2 }} aria-label={`${rev.rating || 5} out of 5 stars`}>
                    {'★'.repeat(Math.max(1, Math.min(5, rev.rating || 5)))}
                    <span style={{ color: 'rgba(255,255,255,0.18)' }}>{'★'.repeat(Math.max(0, 5 - (rev.rating || 5)))}</span>
                  </div>
                  {rev.sample && (
                    <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#94a3b8', background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: 999 }}>
                      Sample
                    </span>
                  )}
                </div>
                <p style={{ color: '#e2e8f0', fontSize: 14.5, lineHeight: 1.65, margin: 0 }}>
                  &ldquo;{rev.message}&rdquo;
                </p>
                <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'rgba(20,184,166,0.2)', color: '#5eead4', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13 }}>
                    {(rev.userName || 'B').slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <strong style={{ display: 'block', fontSize: 13.5, color: '#ffffff' }}>{rev.userName}</strong>
                    <span style={{ fontSize: 12, color: '#94a3b8' }}>{rev.businessName}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>No reviews match this rating filter yet.</div>
        )}

        <div style={{ marginTop: 54, padding: '28px 26px', borderRadius: 20, background: 'linear-gradient(135deg, rgba(13,148,136,0.16) 0%, rgba(15,23,42,0.85) 100%)', border: '1px solid rgba(45,212,191,0.28)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 18 }}>
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 21, fontWeight: 700, color: '#ffffff' }}>Want to share your experience?</h2>
            <p style={{ margin: 0, color: '#cbd5e1', fontSize: 14 }}>
              Sign in and open <strong>Settings → Feedback &amp; support</strong> to post a public review or report an issue.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onNavigate?.('/')}
              style={{ borderRadius: 999, padding: '10px 18px', fontSize: 13.5, fontWeight: 600, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.18)', color: '#ffffff', cursor: 'pointer' }}
            >
              Back to homepage
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('/login')}
              style={{ borderRadius: 999, padding: '10px 20px', fontSize: 13.5, fontWeight: 700, background: '#14b8a6', border: '1px solid #14b8a6', color: '#042f2e', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              Open Bizora <IconArrowUpRight width={14} height={14} />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
