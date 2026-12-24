-- Email confirmation requests for protected actions. Safe to run more than once.
BEGIN;
CREATE TABLE IF NOT EXISTS "ConfirmationRequest" (
  "id" TEXT PRIMARY KEY,
  "businessId" TEXT NOT NULL REFERENCES "Business"("id") ON DELETE CASCADE,
  "action" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "requesterId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "confirmedById" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ConfirmationRequest_businessId_status_idx" ON "ConfirmationRequest" ("businessId", "status");
COMMIT;
