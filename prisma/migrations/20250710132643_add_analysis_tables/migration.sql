-- CreateTable
CREATE TABLE "Run" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "analysisStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "analysisUpdatedAt" DATETIME
);

-- CreateTable
CREATE TABLE "PsiResult" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "runId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "performanceScore" REAL,
    "speedIndex" REAL,
    "largestContentfulPaint" REAL,
    "cumulativeLayoutShift" REAL,
    "totalBlockingTime" REAL,
    "auditsJson" JSONB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PsiResult_runId_fkey" FOREIGN KEY ("runId") REFERENCES "Run" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ClsCulprit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "runId" INTEGER NOT NULL,
    "snippet" TEXT NOT NULL,
    "normalizedSnippet" TEXT NOT NULL,
    "occurrenceCount" INTEGER NOT NULL,
    "totalScore" REAL NOT NULL,
    "avgScore" REAL NOT NULL,
    "maxScore" REAL NOT NULL,
    "minScore" REAL NOT NULL,
    "affectedSites" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ClsCulprit_runId_fkey" FOREIGN KEY ("runId") REFERENCES "Run" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ThirdPartyScript" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "runId" INTEGER NOT NULL,
    "entity" TEXT NOT NULL,
    "scriptUrl" TEXT NOT NULL,
    "normalizedUrl" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "occurrenceCount" INTEGER NOT NULL,
    "totalBlockingTime" REAL NOT NULL,
    "avgBlockingTime" REAL NOT NULL,
    "maxBlockingTime" REAL NOT NULL,
    "totalTransferSize" INTEGER NOT NULL,
    "avgTransferSize" REAL NOT NULL,
    "totalMainThreadTime" REAL NOT NULL,
    "avgMainThreadTime" REAL NOT NULL,
    "affectedSites" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ThirdPartyScript_runId_fkey" FOREIGN KEY ("runId") REFERENCES "Run" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditInsight" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "runId" INTEGER NOT NULL,
    "auditId" TEXT NOT NULL,
    "auditTitle" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "passCount" INTEGER NOT NULL,
    "failCount" INTEGER NOT NULL,
    "passRate" REAL NOT NULL,
    "failureDetails" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AuditInsight_runId_fkey" FOREIGN KEY ("runId") REFERENCES "Run" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "PsiResult_runId_status_idx" ON "PsiResult"("runId", "status");

-- CreateIndex
CREATE INDEX "PsiResult_runId_url_idx" ON "PsiResult"("runId", "url");

-- CreateIndex
CREATE INDEX "ClsCulprit_runId_occurrenceCount_idx" ON "ClsCulprit"("runId", "occurrenceCount");

-- CreateIndex
CREATE INDEX "ClsCulprit_runId_avgScore_idx" ON "ClsCulprit"("runId", "avgScore");

-- CreateIndex
CREATE UNIQUE INDEX "ClsCulprit_runId_normalizedSnippet_key" ON "ClsCulprit"("runId", "normalizedSnippet");

-- CreateIndex
CREATE INDEX "ThirdPartyScript_runId_occurrenceCount_idx" ON "ThirdPartyScript"("runId", "occurrenceCount");

-- CreateIndex
CREATE INDEX "ThirdPartyScript_runId_avgBlockingTime_idx" ON "ThirdPartyScript"("runId", "avgBlockingTime");

-- CreateIndex
CREATE INDEX "ThirdPartyScript_runId_entity_idx" ON "ThirdPartyScript"("runId", "entity");

-- CreateIndex
CREATE UNIQUE INDEX "ThirdPartyScript_runId_normalizedUrl_key" ON "ThirdPartyScript"("runId", "normalizedUrl");

-- CreateIndex
CREATE INDEX "AuditInsight_runId_category_idx" ON "AuditInsight"("runId", "category");

-- CreateIndex
CREATE INDEX "AuditInsight_runId_passRate_idx" ON "AuditInsight"("runId", "passRate");

-- CreateIndex
CREATE UNIQUE INDEX "AuditInsight_runId_auditId_key" ON "AuditInsight"("runId", "auditId");
