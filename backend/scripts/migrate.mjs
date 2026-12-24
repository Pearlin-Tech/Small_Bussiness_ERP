// Applies the hand-written SQL migrations in prisma/sql once each, in order, and records them in SchemaMigration.
// Runs during deploy builds. Without DATABASE_URL it does nothing, so local installs are not blocked.
//   node scripts/migrate.mjs
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

// Add new migration files here, in the order they must run.
const MIGRATIONS = ['2026_12_confirmations.sql'];

if (!process.env.DATABASE_URL) {
  console.warn('[migrate] DATABASE_URL is not set; skipping database migrations.');
  process.exit(0);
}

const db = new PrismaClient();
try {
  await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "SchemaMigration" (
    "name" TEXT PRIMARY KEY,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const done = new Set((await db.$queryRawUnsafe('SELECT "name" FROM "SchemaMigration"')).map((r) => r.name));

  for (const file of MIGRATIONS) {
    if (done.has(file)) {
      console.log(`[migrate] already applied: ${file}`);
      continue;
    }
    console.log(`[migrate] applying: ${file}`);
    execFileSync('npx', ['prisma', 'db', 'execute', '--file', `prisma/sql/${file}`, '--schema', 'prisma/schema.prisma'], { stdio: 'inherit' });
    await db.$executeRawUnsafe('INSERT INTO "SchemaMigration" ("name") VALUES ($1)', file);
  }
  console.log('[migrate] database is up to date.');
} finally {
  await db.$disconnect();
}
