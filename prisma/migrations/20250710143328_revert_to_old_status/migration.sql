/*
  Warnings:

  - You are about to drop the `AuditInsight` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ClsCulprit` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ThirdPartyScript` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the column `analysisStatus` on the `Run` table. All the data in the column will be lost.
  - You are about to drop the column `analysisUpdatedAt` on the `Run` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "AuditInsight_runId_auditId_key";

-- DropIndex
DROP INDEX "AuditInsight_runId_passRate_idx";

-- DropIndex
DROP INDEX "AuditInsight_runId_category_idx";

-- DropIndex
DROP INDEX "ClsCulprit_runId_normalizedSnippet_key";

-- DropIndex
DROP INDEX "ClsCulprit_runId_avgScore_idx";

-- DropIndex
DROP INDEX "ClsCulprit_runId_occurrenceCount_idx";

-- DropIndex
DROP INDEX "PsiResult_runId_url_idx";

-- DropIndex
DROP INDEX "PsiResult_runId_status_idx";

-- DropIndex
DROP INDEX "ThirdPartyScript_runId_normalizedUrl_key";

-- DropIndex
DROP INDEX "ThirdPartyScript_runId_entity_idx";

-- DropIndex
DROP INDEX "ThirdPartyScript_runId_avgBlockingTime_idx";

-- DropIndex
DROP INDEX "ThirdPartyScript_runId_occurrenceCount_idx";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "AuditInsight";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ClsCulprit";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ThirdPartyScript";
PRAGMA foreign_keys=on;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Run" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'RUNNING'
);
INSERT INTO "new_Run" ("createdAt", "id", "status") SELECT "createdAt", "id", "status" FROM "Run";
DROP TABLE "Run";
ALTER TABLE "new_Run" RENAME TO "Run";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
