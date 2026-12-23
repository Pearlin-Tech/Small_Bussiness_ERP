/**
 * Pure TypeScript ISO/IEC 18004 QR Code SVG generator (Byte mode, EC Level L, Versions 1–8)
 * plus UPI helper utilities for PhonePe, Google Pay, Paytm, BHIM, and Amazon Pay.
 * Zero external network calls — merchant UPI IDs never leave the browser.
 */

const UPI_RE = /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9.\-_]{2,32}$/;

export function isValidUpiId(upiId: string): boolean {
  return UPI_RE.test(upiId.trim());
}

export function detectUpiProvider(upiId: string): string {
  const clean = upiId.trim();
  if (!clean.includes('@')) return '';
  const handle = (clean.split('@')[1] || '').toLowerCase();
  if (['ybl', 'ibl', 'axl'].includes(handle)) return 'PhonePe';
  if (handle.startsWith('ok')) return 'Google Pay';
  if (handle.includes('paytm') || handle.startsWith('pt')) return 'Paytm';
  if (handle === 'upi') return 'BHIM';
  if (handle === 'apl' || handle === 'yapl') return 'Amazon Pay';
  if (handle === 'fbl' || handle === 'jupiteraxis') return 'Jupiter / Federal';
  if (handle === 'naviaxis') return 'Navi';
  if (handle === 'icici') return 'iMobile / ICICI';
  if (handle === 'hdfcbank') return 'HDFC Bank';
  if (handle === 'sbi') return 'SBI YONO';
  return 'UPI';
}

export function buildUpiUri(opts: {
  upiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
  currency?: string;
}): string {
  const params = new URLSearchParams();
  params.set('pa', opts.upiId.trim());
  params.set('pn', opts.payeeName.trim() || 'Merchant');
  if (opts.amount !== undefined && opts.amount > 0) {
    params.set('am', opts.amount.toFixed(2));
  }
  params.set('cu', opts.currency || 'INR');
  if (opts.note) params.set('tn', opts.note.trim());
  return `upi://pay?${params.toString()}`;
}

// --- GF(256) Reed-Solomon math (primitive poly 0x11d) ---
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= poly[j] === 0 ? 0 : EXP[LOG[poly[j]] + i];
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen);
  const msg = new Uint8Array(data.length + ecLen);
  msg.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = msg[i];
    if (factor !== 0) {
      const logF = LOG[factor];
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gen[j] === 0 ? 0 : EXP[LOG[gen[j]] + logF];
      }
    }
  }
  return msg.slice(data.length);
}

// EC Level L specifications for Versions 1..8 (single or multi-block per ISO 18004)
interface VerSpec {
  ver: number;
  size: number;
  dataCap: number;
  ecPerBlock: number;
  blocks: [number, number][]; // [count, dataCodewords]
  align: number[];
}

const SPECS: VerSpec[] = [
  { ver: 1, size: 21, dataCap: 19, ecPerBlock: 7, blocks: [[1, 19]], align: [] },
  { ver: 2, size: 25, dataCap: 34, ecPerBlock: 10, blocks: [[1, 34]], align: [6, 18] },
  { ver: 3, size: 29, dataCap: 55, ecPerBlock: 15, blocks: [[1, 55]], align: [6, 22] },
  { ver: 4, size: 33, dataCap: 80, ecPerBlock: 20, blocks: [[1, 80]], align: [6, 26] },
  { ver: 5, size: 37, dataCap: 108, ecPerBlock: 26, blocks: [[1, 108]], align: [6, 30] },
  { ver: 6, size: 41, dataCap: 136, ecPerBlock: 18, blocks: [[2, 68]], align: [6, 34] },
  { ver: 7, size: 45, dataCap: 156, ecPerBlock: 20, blocks: [[2, 78]], align: [6, 22, 38] },
  { ver: 8, size: 49, dataCap: 194, ecPerBlock: 24, blocks: [[2, 97]], align: [6, 24, 42] },
  { ver: 9, size: 53, dataCap: 232, ecPerBlock: 30, blocks: [[2, 116]], align: [6, 26, 46] },
  { ver: 10, size: 57, dataCap: 274, ecPerBlock: 18, blocks: [[2, 68], [2, 69]], align: [6, 28, 50] },
];

function bchFormat(bits: number): number {
  let d = bits << 10;
  for (let i = 4; i >= 0; i--) {
    if (d & (1 << (i + 10))) d ^= 0x537 << i;
  }
  return ((bits << 10) | d) ^ 0x5412;
}

