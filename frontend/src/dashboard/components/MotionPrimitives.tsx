import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatINR, formatINRCompact, getInitials } from '../utils/format';
import type { ChartMetric } from '../types';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return reduced;
}

/**
 * Crisp animated heading reveal on every page/module switch.
 */
export function RiseHeading({
  as: Tag = 'h1',
  text,
  className = '',
}: {
  as?: 'h1' | 'h2' | 'h3';
  text: string;
  className?: string;
}) {
  return (
    <Tag className={`erp-rise-text ${className}`.trim()}>
      {text}
    </Tag>
  );
}

/**
 * Smoothly interpolates currency or integer values from previous to next value.
 */
export function AnimatedValue({
  value,
  currency = true,
  suffix = '',
  duration = 460,
}: {
  value: number;
  currency?: boolean;
  suffix?: string;
  duration?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const prevRef = useRef<number>(value);
  const [display, setDisplay] = useState<number>(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    if (from === to) return;
    if (reduced) {
      prevRef.current = to;
      setDisplay(to);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduced]);

  const formatted = currency ? formatINR(display) : `${Math.round(display)}${suffix}`;
  return <span className="erp-tabular">{formatted}</span>;
}

/**
 * Compact sparkline inside KPI cards & micro-gauges.
 */
export function Sparkline({ data, color = '#0D9488', width = 90, height = 26 }: { data: number[]; color?: string; width?: number; height?: number }) {
  const path = useMemo(() => {
    if (!data.length) return '';
    const max = Math.max(...data, 1);
    const min = Math.min(...data, 0);
    const span = Math.max(max - min, 1);
    return data
      .map((v, i) => {
        const x = data.length === 1 ? width : (i / (data.length - 1)) * width;
        const y = height - 3 - ((v - min) / span) * (height - 6);
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [data, width, height]);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="erp-sparkline" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        className="erp-spark-draw"
      />
    </svg>
  );
}

/**
 * Sypher-style micro vertical barcode utilization meter.
 */
export function BarcodeMeter({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const totalBars = 22;
  const filled = Math.round((clamped / 100) * totalBars);
  return (
    <div className="erp-barcode" aria-label={`${clamped}% utilization`}>
      {Array.from({ length: totalBars }).map((_, i) => (
        <span
          key={i}
          className={`erp-barcode__bar ${i < filled ? 'erp-barcode__bar--on' : ''}`}
          style={{ animationDelay: `${i * 18}ms` }}
        />
      ))}
    </div>
  );
}

/**
 * Sypher-style horizontal gradient health track with triangular marker.
 */
export function ThresholdTrack({ pct }: { pct: number }) {
  const clamped = Math.max(4, Math.min(96, Math.round(pct)));
  return (
    <div className="erp-threshold" aria-label={`${clamped}% health`}>
      <span className="erp-threshold__marker" style={{ left: `${clamped}%` }} aria-hidden="true" />
      <div className="erp-threshold__bar" />
    </div>
  );
}

/**
 * Sypher-style proportional split bar (Paid / Partial / Unpaid).
 */
export function SplitStatusBar({
  segments,
}: {
  segments: { label: string; value: number; color: string }[];
}) {
  const total = Math.max(segments.reduce((s, x) => s + x.value, 0), 1);
  return (
    <div className="erp-splitbar" role="img" aria-label="Invoice status proportion">
      {segments.map((seg) => {
        const w = (seg.value / total) * 100;
        if (w <= 0) return null;
        return (
          <span
            key={seg.label}
            className="erp-splitbar__seg"
            style={{ width: `${w}%`, background: seg.color }}
            title={`${seg.label}: ${Math.round(w)}%`}
          />
        );
      })}
    </div>
  );
}

export interface SeriesPoint {
  label: string;
  sales: number;
  expenses: number;
}

/**
 * Crisp linear path builder for professional financial charts (no wobbly curves).
 */
function buildLinearPath(points: { x: number; y: number }[]): string {
  if (!points.length) return '';
  return points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
}

/**
 * Compact Sypher-style interactive Sales / Costs / Net Profit chart
 * enhanced with smooth cubic curves, active-scrub clip highlight, and pointer scrubbing.
 */
export function SalesAreaChart({
  data,
  metric,
  loading = false,
}: {
  data: SeriesPoint[];
  metric: ChartMetric;
  loading?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const svgWidth = 680;
  const svgHeight = 180;
  const pad = { top: 14, right: 16, bottom: 26, left: 54 };
  const plotW = svgWidth - pad.left - pad.right;
  const plotH = svgHeight - pad.top - pad.bottom;

  if (loading) {
    return <div className="erp-skeleton" style={{ height: 170, width: '100%' }} aria-label="Loading chart" />;
  }

  if (!data.length) {
    return (
      <div className="erp-empty-box" style={{ minHeight: 160, justifyContent: 'center' }}>
        <strong>No chart data for this period</strong>
        <span>Switch date range or create an invoice.</span>
      </div>
    );
  }

  const maxVal = Math.max(
    ...data.map((d) =>
      metric === 'sales' ? d.sales : metric === 'expenses' ? d.expenses : Math.max(d.sales, d.expenses)
    ),
    1000
  );
  const ceilVal = Math.ceil((maxVal * 1.16) / 5000) * 5000 || 5000;
  const yTicks = [0, 0.33, 0.66, 1].map((t) => Math.round(ceilVal * t));

  const xAt = (i: number) =>
    data.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW;
  const yAt = (v: number) => pad.top + plotH - (Math.max(0, v) / ceilVal) * plotH;

  const seriesPoints = (fn: (d: SeriesPoint) => number) =>
    data.map((d, i) => ({ x: xAt(i), y: yAt(fn(d)) }));

  const linePath = (fn: (d: SeriesPoint) => number) => buildLinearPath(seriesPoints(fn));

  const areaPath = (fn: (d: SeriesPoint) => number) => {
    const firstX = xAt(0).toFixed(1);
    const lastX = xAt(data.length - 1).toFixed(1);
    const baseY = (pad.top + plotH).toFixed(1);
    return `${linePath(fn)} L${lastX} ${baseY} L${firstX} ${baseY} Z`;
  };

  const activePoint = activeIdx !== null ? data[activeIdx] : null;
  const activeX = activeIdx !== null ? xAt(activeIdx) : 0;
  const clipW = activeIdx !== null ? activeX : svgWidth;

  const showSales = metric === 'both' || metric === 'sales';
  const showExpenses = metric === 'both' || metric === 'expenses';

  const updateFromPointer = (clientX: number) => {
    const el = wrapRef.current;
    if (!el || data.length <= 1) return;
    const rect = el.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * svgWidth;
    const ratio = Math.min(1, Math.max(0, (px - pad.left) / plotW));
    setActiveIdx(Math.round(ratio * (data.length - 1)));
  };

  return (
    <div
      ref={wrapRef}
      className="erp-chart-wrap"
      tabIndex={0}
      role="region"
      aria-label="Revenue and costs chart. Scrub or use arrow keys to inspect values."
      style={{ cursor: 'ew-resize', touchAction: 'none' }}
      onPointerDown={(e) => updateFromPointer(e.clientX)}
      onPointerMove={(e) => updateFromPointer(e.clientX)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          setActiveIdx((i) => (i === null ? 0 : Math.min(data.length - 1, i + 1)));
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setActiveIdx((i) => (i === null ? data.length - 1 : Math.max(0, i - 1)));
        } else if (e.key === 'Escape') {
          setActiveIdx(null);
        }
      }}
      onPointerLeave={() => setActiveIdx(null)}
    >
      <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="erp-chart-svg">
        <defs>
          <linearGradient id="erp-green-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
          <clipPath id="erp-scrub-clip">
            <rect x="0" y="0" width={clipW} height={svgHeight} style={{ transition: 'width 90ms ease-out' }} />
          </clipPath>
        </defs>

        {yTicks.map((tick) => {
          const y = yAt(tick);
          return (
            <g key={`tick-${tick}`}>
              <line x1={pad.left} x2={svgWidth - pad.right} y1={y} y2={y} className="erp-gridline" />
              <text x={pad.left - 8} y={y + 3.5} textAnchor="end" className="erp-axis-text">
                {formatINRCompact(tick)}
              </text>
            </g>
          );
        })}

        {/* Muted base trails when scrubbing */}
        {activePoint && showSales && (
          <path d={linePath((d) => d.sales)} fill="none" stroke="#CBD5E1" strokeWidth="1.9" strokeLinecap="round" />
        )}
        {activePoint && showExpenses && (
          <path d={linePath((d) => d.expenses)} fill="none" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
        )}

        {/* Highlighted active scrubbed region */}
        <g clipPath={activePoint ? 'url(#erp-scrub-clip)' : undefined}>
          {showSales && <path d={areaPath((d) => d.sales)} fill="url(#erp-green-fill)" className="erp-area-fade" />}
          {showSales && (
            <path d={linePath((d) => d.sales)} fill="none" stroke="#10B981" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="erp-line-draw" />
          )}
          {showExpenses && (
            <path d={linePath((d) => d.expenses)} fill="none" stroke="#E11D48" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="erp-line-draw" />
          )}
          {metric === 'both' && (
            <path d={linePath((d) => Math.max(0, d.sales - d.expenses))} fill="none" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="erp-line-draw" opacity="0.72" />
          )}
        </g>

        {activePoint && (
          <line x1={activeX} x2={activeX} y1={pad.top} y2={pad.top + plotH} stroke="#0D9488" strokeDasharray="3 3" opacity="0.75" />
        )}

        {data.map((d, i) => {
          const x = xAt(i);
          const isAct = activeIdx === i;
          return (
            <g key={i}>
              {showSales && isAct && <circle cx={x} cy={yAt(d.sales)} r={7} fill="#10B981" opacity="0.18" />}
              {showSales && <circle cx={x} cy={yAt(d.sales)} r={isAct ? 4.4 : 2.3} fill="#fff" stroke="#10B981" strokeWidth={isAct ? 2.5 : 1.6} style={{ transition: 'r 120ms ease' }} />}
              {showExpenses && <circle cx={x} cy={yAt(d.expenses)} r={isAct ? 4 : 2.1} fill="#fff" stroke="#E11D48" strokeWidth={isAct ? 2.2 : 1.5} style={{ transition: 'r 120ms ease' }} />}
              <text x={x} y={svgHeight - 8} textAnchor="middle" className="erp-axis-text">{d.label}</text>
            </g>
          );
        })}
      </svg>

      {activePoint && (
        <div className="erp-chart-tooltip" style={{ left: `${Math.min(72, Math.max(10, (activeX / svgWidth) * 100))}%` }}>
          <strong>{activePoint.label}</strong>
          {showSales && <span className="erp-tip-row"><i style={{ background: '#10B981' }} />Revenue: <b>{formatINR(activePoint.sales)}</b></span>}
          {showExpenses && <span className="erp-tip-row"><i style={{ background: '#E11D48' }} />Costs: <b>{formatINR(activePoint.expenses)}</b></span>}
          {metric === 'both' && <span className="erp-tip-row"><i style={{ background: '#F8FAFC' }} />Net: <b>{formatINR(activePoint.sales - activePoint.expenses)}</b></span>}
        </div>
      )}
    </div>
  );
}

/**
 * Sypher-style Costs by Category with top proportional strip + aligned % rows.
 */
export function ExpenseBars({
  items,
  selected,
  onSelect,
}: {
  items: { category: string; amount: number }[];
  selected: string;
  onSelect: (category: string) => void;
}) {
  const palette = ['#10B981', '#0EA5E9', '#6366F1', '#F59E0B', '#EC4899', '#64748B', '#14B8A6'];
  const total = Math.max(items.reduce((s, x) => s + x.amount, 0), 1);

  if (!items.length) {
    return (
      <div className="erp-empty-box">
        <strong>No expenses recorded</strong>
        <span>Add an expense to see category breakdown.</span>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <SplitStatusBar
        segments={items.map((it, idx) => ({
          label: it.category,
          value: it.amount,
          color: palette[idx % palette.length],
        }))}
      />
      <div className="erp-cat-list">
        {items.map((item, idx) => {
          const pct = Math.round((item.amount / total) * 100);
          const active = selected === item.category;
          const color = palette[idx % palette.length];
          return (
            <button
              key={item.category}
              type="button"
              className={`erp-cat-row ${active ? 'erp-cat-row--active' : ''}`}
              onClick={() => onSelect(active ? 'All' : item.category)}
              style={{ animationDelay: `${idx * 35}ms` }}
            >
              <span className="erp-cat-row__left">
                <i className="erp-cat-dot" style={{ background: color }} />
                <span>{item.category}</span>
              </span>
              <span className="erp-cat-row__right">
                <strong className="erp-tabular">{formatINR(item.amount)}</strong>
                <span className="erp-tabular">{pct}%</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * VANTUS-style 5-stage horizontal tapered sales funnel.
 */
export function OrderFunnel({
  stages,
}: {
  stages: { label: string; count: number; pct: number }[];
}) {
  if (!stages.length || stages[0].count === 0) {
    return <div className="erp-empty-box"><span>No invoices in this period yet.</span></div>;
  }
  return (
    <div className="erp-funnel" role="region" aria-label="Sales pipeline funnel">
      {stages.map((s, idx) => {
        // Bar height is the stage's real share of all invoices. A stage with any invoices stays visible.
        const heightPct = s.count > 0 ? Math.max(8, s.pct) : 0;
        const opacity = 1 - idx * 0.12;
        return (
          <div key={s.label} className="erp-funnel__step" style={{ animationDelay: `${idx * 65}ms` }} title={`${s.count} of ${stages[0].count} invoices (${s.pct}%)`}>
            <div className="erp-funnel__top">
              <span>{s.label}</span>
              <strong className="erp-tabular">{s.count}</strong>
            </div>
            <div className="erp-funnel__track">
              <div className="erp-funnel__bar" style={{ height: `${heightPct}%`, opacity }} />
            </div>
            <span className="erp-funnel__pct erp-tabular">{s.pct}%</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * VANTUS-style semi-circle multi-arc Customer Ranking gauge.
 */
export function RadialRankingGauge({
  items,
  total,
}: {
  items: { name: string; value: number }[];
  total?: number;
}) {
  const colors = ['#14B8A6', '#0EA5E9', '#38BDF8', '#7DD3FC'];
  if (!items.length) {
    return <div className="erp-empty-box"><span>No sales in this period yet.</span></div>;
  }
  // Each arc is that customer's share of total sales, so the gauge reads true numbers.
  const base = total && total > 0 ? total : Math.max(items.reduce((s, x) => s + x.value, 0), 1);
  const top = items[0];
  const topShare = Math.round((top.value / base) * 100);

  return (
    <div className="erp-radial-wrap">
      <svg viewBox="0 0 220 125" className="erp-radial-svg" aria-label="Top customer ranking gauge">
        {items.slice(0, 4).map((it, idx) => {
          const r = 88 - idx * 16;
          const circ = Math.PI * r;
          const ratio = Math.min(1, Math.max(0.03, it.value / base));
          const dash = circ * ratio;
          return (
            <g key={it.name}>
              <path
                d={`M ${110 - r} 108 A ${r} ${r} 0 0 1 ${110 + r} 108`}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d={`M ${110 - r} 108 A ${r} ${r} 0 0 1 ${110 + r} 108`}
                fill="none"
                stroke={colors[idx % colors.length]}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circ}`}
                className="erp-arc-sweep"
                style={{ animationDelay: `${idx * 90}ms` }}
              />
            </g>
          );
        })}
      </svg>
      <div className="erp-radial-legend">
        {items.slice(0, 4).map((it, idx) => (
          <span key={it.name} className="erp-radial-item" title={`${it.name}: ${Math.round((it.value / base) * 100)}% of sales`}>
            <i style={{ background: colors[idx % colors.length] }} />
            <span className="erp-radial-name">{it.name}</span>
            <span className="erp-tabular">{Math.round((it.value / base) * 100)}%</span>
          </span>
        ))}
      </div>
      <p className="erp-radial-note">{top.name} leads with {topShare}% of issued sales</p>
    </div>
  );
}

/**
 * VANTUS-style Ranked Top 5 progress bars with diagonal sheen & monogram badge.
 */
export function RankedProgressList({
  items,
  accent = 'cyan',
}: {
  items: { name: string; value: number; sub?: string }[];
  accent?: 'cyan' | 'teal';
}) {
  const max = Math.max(...items.map((x) => x.value), 1);
  if (!items.length) {
    return <div className="erp-empty-box"><span>No data in this period.</span></div>;
  }
  return (
    <div className="erp-ranked">
      {items.slice(0, 5).map((it, idx) => {
        const w = Math.max(28, Math.round((it.value / max) * 100));
        return (
          <div key={it.name} className="erp-ranked__row" style={{ animationDelay: `${idx * 55}ms` }}>
            <span className="erp-ranked__idx erp-tabular">{idx + 1}</span>
            <span className="erp-ranked__name" title={it.name}>{it.name}</span>
            <div className="erp-ranked__track">
              <div
                className={`erp-ranked__bar erp-ranked__bar--${accent}`}
                style={{ width: `${w}%`, animationDelay: `${idx * 55 + 80}ms` }}
              >
                <span className="erp-ranked__val erp-tabular">{formatINR(it.value)}</span>
                <span className="erp-ranked__badge">{getInitials(it.name)}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Clean Segmented Stock Ring (In Stock / Low Stock / Out of Stock).
 */
export function StockRing({
  inStock,
  lowStock,
  outOfStock,
}: {
  inStock: number;
  lowStock: number;
  outOfStock: number;
}) {
  const total = Math.max(inStock + lowStock + outOfStock, 1);
  const r = 34;
  const c = 2 * Math.PI * r;
  const okLen = (inStock / total) * c;
  const lowLen = (lowStock / total) * c;
  const outLen = (outOfStock / total) * c;

  return (
    <svg viewBox="0 0 90 90" width="90" height="90" aria-label="Stock distribution">
      <circle cx="45" cy="45" r={r} fill="none" stroke="#E2E8F0" strokeWidth="9" />
      <circle cx="45" cy="45" r={r} fill="none" stroke="#10B981" strokeWidth="9" strokeDasharray={`${okLen} ${c}`} transform="rotate(-90 45 45)" className="erp-ring-seg" />
      <circle cx="45" cy="45" r={r} fill="none" stroke="#F59E0B" strokeWidth="9" strokeDasharray={`${lowLen} ${c}`} strokeDashoffset={-okLen} transform="rotate(-90 45 45)" className="erp-ring-seg" />
      <circle cx="45" cy="45" r={r} fill="none" stroke="#EF4444" strokeWidth="9" strokeDasharray={`${outLen} ${c}`} strokeDashoffset={-(okLen + lowLen)} transform="rotate(-90 45 45)" className="erp-ring-seg" />
      <text x="45" y="43" textAnchor="middle" className="erp-ring-num" style={{ fontSize: 18 }}>{inStock + lowStock + outOfStock}</text>
      <text x="45" y="57" textAnchor="middle" className="erp-ring-sub" style={{ fontSize: 10 }}>SKUs</text>
    </svg>
  );
}
