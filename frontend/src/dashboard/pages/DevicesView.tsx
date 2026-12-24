import React, { useEffect, useRef, useState } from 'react';
import { Field, useAction, View } from '../components/ViewKit';
import { choosePrinter, printReceipt, saveDevices, supports, useBarcodeListener, useDevices } from '../utils/devices';
import type { Business, ModuleId } from '../types';

export function DevicesView({ isLive, business, onOpenModule }: { isLive: boolean; business: Business; onOpenModule: (m: ModuleId) => void }) {
  const d = useDevices();
  const { note, setNote, busy, run } = useAction();
  const [cameras, setCameras] = useState<{ id: string; label: string }[] | null>(null);
  const [preview, setPreview] = useState(false);
  const [testing, setTesting] = useState(false);
  const [scanned, setScanned] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => stop, []);

  const startCamera = (id: string) => run('camera', async () => {
    stop();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot use a camera here. Open Bizora over https.');
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } } });
    } catch (e: any) {
      throw new Error(e?.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it for this site in your browser settings, then try again.' : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'That camera is not connected.' : 'The camera could not start. Another app may be using it.');
    }
    // Camera names are only available once permission has been given.
    const list = (await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === 'videoinput');
    setCameras(list.map((x, i) => ({ id: x.deviceId, label: x.label || `Camera ${i + 1}` })));
    saveDevices({ cameraId: id || stream.current.getVideoTracks()[0]?.getSettings().deviceId || '' });
    setPreview(true);
    setTimeout(() => { if (video.current) video.current.srcObject = stream.current; });
  });
  useBarcodeListener(testing, (code) => { setScanned(code); setTesting(false); saveDevices({ scanner: true }); setNote({ tone: 'ok', text: 'Scanner works. You can now scan from any screen.' }); });

  const sample = () => printReceipt({ business: business.name, address: business.address, phone: business.phone, gstin: business.gstin, number: 'TEST RECEIPT', date: new Date().toLocaleString('en-IN'), customer: 'Not a sale', items: [{ name: 'Test item', qty: 2, total: 118 }], total: 118, method: 'Cash', footer: 'Printer is working' });
  const pick = (kind: 'usb' | 'serial') => run('printer', async () => {
    if (!supports[kind]()) throw new Error(`This browser cannot reach a ${kind === 'usb' ? 'USB' : 'serial'} printer directly. Use Chrome or Edge on a computer, or choose the normal print window.`);
    if (await choosePrinter(kind)) saveDevices({ printer: kind });
  });
  const badge = (on: boolean) => <span className={`erp-badge ${on ? 'erp-badge--ok' : 'erp-badge--muted'}`}>{on ? 'Set up' : 'Not set up'}</span>;

  return (
    <View title="Devices" intro="Equipment connected to this computer or phone. Set it up once on each device that uses it." isLive={isLive} note={note}>
      <div className="x-cols">
        <section className="erp-card x-stack">
          <div className="erp-card__head"><div><h2>Camera</h2><p>Scan barcodes with a phone, laptop or USB camera.</p></div>{badge(Boolean(d.cameraId))}</div>
          {preview && <div className="scan__cam"><video ref={video} autoPlay muted playsInline aria-label="Camera preview" /></div>}
          {cameras && <Field label="Camera to use"><select className="erp-input" value={d.cameraId} onChange={(e) => startCamera(e.target.value)}>{cameras.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field>}
          {d.cameraId && <label className="x-switch"><input type="checkbox" checked={d.cameraAuto} onChange={(e) => saveDevices({ cameraAuto: e.target.checked })} />Turn on the camera when Scan & sell opens</label>}
          <div className="x-row">
            {preview ? <button type="button" className="erp-btn" onClick={() => { stop(); setPreview(false); }}>Stop preview</button> : <button type="button" className="erp-btn erp-btn--primary" disabled={busy === 'camera'} onClick={() => startCamera(d.cameraId)}>{busy === 'camera' ? 'Starting…' : d.cameraId ? 'Test camera' : 'Connect camera'}</button>}
            {d.cameraId && <button type="button" className="erp-btn" onClick={() => { stop(); setPreview(false); setCameras(null); saveDevices({ cameraId: '', cameraAuto: false }); }}>Forget</button>}
          </div>
        </section>

        <section className="erp-card x-stack">
          <div className="erp-card__head"><div><h2>Barcode scanner</h2><p>USB, or Bluetooth in keyboard (HID) mode.</p></div>{badge(d.scanner)}</div>
          <p className="x-hint">Plug in or pair the scanner first. Then start the test and scan any barcode.</p>
          <div className={`dev-test ${testing ? 'dev-test--on' : ''}`} role="status">{testing ? 'Scan a barcode now' : scanned ? <>Last scan: <strong>{scanned}</strong></> : d.scanner ? 'Ready. Scans from any screen open Scan & sell.' : 'Not tested yet'}</div>
          <div className="x-row">
            <button type="button" className="erp-btn erp-btn--primary" onClick={(e) => { e.currentTarget.blur(); setScanned(''); setTesting((t) => !t); }}>{testing ? 'Cancel test' : 'Test scanner'}</button>
            {d.scanner && <button type="button" className="erp-btn" onClick={() => { saveDevices({ scanner: false }); setScanned(''); }}>Turn off</button>}
          </div>
          {testing && <p className="x-hint">Nothing happening? The scanner must be set to send Enter after each code. Its manual has a barcode for this setting.</p>}
        </section>

        <section className="erp-card x-stack">
          <div className="erp-card__head"><div><h2>Receipt printer</h2><p>Prints a receipt after a counter sale.</p></div>{badge(d.printer !== 'none')}</div>
          <Field label="Print using"><select className="erp-input" value={d.printer} disabled={busy === 'printer'} onChange={(e) => { const v = e.target.value; if (v === 'usb' || v === 'serial') pick(v); else saveDevices({ printer: v as 'none' }); }}><option value="none">No printer</option><option value="system">Normal print window (any printer)</option><option value="usb">USB receipt printer, direct</option><option value="serial">Serial or Bluetooth receipt printer, direct</option></select></Field>
          {d.printer !== 'none' && (<>
            <Field label="Paper width"><select className="erp-input" value={d.paper} onChange={(e) => saveDevices({ paper: Number(e.target.value) as 80 })}><option value={80}>80 mm</option><option value={58}>58 mm</option></select></Field>
            {d.printer === 'serial' && <Field label="Speed (baud rate)" hint="Printed on the printer’s self-test page."><select className="erp-input" value={d.baud} onChange={(e) => saveDevices({ baud: Number(e.target.value) })}>{[9600, 19200, 38400, 57600, 115200].map((b) => <option key={b}>{b}</option>)}</select></Field>}
            <label className="x-switch"><input type="checkbox" checked={d.autoPrint} onChange={(e) => saveDevices({ autoPrint: e.target.checked })} />Print after every counter sale</label>
            {d.printer !== 'system' && <label className="x-switch"><input type="checkbox" checked={d.drawer} onChange={(e) => saveDevices({ drawer: e.target.checked })} />Open the cash drawer attached to the printer</label>}
            <div className="x-row"><button type="button" className="erp-btn erp-btn--primary" disabled={busy === 'print'} onClick={() => run('print', sample, d.printer === 'system' ? undefined : 'Test receipt sent.')}>Print a test receipt</button>{(d.printer === 'usb' || d.printer === 'serial') && <button type="button" className="erp-btn" onClick={() => pick(d.printer as 'usb')}>Choose a different printer</button>}</div>
          </>)}
          <p className="x-hint">Direct printing works in Chrome and Edge on a computer. Safari, Firefox and iPhones use the normal print window.</p>
        </section>
      </div>
      <div className="x-row"><button type="button" className="erp-btn" onClick={() => onOpenModule('scanner')}>Open Scan & sell</button></div>
    </View>
  );
}
