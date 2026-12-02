-- AlterTable
ALTER TABLE "person" ADD COLUMN "elevated_by_pope" VARCHAR(50);

-- CreateIndex
CREATE INDEX "idx_person_elevated_by_pope" ON "person"("elevated_by_pope");
