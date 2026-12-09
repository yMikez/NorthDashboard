-- Login com 2FA obrigatório (app autenticador), convite/redefinição por
-- e-mail e trilha de auditoria do acesso. docs/specs/login-2fa-convites.md

ALTER TABLE "User"
  ADD COLUMN "lastLoginIp" TEXT,
  ADD COLUMN "totpSecret" TEXT,
  ADD COLUMN "totpEnabledAt" TIMESTAMP(3),
  ADD COLUMN "totpLastCounter" INTEGER,
  ADD COLUMN "recoveryCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lockedUntil" TIMESTAMP(3),
  ADD COLUMN "passwordChangedAt" TIMESTAMP(3),
  ADD COLUMN "invitedAt" TIMESTAMP(3),
  ADD COLUMN "inviteAcceptedAt" TIMESTAMP(3);

-- Sessões antigas ficam sem mfaAt e deixam de valer: todo mundo entra de
-- novo e cadastra o app autenticador.
ALTER TABLE "Session" ADD COLUMN "mfaAt" TIMESTAMP(3);

CREATE TABLE "AuthToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "data" JSONB,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AuthToken_tokenHash_key" ON "AuthToken"("tokenHash");
CREATE INDEX "AuthToken_userId_purpose_idx" ON "AuthToken"("userId", "purpose");
CREATE INDEX "AuthToken_expiresAt_idx" ON "AuthToken"("expiresAt");
ALTER TABLE "AuthToken" ADD CONSTRAINT "AuthToken_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AuthAuditLog" (
  "id" TEXT NOT NULL,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "action" TEXT NOT NULL,
  "actorId" TEXT,
  "actorEmail" TEXT,
  "targetId" TEXT,
  "targetEmail" TEXT,
  "ip" TEXT,
  "userAgent" TEXT,
  "details" JSONB,
  CONSTRAINT "AuthAuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuthAuditLog_at_idx" ON "AuthAuditLog"("at");
CREATE INDEX "AuthAuditLog_targetId_at_idx" ON "AuthAuditLog"("targetId", "at");
CREATE INDEX "AuthAuditLog_actorId_at_idx" ON "AuthAuditLog"("actorId", "at");
CREATE INDEX "AuthAuditLog_action_at_idx" ON "AuthAuditLog"("action", "at");
