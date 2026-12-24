// Saves every table to one JSON file from a single consistent snapshot. Reads only.
//   node backup-db.mjs ../backups/name.json
import 'dotenv/config';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const out = process.argv[2];
if (!out || fs.existsSync(out)) throw new Error('Give a new file name for the backup.');
const db = new PrismaClient();
const data = await db.$transaction(async (tx) => {
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  const q = (sql) => tx.$queryRawUnsafe(sql);
  const names = (await q("SELECT tablename::text AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")).map((r) => r.t);
  const columns = await q("SELECT table_name::text, column_name::text, data_type::text, udt_name::text, is_nullable::text, column_default::text FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position");
  const constraints = await q("SELECT conrelid::regclass::text AS table_name, conname::text, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2");
  const indexes = await q("SELECT indexname::text, indexdef::text FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1");
  const enums = await q("SELECT t.typname::text AS name, string_agg(e.enumlabel::text, ',' ORDER BY e.enumsortorder) AS labels FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid GROUP BY 1 ORDER BY 1");
  const tables = {};
  for (const t of names) tables[t] = (await q(`SELECT to_jsonb(x)::text AS r FROM "${t.replaceAll('"', '""')}" x`)).map((r) => JSON.parse(r.r));
  return { takenAt: new Date().toISOString(), schema: { columns, constraints, indexes, enums }, tables };
}, { isolationLevel: 'RepeatableRead', timeout: 120_000, maxWait: 20_000 });
await db.$disconnect();
const text = JSON.stringify(data);
fs.writeFileSync(out, text, { mode: 0o600, flag: 'wx' });
const back = JSON.parse(fs.readFileSync(out, 'utf8'));
console.log(`saved ${(text.length / 1024).toFixed(0)} KB, sha256 ${crypto.createHash('sha256').update(text).digest('hex').slice(0, 16)}`);
for (const [t, rows] of Object.entries(back.tables)) console.log(`${t}: ${rows.length}`);