function bchVersion(ver: number): number {
  let d = ver << 12;
  for (let i = 5; i >= 0; i--) {
    if (d & (1 << (i + 12))) d ^= 0x1f25 << i;
  }
  return (ver << 12) | d;
}

function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  // 4-bit mode + 8-bit length (for ver<=9) or 16-bit (ver>=10)
  const spec =
    SPECS.find((s) => bytes.length + (s.ver >= 10 ? 3 : 2) <= s.dataCap) ||
    SPECS[SPECS.length - 1];
  const maxBytes = spec.dataCap - (spec.ver >= 10 ? 3 : 2);
  const payload = bytes.length > maxBytes ? bytes.slice(0, maxBytes) : bytes;

  // Build data bitstream
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, spec.ver >= 10 ? 16 : 8);
  for (const b of payload) pushBits(b, 8);
  const maxBits = spec.dataCap * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(spec.dataCap);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i * 8 + j];
    data[i] = byte;
  }
  let padToggle = 0;
  for (let i = bits.length / 8; i < spec.dataCap; i++) {
    data[i] = padToggle ? 0x11 : 0xec;
    padToggle ^= 1;
  }

  // Split blocks & compute RS EC codewords
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [count, len] of spec.blocks) {
    for (let c = 0; c < count; c++) {
      const blk = data.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, spec.ecPerBlock));
    }
  }

  // Interleave codewords
  const finalBits: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) {
        for (let b = 7; b >= 0; b--) finalBits.push((blk[i] >> b) & 1);
      }
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      for (let b = 7; b >= 0; b--) finalBits.push((blk[i] >> b) & 1);
    }
  }

  // Allocate matrix + function module mask
  const n = spec.size;
  const mod: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const func: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const setFunc = (r: number, c: number, v: boolean) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    mod[r][c] = v;
    func[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const filled =
          inBox &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, filled);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!func[6][i]) setFunc(6, i, i % 2 === 0);
    if (!func[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const a = spec.align;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === a.length - 1) || (i === a.length - 1 && j === 0)) continue;
      const cr = a[i];
      const cc = a[j];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const ad = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, ad !== 1);
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i < 9; i++) {
    if (!func[8][i]) setFunc(8, i, false);
    if (!func[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, n - 1 - i, false);
    setFunc(n - 1 - i, 8, false);
  }
  setFunc(n - 8, 8, true);

  // Version info (ver >= 7)
  if (spec.ver >= 7) {
    const vBits = bchVersion(spec.ver);
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >> i) & 1);
      const r = Math.floor(i / 3);
      const c = n - 11 + (i % 3);
      setFunc(r, c, bit);
      setFunc(c, r, bit);
    }
  }

  // Place data bits in zig-zag columns
  let bitIdx = 0;
  let upward = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!func[r][c]) {
          mod[r][c] = bitIdx < finalBits.length ? finalBits[bitIdx] === 1 : false;
          bitIdx++;
        }
      }
    }
    upward = !upward;
  }

  // Apply mask 0: (r + c) % 2 === 0 (safe, clean contrast)
  const maskId = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!func[r][c] && (r + c) % 2 === 0) {
        mod[r][c] = !mod[r][c];
      }
    }
  }

  // Write format info for EC Level L (01) + mask 0 (000)
  const fmt = bchFormat((0b01 << 3) | maskId);
  for (let i = 0; i <= 5; i++) mod[8][i] = Boolean((fmt >> i) & 1);
  mod[8][7] = Boolean((fmt >> 6) & 1);
  mod[8][8] = Boolean((fmt >> 7) & 1);
  mod[7][8] = Boolean((fmt >> 8) & 1);
  for (let i = 9; i < 15; i++) mod[14 - i][8] = Boolean((fmt >> i) & 1);

  for (let i = 0; i < 8; i++) mod[8][n - 1 - i] = Boolean((fmt >> i) & 1);
  for (let i = 0; i < 7; i++) mod[n - 7 + i][8] = Boolean((fmt >> (8 + i)) & 1);

  return mod;
}

export function generateQrSvgString(value: string, size = 140): string {
  const mat = encodeQrMatrix(value);
  const n = mat.length;
  const quiet = 3;
  const total = n + quiet * 2;
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c]) parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="UPI Payment QR"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${parts.join('')}" fill="#0f172a"/></svg>`;
}
