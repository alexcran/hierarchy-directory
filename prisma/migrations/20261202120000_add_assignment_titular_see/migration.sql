-- AlterTable
ALTER TABLE "assignment" ADD COLUMN "titular_see" VARCHAR(200),
ADD COLUMN "titular_archbishop" BOOLEAN NOT NULL DEFAULT false;
