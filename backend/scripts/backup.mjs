// Daily backup of the whole database: one consistent read-only snapshot, compressed and encrypted.
//
//   node scripts/backup.mjs                    write a new backup to BACKUP_DIR (default ../backups)
//   node scripts/backup.mjs --verify <file>    decrypt and check a backup, printing the row count per table
//   node scripts/backup.mjs --prune            delete backups older than BACKUP_KEEP_DAYS (keeps the newest 7)
//
// Needs DATABASE_URL and BACKUP_KEY (any long random passphrase, kept separately from the database).
// File format: "BZB1" | salt (16) | iv (12) | auth tag (16) | AES-256-GCM ciphertext of gzip(JSON).
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Values pasted into a secrets box often carry quotes or spaces from a .env file; remove them.
const clean = (v) => String(v || '').trim().replace(/^(["'])(.*)\1$/, '$2').trim();
for (const name of ['DATABASE_URL', 'BACKUP_KEY']) {
  if (process.env[name] !== undefined) process.env[name] = clean(process.env[name]);
}

const MAGIC = Buffer.from('BZB1');
const KEEP_DAYS = Number(process.env.BACKUP_KEEP_DAYS) || 30;
const KEEP_MIN = 7;
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(process.env.BACKUP_DIR || path.join(here, '..', '..', 'backups'));

function keyFor(salt) {
  const pass = process.env.BACKUP_KEY;
  if (!pass || pass.length < 24) throw new Error('Set BACKUP_KEY to a passphrase of at least 24 characters.');
  return crypto.scryptSync(pass, salt, 32, { N: 16384, r: 8, p: 1 });
}

function encrypt(plain) {
  const salt = crypto.randomBytes(16); const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(salt), iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]);
}

function decrypt(file) {
  const buf = fs.readFileSync(file);
  if (!buf.subarray(0, 4).equals(MAGIC)) throw new Error('Not a Bizora backup file.');
  const salt = buf.subarray(4, 20); const iv = buf.subarray(20, 32); const tag = buf.subarray(32, 48);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFor(salt), iv);
  decipher.setAuthTag(tag);
  return zlib.gunzipSync(Buffer.concat([decipher.update(buf.subarray(48)), decipher.final()]));
}

async function snapshot() {
  const { PrismaClient } = await import('@prisma/client');
  const db = new PrismaClient();
  try {
    return await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      const q = (sql) => tx.$queryRawUnsafe(sql);
      const names = (await q("SELECT tablename::text AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")).map((r) => r.t);
      const tables = {};
      for (const t of names) tables[t] = (await q(`SELECT to_jsonb(x)::text AS r FROM "${t.replaceAll('"', '""')}" x`)).map((r) => JSON.parse(r.r));
      return { takenAt: new Date().toISOString(), tables };
    }, { isolationLevel: 'RepeatableRead', timeout: 120_000, maxWait: 20_000 });
  } finally {
    await db.$disconnect();
  }
}

function rowCounts(data) {
  return Object.fromEntries(Object.entries(data.tables).map(([t, rows]) => [t, rows.length]));
}

/** Stops with a plain explanation before the database is touched. */
function checkSettings() {
  if (!/^(postgres|postgresql|prisma|prisma\+postgres):\/\//.test(process.env.DATABASE_URL || '')) {
    throw new Error('DATABASE_URL is missing or is not a database address (it must start with postgres:// or postgresql://).');
  }
  if ((process.env.BACKUP_KEY || '').length < 24) throw new Error('Set BACKUP_KEY to a passphrase of at least 24 characters.');
}

async function create() {
  checkSettings();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const data = await snapshot();
  const plain = zlib.gzipSync(Buffer.from(JSON.stringify(data)));
  const enc = encrypt(plain);
  const stamp = data.takenAt.replace(/[:.]/g, '-');
  const file = path.join(dir, `bizora-${stamp}.bzb`);
  fs.writeFileSync(file, enc, { mode: 0o600, flag: 'wx' });
  // Check the file we just wrote can be read back, before anyone relies on it.
  const back = JSON.parse(decrypt(file).toString('utf8'));
  const counts = rowCounts(back);
  const sha = crypto.createHash('sha256').update(enc).digest('hex');
  fs.writeFileSync(`${file}.json`, JSON.stringify({ file: path.basename(file), takenAt: data.takenAt, bytes: enc.length, sha256: sha, rows: counts }, null, 2), { mode: 0o600 });
  console.log(`backup written: ${path.basename(file)} (${(enc.length / 1024).toFixed(0)} KB, sha256 ${sha.slice(0, 16)})`);
  for (const [t, n] of Object.entries(counts)) console.log(`  ${t}: ${n}`);
  return file;
}

function prune() {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.bzb')).map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
  const cutoff = Date.now() - KEEP_DAYS * 86_400_000;
  let removed = 0;
  files.forEach((x, i) => {
    if (i < KEEP_MIN || x.t >= cutoff) return;
    for (const f of [x.f, `${x.f}.json`]) fs.rmSync(path.join(dir, f), { force: true });
    removed += 1;
  });
  console.log(`kept ${files.length - removed} backups, removed ${removed} older than ${KEEP_DAYS} days`);
}

function verify(file) {
  const data = JSON.parse(decrypt(file).toString('utf8'));
  const counts = rowCounts(data);
  console.log(`verified ${path.basename(file)}: taken ${data.takenAt}`);
  for (const [t, n] of Object.entries(counts)) console.log(`  ${t}: ${n}`);
}

const [mode, arg] = process.argv.slice(2);
try {
  if (mode === '--verify') verify(arg);
  else if (mode === '--prune') prune();
  else { await create(); prune(); }
} catch (err) {
  console.error(`backup failed: ${err.message}`);
  process.exit(1);
}
