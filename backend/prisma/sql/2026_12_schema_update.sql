-- Schema update for the 2026-12 release. NOT applied automatically: review, take a backup, then run once:
--   npx prisma db execute --file prisma/sql/2026_12_schema_update.sql --schema prisma/schema.prisma
-- Safe to run again: every step checks whether it was already applied.
-- Hand-written in part: the generated diff would DROP the Payment.method column and lose its data.

BEGIN;

-- 1) Payment methods become configurable text labels (existing codes are converted, nothing is lost).
ALTER TABLE "Payment" ALTER COLUMN "method" DROP DEFAULT;

ALTER TABLE "Payment"
  ALTER COLUMN "method" TYPE TEXT
  USING (
    CASE "method"::text
      WHEN 'UPI' THEN 'UPI'
      WHEN 'BANK_TRANSFER' THEN 'Bank Transfer'
      WHEN 'CASH' THEN 'Cash'
      WHEN 'CARD' THEN 'Card'
      WHEN 'CHEQUE' THEN 'Cheque'
      WHEN 'OTHER' THEN 'Other'
      ELSE "method"::text
    END
  );

ALTER TABLE "Payment" ALTER COLUMN "method" SET DEFAULT 'Bank Transfer';

DROP TYPE IF EXISTS "PaymentMethod";

-- 2) Audit trail of successful create / update / delete requests.
CREATE TABLE IF NOT EXISTS "AuditEvent" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "userId" TEXT,
    "userName" TEXT,
    "method" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AuditEvent_businessId_createdAt_idx" ON "AuditEvent"("businessId", "createdAt");

ALTER TABLE "AuditEvent" DROP CONSTRAINT IF EXISTS "AuditEvent_businessId_fkey";
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3) Section 11 modules: integrations, alerts, campaigns, imports, assistant and GST fields (additive only).
-- AlterTable
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "pincode" TEXT,
ADD COLUMN IF NOT EXISTS "stateCode" TEXT;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "marketingOptIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "pincode" TEXT,
ADD COLUMN IF NOT EXISTS "stateCode" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "hsnCode" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "ewayBillNo" TEXT,
ADD COLUMN IF NOT EXISTS "irn" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "IntegrationSetting" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "secret" BOOLEAN NOT NULL DEFAULT false,
    "hint" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntegrationSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "AlertRule" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "channels" TEXT[] DEFAULT ARRAY['EMAIL']::TEXT[],
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "repeatDays" INTEGER NOT NULL DEFAULT 7,
    "whatsappTemplate" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "MessageLog" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "campaignId" TEXT,
    "kind" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "partyName" TEXT,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Campaign" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "audience" TEXT NOT NULL DEFAULT 'OPTED_IN',
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "whatsappTemplate" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ImportJob" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT,
    "created" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "KnowledgeDoc" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeDoc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "AiQuery" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiQuery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "IntegrationSetting_businessId_key_key" ON "IntegrationSetting"("businessId", "key");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "AlertRule_businessId_kind_key" ON "AlertRule"("businessId", "kind");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MessageLog_businessId_createdAt_idx" ON "MessageLog"("businessId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "MessageLog_businessId_dedupeKey_key" ON "MessageLog"("businessId", "dedupeKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Campaign_businessId_createdAt_idx" ON "Campaign"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Campaign_status_scheduledAt_idx" ON "Campaign"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ImportJob_businessId_createdAt_idx" ON "ImportJob"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "KnowledgeDoc_businessId_idx" ON "KnowledgeDoc"("businessId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AiQuery_businessId_createdAt_idx" ON "AiQuery"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AiQuery_userId_conversationId_createdAt_idx" ON "AiQuery"("userId", "conversationId", "createdAt");

-- AddForeignKey
ALTER TABLE "IntegrationSetting" DROP CONSTRAINT IF EXISTS "IntegrationSetting_businessId_fkey";
ALTER TABLE "IntegrationSetting" ADD CONSTRAINT "IntegrationSetting_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertRule" DROP CONSTRAINT IF EXISTS "AlertRule_businessId_fkey";
ALTER TABLE "AlertRule" ADD CONSTRAINT "AlertRule_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageLog" DROP CONSTRAINT IF EXISTS "MessageLog_businessId_fkey";
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" DROP CONSTRAINT IF EXISTS "Campaign_businessId_fkey";
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportJob" DROP CONSTRAINT IF EXISTS "ImportJob_businessId_fkey";
ALTER TABLE "ImportJob" ADD CONSTRAINT "ImportJob_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeDoc" DROP CONSTRAINT IF EXISTS "KnowledgeDoc_businessId_fkey";
ALTER TABLE "KnowledgeDoc" ADD CONSTRAINT "KnowledgeDoc_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiQuery" DROP CONSTRAINT IF EXISTS "AiQuery_businessId_fkey";
ALTER TABLE "AiQuery" ADD CONSTRAINT "AiQuery_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
