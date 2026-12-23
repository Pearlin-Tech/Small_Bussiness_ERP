# Bizora ERP — Database Backup & Restore Strategy

This document defines the MVP backup, recovery, and monitoring plan for Bizora's PostgreSQL database (Prisma Postgres / managed PostgreSQL).

## 1. Automated Backups & Retention
- **Managed provider snapshots:** Enable daily automated snapshots (minimum 7-day retention for MVP; 30-day retention before paying customers).
- **Pre-deployment backup:** Always take a manual logical dump before applying schema changes or destructive maintenance.
- **No destructive migrations:** Use additive `npx prisma db push` or reviewed SQL migrations only. Never run `prisma migrate reset` on staging or production.

## 2. Logical Backup Command (`pg_dump`)
Run from a secure environment with `DATABASE_URL` set (never commit dump files to git):

```bash
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges \
  --file="bizora-backup-$(date +%Y%m%d-%H%M%S).dump"
```

## 3. Restore Procedure (`pg_restore`)
Verify the dump into a **separate staging database first** before touching production:

```bash
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname="$TARGET_DATABASE_URL" bizora-backup-YYYYMMDD-HHMMSS.dump
```

After restoring:
1. Run `GET /api/health` and confirm `database.reachable: true`.
2. Sign in with an owner account and verify customer/supplier counts, invoice totals, stock quantities, and payment balances.

## 4. Health Monitoring & Performance Targets
- **Endpoint:** `GET /api/health` (returns HTTP `200` when DB responds to `SELECT 1`, `503` if unreachable; reports `latencyMs` and `uptimeSec` without exposing secrets).
- **Slow-request & error logging:** Express middleware logs any HTTP `5xx` or request exceeding `2000ms` to stderr/stdout for Vercel Runtime Logs.
- **Recommended external monitor:** Point an uptime check (e.g. Better Stack / UptimeRobot) at `https://<your-domain>/api/health` every 5 minutes.
- **Security reminder:** Rotate `DATABASE_URL` password and Firebase service-account private key prior to public production launch.
