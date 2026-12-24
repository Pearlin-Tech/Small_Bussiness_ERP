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
  assistant: (s = 18) => (
    <svg {...p(s)}>
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H11l-4.5 4v-4h-1A1.5 1.5 0 0 1 4 14.5Z" /><path d="M8 8.5h8M8 11.5h5" />
    </svg>
  ),
  scanner: (s = 18) => (
    <svg {...p(s)}>
      <path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3" /><path d="M8 9v6M11 9v6M13.5 9v6M16 9v6" />
    </svg>
  ),
  gst: (s = 18) => (
    <svg {...p(s)}>
      <path d="M6 3h9l4 4v14H6Z" /><path d="M15 3v4h4M9.5 16.5l5-5M9.7 11.7h.01M14.4 16.4h.01" />
    </svg>
  ),
  alerts: (s = 18) => (
    <svg {...p(s)}>
      <path d="M4 10v4l11 5V5Z" /><path d="M4 10H3v4h1M18 9.5a4 4 0 0 1 0 5M7 15.5V20h3v-3" />
    </svg>
  ),
  imports: (s = 18) => (
    <svg {...p(s)}>
      <path d="M12 15V4M8 8l4-4 4 4" /><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
    </svg>
  ),
  integrations: (s = 18) => (
    <svg {...p(s)}>
      <path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0ZM12 16v5" />
    </svg>
  ),
  devices: (s = 18) => (
    <svg {...p(s)}>
      <path d="M7 9V4h10v5M6 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-2" /><path d="M7 14h10v6H7ZM16.5 11.5h.01" />
    </svg>
  ),
  group: (s = 18) => (
    <svg {...p(s)}>
      <path d="M3 20V9l5-3v14M8 20V4l7 3v13M15 20v-9l6 2v7M2 20h20" />
    </svg>
  ),
  activity: (s = 18) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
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
  // Fall back to the dashboard icon so a module without its own icon can never crash the sidebar.
  const icon = DashIcon[id] ?? DashIcon.dashboard;
  return icon(size);
}
