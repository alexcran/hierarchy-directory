-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PARTIALLY_VERIFIED', 'VERIFIED');

-- CreateEnum
CREATE TYPE "EntityScope" AS ENUM ('COVERED', 'REFERENCE');

-- CreateEnum
-- APOSTOLIC_EXARCHATE is kept alongside APOSTOLIC_VICARIATE as its Eastern-rite
-- structural analog, since the admin See-type dropdowns already offered it.
CREATE TYPE "SeeType" AS ENUM (
  'DIOCESE',
  'ARCHDIOCESE',
  'EPARCHY',
  'ARCHEPARCHY',
  'APOSTOLIC_EXARCHATE',
  'MILITARY_ORDINARIATE',
  'PERSONAL_ORDINARIATE',
  'TERRITORIAL_PRELATURE',
  'APOSTOLIC_VICARIATE',
  'NUNCIATURE',
  'VATICAN_ENTITY',
  'TITULAR_SEE',
  'HOLY_SEE'
);

-- CreateEnum
CREATE TYPE "ReviewType" AS ENUM ('FIELD_DISCREPANCY', 'MISSING_DATA', 'RELATIONSHIP_DISCREPANCY', 'SUGGESTED_NEW_ENTITY', 'DATA_INTEGRITY');

-- CreateEnum
CREATE TYPE "ReviewEntityType" AS ENUM ('PERSON', 'SEE', 'ASSIGNMENT');

-- CreateEnum
CREATE TYPE "ReviewConfidence" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'DEFERRED');

-- AlterTable: person classification fields
-- Adding a column with a DEFAULT backfills every existing row in the same statement.
ALTER TABLE "person" ADD COLUMN "verification_status" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED';
ALTER TABLE "person" ADD COLUMN "scope" "EntityScope" NOT NULL DEFAULT 'COVERED';

-- AlterTable: see classification fields
ALTER TABLE "see" ADD COLUMN "verification_status" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED';
ALTER TABLE "see" ADD COLUMN "scope" "EntityScope" NOT NULL DEFAULT 'COVERED';

-- AlterTable: convert see.see_type from a free-text VARCHAR to the SeeType enum in place.
-- Existing live values are lowercase snake_case ('diocese', 'archdiocese', 'eparchy',
-- 'archeparchy'); the full CASE list below also covers string values referenced
-- elsewhere in the codebase (SeePicker.tsx, DioceseEditForm.tsx, seed scripts) that
-- don't currently exist in the live table, so the conversion is forward-safe.
-- Name-based special cases (Military Ordinariate, Personal Ordinariate) are handled
-- separately by scripts/backfill-see-type.ts, run after this migration.
ALTER TABLE "see" ALTER COLUMN "see_type" DROP DEFAULT;
ALTER TABLE "see" ALTER COLUMN "see_type" TYPE "SeeType" USING (
  CASE "see_type"
    WHEN 'diocese' THEN 'DIOCESE'
    WHEN 'archdiocese' THEN 'ARCHDIOCESE'
    WHEN 'eparchy' THEN 'EPARCHY'
    WHEN 'archeparchy' THEN 'ARCHEPARCHY'
    WHEN 'apostolic_exarchate' THEN 'APOSTOLIC_EXARCHATE'
    WHEN 'military_ordinariate' THEN 'MILITARY_ORDINARIATE'
    WHEN 'personal_ordinariate' THEN 'PERSONAL_ORDINARIATE'
    WHEN 'territorial_prelature' THEN 'TERRITORIAL_PRELATURE'
    WHEN 'apostolic_vicariate' THEN 'APOSTOLIC_VICARIATE'
    WHEN 'nunciature' THEN 'NUNCIATURE'
    WHEN 'vatican_entity' THEN 'VATICAN_ENTITY'
    WHEN 'titular_see' THEN 'TITULAR_SEE'
    WHEN 'holy_see' THEN 'HOLY_SEE'
    ELSE 'DIOCESE'
  END
)::"SeeType";
ALTER TABLE "see" ALTER COLUMN "see_type" SET DEFAULT 'DIOCESE';

-- CreateTable
CREATE TABLE "data_review" (
    "id" TEXT NOT NULL,
    "review_type" "ReviewType" NOT NULL,
    "entity_type" "ReviewEntityType" NOT NULL,
    "entity_id" TEXT,
    "field" VARCHAR(100),
    "current_value" TEXT,
    "suggested_value" TEXT,
    "suggested_data" JSONB,
    "source" VARCHAR(50) NOT NULL,
    "source_url" VARCHAR(500),
    "source_id" VARCHAR(100),
    "confidence" "ReviewConfidence" NOT NULL,
    "agent_notes" TEXT NOT NULL,
    "batch_id" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewer_notes" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_review_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_review_status_idx" ON "data_review"("status");

-- CreateIndex
CREATE INDEX "idx_data_review_entity" ON "data_review"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "idx_data_review_batch" ON "data_review"("batch_id");

-- CreateIndex
CREATE INDEX "data_review_confidence_idx" ON "data_review"("confidence");
