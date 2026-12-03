-- AlterTable
ALTER TABLE "see" ADD COLUMN "catholic_hierarchy_id" VARCHAR(20);

-- CreateIndex
CREATE UNIQUE INDEX "see_catholic_hierarchy_id_key" ON "see"("catholic_hierarchy_id");
