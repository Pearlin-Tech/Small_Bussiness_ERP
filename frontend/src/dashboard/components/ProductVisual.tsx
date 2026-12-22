import React from 'react';
import type { Product } from '../types';

const CATEGORY_THEME: Record<string, { bg: string; fg: string; accent: string }> = {
  Cables: { bg: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)', fg: '#0369a1', accent: '#0284c7' },
  Switchgear: { bg: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)', fg: '#3730a3', accent: '#4f46e5' },
  Lighting: { bg: 'linear-gradient(135deg, #fef9c3 0%, #fde68a 100%)', fg: '#854d0e', accent: '#d97706' },
  Conduits: { bg: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)', fg: '#334155', accent: '#475569' },
  Appliances: { bg: 'linear-gradient(135deg, #ccfbf1 0%, #99f6e4 100%)', fg: '#0f766e', accent: '#0d9488' },
  Accessories: { bg: 'linear-gradient(135deg, #fce7f3 0%, #fbcfe8 100%)', fg: '#9d174d', accent: '#db2777' },
  Power: { bg: 'linear-gradient(135deg, #ede9fe 0%, #ddd6fe 100%)', fg: '#5b21b6', accent: '#7c3aed' },
  Safety: { bg: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)', fg: '#166534', accent: '#16a34a' },
  Locks: { bg: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 100%)', fg: '#1e293b', accent: '#334155' },
  Fittings: { bg: 'linear-gradient(135deg, #e0f2fe 0%, #cffafe 100%)', fg: '#0e7490', accent: '#0891b2' },
  'Power Tools': { bg: 'linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%)', fg: '#9a3412', accent: '#ea580c' },
  Handles: { bg: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)', fg: '#92400e', accent: '#b45309' },
  Fasteners: { bg: 'linear-gradient(135deg, #f1f5f9 0%, #cbd5e1 100%)', fg: '#334155', accent: '#475569' },
};

function CategoryGlyph({ category, color }: { category: string; color: string }) {
  const c = category.toLowerCase();
  if (c.includes('cable')) {
    return (
      <svg viewBox="0 0 36 36" width="55%" height="55%" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round">
        <circle cx="18" cy="18" r="10" />
        <circle cx="18" cy="18" r="5" />
        <path d="M26 24c2.5 2 4 4 4 6" />
      </svg>
    );
  }
  if (c.includes('switch') || c.includes('power')) {
    return (
      <svg viewBox="0 0 36 36" width="55%" height="55%" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="7" y="6" width="22" height="24" rx="4" />
        <rect x="13" y="12" width="10" height="12" rx="2" />
        <path d="M18 15v6" />
      </svg>
    );
  }
  if (c.includes('light')) {
    return (
      <svg viewBox="0 0 36 36" width="55%" height="55%" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round">
        <circle cx="18" cy="16" r="7" />
        <path d="M14 27h8M15 30h6M18 4v2M7 16H5M31 16h-2M10 8l1.5 1.5M26 8l-1.5 1.5" />
      </svg>
    );
  }
  if (c.includes('appliance')) {
    return (
      <svg viewBox="0 0 36 36" width="55%" height="55%" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round">
        <circle cx="18" cy="18" r="12" />
        <path d="M18 18c0-5 5-7 7-3s-2 6-7 3ZM18 18c5 0 7 5 3 7s-6-2-3-7ZM18 18c0 5-5 7-7 3s2-6 7-3ZM18 18c-5 0-7-5-3-7s6 2 3 7Z" />
      </svg>
    );
  }
  if (c.includes('lock') || c.includes('safe')) {
    return (
      <svg viewBox="0 0 36 36" width="55%" height="55%" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round">
        <rect x="9" y="16" width="18" height="14" rx="3" />
        <path d="M13 16v-4a5 5 0 0 1 10 0v4" />
        <circle cx="18" cy="23" r="1.5" fill={color} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" width="55%" height="55%" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 5 30 12v12L18 31 6 24V12L18 5Z" />
      <path d="m6 12 12 7 12-7M18 19v12" />
    </svg>
  );
}

export function ProductThumb({
  product,
  size = 'sm',
}: {
  product: Pick<Product, 'name' | 'category' | 'sku' | 'imageUrl'>;
  size?: 'sm' | 'lg';
}) {
  const theme = CATEGORY_THEME[product.category] || {
    bg: 'linear-gradient(135deg, #f0fdfa 0%, #e0f2fe 100%)',
    fg: '#0f766e',
    accent: '#0d9488',
  };

  if (product.imageUrl) {
    return (
      <div className={`erp-pthumb erp-pthumb--${size}`}>
        <img src={product.imageUrl} alt={product.name} className="erp-pthumb__img" />
      </div>
    );
  }

  return (
    <div
      className={`erp-pthumb erp-pthumb--${size}`}
      style={{ background: theme.bg }}
      aria-label={`${product.category} product visual`}
    >
      <CategoryGlyph category={product.category} color={theme.fg} />
      {size === 'lg' && (
        <span className="erp-pthumb__tag" style={{ color: theme.fg }}>
          {product.sku}
        </span>
      )}
    </div>
  );
}

/**
 * Deterministic crisp SVG QR matrix generated from SKU/QR code string.
 * Real finder patterns + hashed modules — crisp at any scale, zero external deps.
 */
export function QrCodeSvg({ value, size = 76 }: { value: string; size?: number }) {
  const n = 15;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) => {
    const inTL = r < 5 && c < 5;
    const inTR = r < 5 && c >= n - 5;
    const inBL = r >= n - 5 && c < 5;
    if (!inTL && !inTR && !inBL) return null;
    const lr = r >= n - 5 ? r - (n - 5) : r;
    const lc = c >= n - 5 ? c - (n - 5) : c;
    if (lr === 0 || lr === 4 || lc === 0 || lc === 4) return true;
    if (lr === 2 && lc === 2) return true;
    return false;
  };

  const cells: React.ReactElement[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const f = isFinder(r, c);
      let filled = false;
      if (f !== null) {
        filled = f;
      } else {
        const bit = Math.abs(Math.imul(hash ^ (r * 31 + c * 17), 2654435761)) % 100;
        filled = bit > 46;
      }
      if (filled) {
        cells.push(<rect key={`${r}-${c}`} x={c + 1} y={r + 1} width="1" height="1" rx="0.18" fill="#0f172a" />);
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${n + 2} ${n + 2}`}
      width={size}
      height={size}
      className="erp-qr"
      role="img"
      aria-label={`QR code for ${value}`}
    >
      <rect width={n + 2} height={n + 2} rx="1.6" fill="#ffffff" />
      {cells}
    </svg>
  );
}
