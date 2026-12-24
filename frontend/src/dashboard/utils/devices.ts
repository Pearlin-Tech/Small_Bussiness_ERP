import { useEffect, useRef, useSyncExternalStore } from 'react';
import { formatINR } from './format';

/** Equipment is attached to one computer or phone, so these choices stay in that browser and are not shared. */
export type DevicePrefs = {
  cameraId: string; cameraAuto: boolean; scanner: boolean;
  printer: 'none' | 'system' | 'usb' | 'serial'; paper: 58 | 80; baud: number; autoPrint: boolean; drawer: boolean;
};
const DEFAULTS: DevicePrefs = { cameraId: '', cameraAuto: false, scanner: false, printer: 'none', paper: 80, baud: 9600, autoPrint: false, drawer: false };
const KEY = 'bizora_devices';
let cache: DevicePrefs | null = null;
const subs = new Set<() => void>();
export const getDevices = (): DevicePrefs => {
  if (!cache) { try { cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { cache = { ...DEFAULTS }; } }
  return cache!;
};
export const saveDevices = (patch: Partial<DevicePrefs>) => {
  cache = { ...getDevices(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* private window: keep for this visit */ }
  subs.forEach((f) => f());
};
export const useDevices = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getDevices);

/**
 * USB and Bluetooth scanners type like a very fast keyboard and finish with Enter. This tells them apart from a person
 * by speed, and ignores typing into fields, which already receive the code themselves.
 */
export function useBarcodeListener(enabled: boolean, onCode: (code: string) => void) {
  const cb = useRef(onCode);
  cb.current = onCode;
  useEffect(() => {
    if (!enabled) return undefined;
    let buf = '';
    let started = 0;
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el?.closest?.('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const now = performance.now();
      if (now - last > 80) { buf = ''; started = now; }
      last = now;
      if (e.key === 'Enter' || e.key === 'Tab') {
        if (buf.length >= 4 && (now - started) / buf.length < 45) { e.preventDefault(); e.stopPropagation(); cb.current(buf); }
        buf = '';
      } else if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [enabled]);
}

export type Receipt = { business: string; address?: string; phone?: string; gstin?: string; number: string; date: string; customer: string; items: { name: string; qty: number; total: number }[]; total: number; method: string; footer?: string };
const nav = () => navigator as any;
export const supports = { usb: () => Boolean(nav().usb), serial: () => Boolean(nav().serial) };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
function printWithSystem(r: Receipt, paper: number) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  frame.setAttribute('aria-hidden', 'true');
  frame.srcdoc = `<!doctype html><title>${esc(r.number)}</title><style>@page{size:${paper}mm auto;margin:3mm}body{font:12px/1.4 ui-monospace,Menlo,monospace;margin:0;color:#000}h1{font-size:15px;margin:0;text-align:center}.c{text-align:center}table{width:100%;border-collapse:collapse;margin:6px 0;border-block:1px dashed #000}td{padding:2px 0;vertical-align:top}td:last-child{text-align:right;white-space:nowrap}.t{display:flex;justify-content:space-between;font-size:15px;font-weight:700}</style><h1>${esc(r.business)}</h1><div class=c>${[r.address, r.phone, r.gstin && `GSTIN ${r.gstin}`].filter(Boolean).map(esc).join('<br>')}</div><p>${esc(r.number)}<br>${esc(r.date)}<br>${esc(r.customer)}</p><table>${r.items.map((i) => `<tr><td>${esc(i.name)} × ${i.qty}<td>${esc(formatINR(i.total))}`).join('')}</table><div class=t><span>Total</span><span>${esc(formatINR(r.total))}</span></div><p>Paid by ${esc(r.method)}</p><p class=c>${esc(r.footer || 'Thank you')}</p>`;
  return new Promise<void>((resolve, reject) => {
    frame.onload = () => {
      const w = frame.contentWindow;
      if (!w) return reject(new Error('The print window could not open.'));
      w.onafterprint = () => setTimeout(() => frame.remove(), 500);
      w.focus();
      w.print();
      return resolve();
    };
    document.body.appendChild(frame);
  });
}

/** ESC/POS bytes. Receipt printers have no ₹ glyph in their standard set, so amounts use "Rs". */
export function escpos(r: Receipt, paper: number, drawer: boolean): Uint8Array {
  const cols = paper === 58 ? 32 : 48;
  const out: number[] = [0x1b, 0x40];
  const ascii = (s: string) => s.replace(/₹\s?/g, 'Rs ').replace(/[–—]/g, '-').replace(/[’‘]/g, "'").replace(/×/g, 'x').normalize('NFKD').replace(/[^\x20-\x7e]/g, '');
  const line = (s = '') => { for (const c of ascii(s)) out.push(c.charCodeAt(0)); out.push(0x0a); };
  const pair = (a: string, b: string) => { const right = ascii(b); const left = ascii(a).slice(0, cols - right.length - 1); line(left + ' '.repeat(cols - left.length - right.length) + right); };
  out.push(0x1b, 0x61, 1, 0x1b, 0x45, 1); line(r.business); out.push(0x1b, 0x45, 0);
  [r.address, r.phone, r.gstin && `GSTIN ${r.gstin}`].filter(Boolean).forEach((x) => line(String(x).slice(0, cols)));
  out.push(0x1b, 0x61, 0); line(); line(r.number); line(r.date); line(r.customer); line('-'.repeat(cols));
  r.items.forEach((i) => pair(`${i.name} x ${i.qty}`, formatINR(i.total)));
  line('-'.repeat(cols)); out.push(0x1b, 0x45, 1); pair('TOTAL', formatINR(r.total)); out.push(0x1b, 0x45, 0); line(`Paid by ${r.method}`);
  out.push(0x1b, 0x61, 1); line(); line(r.footer || 'Thank you'); line(); line(); line();
  if (drawer && r.method === 'Cash') out.push(0x1b, 0x70, 0, 25, 250);
  out.push(0x1d, 0x56, 66, 0);
  return new Uint8Array(out);
}

/** Opens the browser's chooser. Must be called from a click. The browser remembers the choice for this site. */
export async function choosePrinter(kind: 'usb' | 'serial') {
  try {
    if (kind === 'usb') await nav().usb.requestDevice({ filters: [{ classCode: 7 }] });
    else await nav().serial.requestPort();
    return true;
  } catch (e: any) {
    if (e?.name === 'NotFoundError') return false; // chooser closed
    throw e;
  }
}
async function sendUsb(bytes: Uint8Array) {
  const devices = await nav().usb.getDevices();
  for (const d of devices) {
    for (const conf of d.configurations) for (const i of conf.interfaces) for (const alt of i.alternates) {
      const ep = alt.interfaceClass === 7 && alt.endpoints.find((x: any) => x.direction === 'out' && x.type === 'bulk');
      if (!ep) continue;
      try {
        await d.open();
        if (!d.configuration) await d.selectConfiguration(conf.configurationValue);
        await d.claimInterface(i.interfaceNumber);
        await d.transferOut(ep.endpointNumber, bytes);
        return;
      } catch {
        throw new Error('The USB printer is in use by this computer’s own printer driver. Choose “Normal print window” instead, or connect it as a serial printer.');
      } finally {
        await d.close().catch(() => {});
      }
    }
  }
  throw new Error('The USB printer was not found. Check the cable and choose it again in Devices.');
}
async function sendSerial(bytes: Uint8Array, baudRate: number) {
  const [port] = await nav().serial.getPorts();
  if (!port) throw new Error('The serial printer was not found. Choose it again in Devices.');
  await port.open({ baudRate });
  try {
    const w = port.writable.getWriter();
    await w.write(bytes);
    await w.close();
  } finally {
    await port.close().catch(() => {});
  }
}
export async function printReceipt(r: Receipt) {
  const d = getDevices();
  if (d.printer === 'usb') return sendUsb(escpos(r, d.paper, d.drawer));
  if (d.printer === 'serial') return sendSerial(escpos(r, d.paper, d.drawer), d.baud);
  return printWithSystem(r, d.paper);
}
