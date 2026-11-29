-- AlterTable
ALTER TABLE "job_postings" ADD COLUMN     "normalized" JSONB,
ADD COLUMN     "processed_hash" TEXT,
ADD COLUMN     "submitted_by_id" UUID;

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateIndex
CREATE INDEX "job_postings_url_idx" ON "job_postings"("url");

-- CreateIndex
CREATE INDEX "job_postings_submitted_by_id_idx" ON "job_postings"("submitted_by_id");

-- CreateIndex
CREATE INDEX "jobs_normalized_title_idx" ON "jobs"("normalized_title");

-- AddForeignKey
ALTER TABLE "job_postings" ADD CONSTRAINT "job_postings_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
