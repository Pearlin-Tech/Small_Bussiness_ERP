import React from 'react';
import type { ModuleId } from '../types';

const p = (size = 18): React.SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
});

export const DashIcon = {
  dashboard: (s = 18) => (
    <svg {...p(s)}>
      <rect x="3" y="3" width="7" height="9" rx="1.8" />
      <rect x="14" y="3" width="7" height="5" rx="1.8" />
      <rect x="14" y="12" width="7" height="9" rx="1.8" />
      <rect x="3" y="16" width="7" height="5" rx="1.8" />
    </svg>
  ),
  invoices: (s = 18) => (
    <svg {...p(s)}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h5" />
    </svg>
  ),
  customers: (s = 18) => (
    <svg {...p(s)}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  products: (s = 18) => (
    <svg {...p(s)}>
      <path d="m7.5 4.27 9 5.15" />
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  ),
  inventory: (s = 18) => (
    <svg {...p(s)}>
      <path d="M3 7h18M3 12h18M3 17h18" />
      <rect x="3" y="3" width="18" height="18" rx="2" />
    </svg>
  ),
  warehouses: (s = 18) => (
    <svg {...p(s)}>
      <path d="M2 20V8l10-5 10 5v12" />
      <path d="M6 20v-7h12v7" />
      <path d="M10 16h4" />
    </svg>
  ),
  purchases: (s = 18) => (
    <svg {...p(s)}>
      <circle cx="9" cy="20" r="1" />
      <circle cx="19" cy="20" r="1" />
      <path d="M2 3h3l2.4 11.4a2 2 0 0 0 2 1.6h9.6a2 2 0 0 0 2-1.6L22 7H6" />
    </svg>
  ),
  suppliers: (s = 18) => (
    <svg {...p(s)}>
      <path d="M3 21h18" />
      <path d="M5 21V7l7-4 7 4v14" />
      <path d="M9 11h6M9 15h6" />
    </svg>
  ),
  payments: (s = 18) => (
    <svg {...p(s)}>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </svg>
  ),
  expenses: (s = 18) => (
    <svg {...p(s)}>
      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  ),
  reports: (s = 18) => (
    <svg {...p(s)}>
      <path d="M3 3v18h18" />
      <path d="M7 16v-5M12 16V8M17 16v-3" />
    </svg>
  ),
  accounting: (s = 18) => (
    <svg {...p(s)}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      <path d="M9 8h6M9 12h6" />
    </svg>
  ),
  settings: (s = 18) => (
    <svg {...p(s)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  team: (s = 18) => (
    <svg {...p(s)}>
      <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" />
      <path d="M5 20a7 7 0 0 1 14 0" />
      <path d="M18 8h3M19.5 6.5v3" />
    </svg>
  ),
  payroll: (s = 18) => (
    <svg {...p(s)}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18" />
      <path d="M8 15h4M16 15h.01" />
    </svg>
  ),
  search: (s = 16) => (
    <svg {...p(s)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  ),
  bell: (s = 18) => (
    <svg {...p(s)}>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  ),
  plus: (s = 16) => (
    <svg {...p(s)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  calendar: (s = 15) => (
    <svg {...p(s)}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  ),
  chevronDown: (s = 15) => (
    <svg {...p(s)}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
  panelLeft: (s = 18) => (
    <svg {...p(s)}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18" />
    </svg>
  ),
  menu: (s = 20) => (
    <svg {...p(s)}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  ),
  x: (s = 18) => (
    <svg {...p(s)}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  ),
  download: (s = 15) => (
    <svg {...p(s)}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5M12 15V3" />
    </svg>
  ),
  info: (s = 14) => (
    <svg {...p(s)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  ),
  alert: (s = 16) => (
    <svg {...p(s)}>
      <path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  ),
  logout: (s = 16) => (
    <svg {...p(s)}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </svg>
  ),
  printer: (s = 15) => (
    <svg {...p(s)}>
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </svg>
  ),
  check: (s = 15) => (
    <svg {...p(s)}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  ),
  refresh: (s = 15) => (
    <svg {...p(s)}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  ),
  edit: (s = 14) => (
    <svg {...p(s)}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  ),
  archive: (s = 14) => (
    <svg {...p(s)}>
      <rect x="2" y="4" width="20" height="5" rx="1.5" />
      <path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9" />
      <path d="M10 13h4" />
    </svg>
  ),
  trendingUp: (s = 16) => (
    <svg {...p(s)}>
      <path d="m22 7-8.5 8.5-5-5L2 17" />
      <path d="M16 7h6v6" />
    </svg>
  ),
  wallet: (s = 16) => (
    <svg {...p(s)}>
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
      <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
    </svg>
  ),
};

export function ModuleIcon({ id, size = 18 }: { id: ModuleId; size?: number }) {
  return DashIcon[id](size);
}
