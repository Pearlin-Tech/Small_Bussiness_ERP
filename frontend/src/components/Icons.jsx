import React from 'react';

const iconDefaults = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

/**
 * Original abstract emblem for Bizora:
 * Two opposing orbital arcs framing a central luminous diamond core.
 * No letters — represents unified flow across sales, stock, and balances.
 */
export function BrandMark({ className = '', tone = 'default' }) {
  const isPine = tone === 'pine';
  const coreId = isPine ? 'bz-core-pine' : 'bz-core-default';
  return (
    <span className={`brand-mark ${isPine ? 'brand-mark--pine' : ''} ${className}`.trim()} aria-hidden="true">
      <svg viewBox="0 0 28 28" width="22" height="22" fill="none">
        <defs>
          <linearGradient id={coreId} x1="9" y1="9" x2="19" y2="19" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isPine ? '#C8E6D5' : '#F7E5BE'} />
            <stop offset="100%" stopColor={isPine ? '#74A98E' : '#C9A25B'} />
          </linearGradient>
        </defs>
        <path
          d="M5.5 15.3C4.8 10.2 8.4 5.5 13.5 4.8C16.3 4.4 19 5.3 20.9 7.1L17.9 10.1C16.8 9.1 15.3 8.6 13.7 8.9C11 9.3 9.1 11.9 9.5 14.6L5.5 15.3Z"
          fill={isPine ? '#F7F6F3' : '#F8FAFC'}
        />
        <path
          d="M22.5 12.7C23.2 17.8 19.6 22.5 14.5 23.2C11.7 23.6 9 22.7 7.1 20.9L10.1 17.9C11.2 18.9 12.7 19.4 14.3 19.1C17 18.7 18.9 16.1 18.5 13.4L22.5 12.7Z"
          fill={isPine ? '#DCE8E1' : '#E2E5EE'}
          fillOpacity="0.82"
        />
        <rect
          x="11.1"
          y="11.1"
          width="5.8"
          height="5.8"
          rx="1.4"
          transform="rotate(45 14 14)"
          fill={`url(#${coreId})`}
        />
      </svg>
    </span>
  );
}

export function IconArrowRight(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

export function IconArrowLeft(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );
}

export function IconArrowUpRight(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M7 17 17 7" />
      <path d="M7 7h10v10" />
    </svg>
  );
}

export function IconMenu(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M4 6h16" />
      <path d="M4 12h16" />
      <path d="M4 18h16" />
    </svg>
  );
}

export function IconX(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function IconDashboard(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  );
}

export function IconUsers(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function IconPackage(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="m7.5 4.27 9 5.15" />
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  );
}

export function IconReceipt(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
      <path d="M8 7h8" />
      <path d="M8 11h8" />
      <path d="M8 15h5" />
    </svg>
  );
}

export function IconTruck(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
      <path d="M15 18H9" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" />
      <circle cx="7" cy="18" r="2" />
    </svg>
  );
}

export function IconShoppingBag(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}

export function IconCreditCard(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <rect width="20" height="14" x="2" y="5" rx="2" />
      <line x1="2" x2="22" y1="10" y2="10" />
      <path d="M6 15h4" />
    </svg>
  );
}

export function IconWallet(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </svg>
  );
}

export function IconBarChart(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <line x1="12" x2="12" y1="20" y2="10" />
      <line x1="18" x2="18" y1="20" y2="4" />
      <line x1="6" x2="6" y1="20" y2="16" />
    </svg>
  );
}

export function IconSettings(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function IconShieldCheck(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function IconUserCheck(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <polyline points="16 11 18 13 22 9" />
    </svg>
  );
}

export function IconCheckCircle(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function IconFileSpreadsheet(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M8 13h2" />
      <path d="M14 13h2" />
      <path d="M8 17h2" />
      <path d="M14 17h2" />
    </svg>
  );
}

export function IconLock(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export function IconMinusCircle(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M8 12h8" />
    </svg>
  );
}

export function IconSparkDiamond(props) {
  return (
    <svg {...iconDefaults} {...props}>
      <path d="M12 3L21 12L12 21L3 12L12 3Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
