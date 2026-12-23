import React from 'react';

interface Props {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
}

export function PaginationBar({ page, pageSize, total, onPageChange, onPageSizeChange }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(total, safePage * pageSize);

  const pages: (number | 'dots')[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i += 1) pages.push(i);
  } else {
    pages.push(1);
    if (safePage > 3) pages.push('dots');
    const from = Math.max(2, safePage - 1);
    const to = Math.min(totalPages - 1, safePage + 1);
    for (let i = from; i <= to; i += 1) pages.push(i);
    if (safePage < totalPages - 2) pages.push('dots');
    pages.push(totalPages);
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
        padding: '10px 12px 4px',
        borderTop: '1px solid #f1f5f9',
        marginTop: 6,
        fontSize: 12.5,
        color: '#64748b',
      }}
    >
      <span>
        Showing <strong style={{ color: '#0f172a' }}>{startIdx}–{endIdx}</strong> of{' '}
        <strong style={{ color: '#0f172a' }}>{total}</strong>
      </span>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {onPageSizeChange && (
          <select
            aria-label="Rows per page"
            className="erp-input"
            style={{ height: 30, fontSize: 12, padding: '0 8px', width: 'auto' }}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            <option value={10}>10 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
        )}

        <button
          type="button"
          className="erp-btn erp-btn--sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          style={{ minWidth: 52, height: 30, padding: '0 10px' }}
        >
          Prev
        </button>

        {pages.map((p, idx) =>
          p === 'dots' ? (
            <span key={`d-${idx}`} style={{ padding: '0 4px', color: '#94a3b8' }}>…</span>
          ) : (
            <button
              key={p}
              type="button"
              className={`erp-btn erp-btn--sm ${p === safePage ? 'erp-btn--primary' : ''}`}
              aria-current={p === safePage ? 'page' : undefined}
              onClick={() => onPageChange(p)}
              style={{ minWidth: 30, height: 30, padding: '0 8px' }}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          className="erp-btn erp-btn--sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          style={{ minWidth: 52, height: 30, padding: '0 10px' }}
        >
          Next
        </button>
      </div>
    </div>
  );
}
