-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- pgvector precisa existir antes das colunas do tipo vector.
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "SeniorityLevel" AS ENUM ('INTERN', 'JUNIOR', 'MID', 'SENIOR');

-- CreateEnum
CREATE TYPE "WorkModel" AS ENUM ('REMOTE', 'HYBRID', 'ONSITE');

-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('CLT', 'PJ', 'INTERNSHIP');

-- CreateEnum
CREATE TYPE "SalaryPeriod" AS ENUM ('HOUR', 'MONTH', 'YEAR');

-- CreateEnum
CREATE TYPE "ApplicationStage" AS ENUM ('SAVED', 'APPLIED', 'INTERVIEW', 'TECHNICAL_TEST', 'OFFER', 'CLOSED');

-- CreateEnum
CREATE TYPE "ClosedReason" AS ENUM ('ACCEPTED', 'REJECTED', 'WITHDRAWN', 'NO_RESPONSE');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "SourceType" AS ENUM ('GITHUB_ISSUES', 'REMOTIVE', 'MANUAL');

-- CreateEnum
CREATE TYPE "IngestionStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "AiTaskStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ResumeKind" AS ENUM ('BASE', 'TAILORED');

-- CreateEnum
CREATE TYPE "ResumeStatus" AS ENUM ('DRAFT', 'CONFIRMED');

-- CreateEnum
CREATE TYPE "TailoringStatus" AS ENUM ('PENDING', 'READY', 'SAVED', 'FAILED');

-- CreateEnum
CREATE TYPE "SuggestionDecision" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ResumeSection" AS ENUM ('SUMMARY', 'EXPERIENCE', 'PROJECTS', 'SKILLS');

-- CreateEnum
CREATE TYPE "ExclusionReason" AS ENUM ('ENGLISH_REQUIRED', 'LEVEL_MISMATCH', 'WORK_MODEL_MISMATCH', 'CONTRACT_MISMATCH', 'SALARY_BELOW_MINIMUM');

-- CreateEnum
CREATE TYPE "AiOperation" AS ENUM ('RESUME_EXTRACTION', 'JOB_EXTRACTION', 'EMBEDDING', 'RESUME_ANALYSIS', 'RESUME_TAILORING', 'COVER_LETTER');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profiles" (
    "user_id" UUID NOT NULL,
    "stack" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "levels" "SeniorityLevel"[] DEFAULT ARRAY[]::"SeniorityLevel"[],
    "work_models" "WorkModel"[] DEFAULT ARRAY[]::"WorkModel"[],
    "contract_types" "ContractType"[] DEFAULT ARRAY[]::"ContractType"[],
    "accepts_english" BOOLEAN NOT NULL DEFAULT false,
    "min_salary" INTEGER,
    "embedding" vector(1536),
    "embedding_model" TEXT,
    "embedding_input_hash" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "resume_uploads" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "extracted_text" TEXT,
    "status" "AiTaskStatus" NOT NULL DEFAULT 'PENDING',
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "resume_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resume_versions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "ResumeKind" NOT NULL,
    "status" "ResumeStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "content_hash" TEXT NOT NULL,
    "parent_id" UUID,
    "job_id" UUID,
    "upload_id" UUID,
    "confirmed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "resume_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sources" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "SourceType" NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "cursor" JSONB,
    "last_success_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingestion_runs" (
    "id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "status" "IngestionStatus" NOT NULL DEFAULT 'RUNNING',
    "fetched_count" INTEGER NOT NULL DEFAULT 0,
    "created_count" INTEGER NOT NULL DEFAULT 0,
    "updated_count" INTEGER NOT NULL DEFAULT 0,
    "duplicate_count" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "ingestion_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_postings" (
    "id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "job_id" UUID,
    "external_id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "raw_payload" JSONB NOT NULL,
    "content_hash" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ(3),
    "first_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "job_postings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "normalized_title" TEXT NOT NULL,
    "company" TEXT,
    "normalized_company" TEXT,
    "description" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "location" TEXT,
    "content_hash" TEXT NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT true,
    "published_at" TIMESTAMPTZ(3) NOT NULL,
    "closed_at" TIMESTAMPTZ(3),
    "extraction_status" "AiTaskStatus" NOT NULL DEFAULT 'PENDING',
    "extraction_failed_hash" TEXT,
    "embedding" vector(1536),
    "embedding_model" TEXT,
    "embedding_input_hash" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_submissions" (
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_submissions_pkey" PRIMARY KEY ("user_id","job_id")
);

-- CreateTable
CREATE TABLE "job_analyses" (
    "job_id" UUID NOT NULL,
    "content_hash" TEXT NOT NULL,
    "real_level" "SeniorityLevel",
    "title_level" "SeniorityLevel",
    "min_years_experience" INTEGER,
    "stack" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "required_requirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "nice_to_have_requirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "contract_type" "ContractType",
    "work_model" "WorkModel",
    "salary_min" INTEGER,
    "salary_max" INTEGER,
    "salary_currency" CHAR(3),
    "salary_period" "SalaryPeriod",
    "requires_english" BOOLEAN,
    "summary" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "job_analyses_pkey" PRIMARY KEY ("job_id")
);

-- CreateTable
CREATE TABLE "matches" (
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "score" SMALLINT NOT NULL,
    "stack_score" SMALLINT,
    "level_score" SMALLINT,
    "similarity_score" SMALLINT,
    "salary_score" SMALLINT,
    "matched_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missing_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_eligible" BOOLEAN NOT NULL,
    "exclusion_reasons" "ExclusionReason"[] DEFAULT ARRAY[]::"ExclusionReason"[],
    "scoring_version" TEXT NOT NULL,
    "dismissed_at" TIMESTAMPTZ(3),
    "computed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("user_id","job_id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "resume_version_id" UUID,
    "stage" "ApplicationStage" NOT NULL DEFAULT 'SAVED',
    "position" INTEGER NOT NULL,
    "notes" TEXT,
    "recruiter_name" TEXT,
    "recruiter_contact" TEXT,
    "applied_at" TIMESTAMPTZ(3),
    "next_step_at" TIMESTAMPTZ(3),
    "stage_changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_reason" "ClosedReason",
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_events" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "from_stage" "ApplicationStage",
    "to_stage" "ApplicationStage" NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resume_analyses" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "resume_version_id" UUID NOT NULL,
    "job_content_hash" TEXT NOT NULL,
    "status" "AiTaskStatus" NOT NULL DEFAULT 'PENDING',
    "score" SMALLINT,
    "result" JSONB,
    "failure_reason" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "prompt_version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "resume_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resume_tailorings" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "base_version_id" UUID NOT NULL,
    "result_version_id" UUID,
    "job_content_hash" TEXT NOT NULL,
    "status" "TailoringStatus" NOT NULL DEFAULT 'PENDING',
    "failure_reason" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "prompt_version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "resume_tailorings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tailoring_suggestions" (
    "id" UUID NOT NULL,
    "tailoring_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "section" "ResumeSection" NOT NULL,
    "target_path" TEXT NOT NULL,
    "original_value" JSONB,
    "suggested_value" JSONB NOT NULL,
    "edited_value" JSONB,
    "rationale" TEXT,
    "violations" JSONB NOT NULL DEFAULT '[]',
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "decision" "SuggestionDecision" NOT NULL DEFAULT 'PENDING',
    "decided_at" TIMESTAMPTZ(3),

    CONSTRAINT "tailoring_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cover_letters" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "resume_version_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "violations" JSONB NOT NULL DEFAULT '[]',
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cover_letters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "operation" "AiOperation" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "succeeded" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "resume_uploads_user_id_created_at_idx" ON "resume_uploads"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "resume_uploads_id_user_id_key" ON "resume_uploads"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "resume_versions_upload_id_key" ON "resume_versions"("upload_id");

-- CreateIndex
CREATE INDEX "resume_versions_user_id_kind_status_idx" ON "resume_versions"("user_id", "kind", "status");

-- CreateIndex
CREATE INDEX "resume_versions_job_id_idx" ON "resume_versions"("job_id");

-- CreateIndex
CREATE UNIQUE INDEX "resume_versions_user_id_version_key" ON "resume_versions"("user_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "resume_versions_upload_id_user_id_key" ON "resume_versions"("upload_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "resume_versions_id_user_id_key" ON "resume_versions"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "sources_key_key" ON "sources"("key");

-- CreateIndex
CREATE INDEX "ingestion_runs_source_id_started_at_idx" ON "ingestion_runs"("source_id", "started_at" DESC);

-- CreateIndex
CREATE INDEX "job_postings_job_id_idx" ON "job_postings"("job_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_postings_source_id_external_id_key" ON "job_postings"("source_id", "external_id");

-- CreateIndex
CREATE INDEX "jobs_normalized_company_normalized_title_idx" ON "jobs"("normalized_company", "normalized_title");

-- CreateIndex
CREATE INDEX "jobs_published_at_idx" ON "jobs"("published_at" DESC);

-- CreateIndex
CREATE INDEX "jobs_extraction_status_idx" ON "jobs"("extraction_status");

-- CreateIndex
CREATE INDEX "job_submissions_job_id_idx" ON "job_submissions"("job_id");

-- CreateIndex
CREATE INDEX "job_analyses_stack_idx" ON "job_analyses" USING GIN ("stack");

-- CreateIndex
CREATE INDEX "matches_user_id_is_eligible_score_idx" ON "matches"("user_id", "is_eligible", "score" DESC);

-- CreateIndex
CREATE INDEX "matches_job_id_idx" ON "matches"("job_id");

-- CreateIndex
CREATE INDEX "applications_user_id_stage_position_idx" ON "applications"("user_id", "stage", "position");

-- CreateIndex
CREATE INDEX "applications_job_id_idx" ON "applications"("job_id");

-- CreateIndex
CREATE UNIQUE INDEX "applications_user_id_job_id_key" ON "applications"("user_id", "job_id");

-- CreateIndex
CREATE INDEX "application_events_application_id_occurred_at_idx" ON "application_events"("application_id", "occurred_at");

-- CreateIndex
CREATE INDEX "resume_analyses_user_id_job_id_idx" ON "resume_analyses"("user_id", "job_id");

-- CreateIndex
CREATE UNIQUE INDEX "resume_analyses_resume_version_id_job_id_job_content_hash_key" ON "resume_analyses"("resume_version_id", "job_id", "job_content_hash");

-- CreateIndex
CREATE UNIQUE INDEX "resume_tailorings_result_version_id_key" ON "resume_tailorings"("result_version_id");

-- CreateIndex
CREATE INDEX "resume_tailorings_user_id_job_id_idx" ON "resume_tailorings"("user_id", "job_id");

-- CreateIndex
CREATE UNIQUE INDEX "resume_tailorings_result_version_id_user_id_key" ON "resume_tailorings"("result_version_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tailoring_suggestions_tailoring_id_position_key" ON "tailoring_suggestions"("tailoring_id", "position");

-- CreateIndex
CREATE INDEX "cover_letters_user_id_job_id_idx" ON "cover_letters"("user_id", "job_id");

-- CreateIndex
CREATE INDEX "ai_usage_created_at_idx" ON "ai_usage"("created_at");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_uploads" ADD CONSTRAINT "resume_uploads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_versions" ADD CONSTRAINT "resume_versions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_versions" ADD CONSTRAINT "resume_versions_parent_id_user_id_fkey" FOREIGN KEY ("parent_id", "user_id") REFERENCES "resume_versions"("id", "user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_versions" ADD CONSTRAINT "resume_versions_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_versions" ADD CONSTRAINT "resume_versions_upload_id_user_id_fkey" FOREIGN KEY ("upload_id", "user_id") REFERENCES "resume_uploads"("id", "user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingestion_runs" ADD CONSTRAINT "ingestion_runs_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_postings" ADD CONSTRAINT "job_postings_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_postings" ADD CONSTRAINT "job_postings_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_submissions" ADD CONSTRAINT "job_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_submissions" ADD CONSTRAINT "job_submissions_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_analyses" ADD CONSTRAINT "job_analyses_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_resume_version_id_user_id_fkey" FOREIGN KEY ("resume_version_id", "user_id") REFERENCES "resume_versions"("id", "user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_events" ADD CONSTRAINT "application_events_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_analyses" ADD CONSTRAINT "resume_analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_analyses" ADD CONSTRAINT "resume_analyses_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_analyses" ADD CONSTRAINT "resume_analyses_resume_version_id_user_id_fkey" FOREIGN KEY ("resume_version_id", "user_id") REFERENCES "resume_versions"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_tailorings" ADD CONSTRAINT "resume_tailorings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_tailorings" ADD CONSTRAINT "resume_tailorings_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_tailorings" ADD CONSTRAINT "resume_tailorings_base_version_id_user_id_fkey" FOREIGN KEY ("base_version_id", "user_id") REFERENCES "resume_versions"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resume_tailorings" ADD CONSTRAINT "resume_tailorings_result_version_id_user_id_fkey" FOREIGN KEY ("result_version_id", "user_id") REFERENCES "resume_versions"("id", "user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tailoring_suggestions" ADD CONSTRAINT "tailoring_suggestions_tailoring_id_fkey" FOREIGN KEY ("tailoring_id") REFERENCES "resume_tailorings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cover_letters" ADD CONSTRAINT "cover_letters_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cover_letters" ADD CONSTRAINT "cover_letters_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cover_letters" ADD CONSTRAINT "cover_letters_resume_version_id_user_id_fkey" FOREIGN KEY ("resume_version_id", "user_id") REFERENCES "resume_versions"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ═══════════════════════════════════════════════════════════════════════════════
-- Escrito à mão: o Prisma não expressa índices HNSW nem constraints CHECK.
-- ═══════════════════════════════════════════════════════════════════════════════

-- Busca por similaridade de cosseno
CREATE INDEX "jobs_embedding_hnsw_idx" ON "jobs" USING hnsw ("embedding" vector_cosine_ops);
CREATE INDEX "profiles_embedding_hnsw_idx" ON "profiles" USING hnsw ("embedding" vector_cosine_ops);

-- Conta e perfil
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_lowercase_check" CHECK ("email" = lower("email"));

ALTER TABLE "profiles"
  ADD CONSTRAINT "profiles_min_salary_check" CHECK ("min_salary" >= 0);

-- Versão ajustada sempre sabe de onde veio e para qual vaga
ALTER TABLE "resume_versions"
  ADD CONSTRAINT "resume_versions_kind_check" CHECK (
    ("kind" = 'BASE' AND "job_id" IS NULL)
    OR ("kind" = 'TAILORED' AND "job_id" IS NOT NULL AND "parent_id" IS NOT NULL)
  ),
  ADD CONSTRAINT "resume_versions_confirmation_check" CHECK (
    ("status" = 'CONFIRMED') = ("confirmed_at" IS NOT NULL)
  );

-- Vaga
ALTER TABLE "job_analyses"
  ADD CONSTRAINT "job_analyses_years_check" CHECK ("min_years_experience" >= 0),
  ADD CONSTRAINT "job_analyses_salary_check" CHECK (
    "salary_min" >= 0 AND "salary_max" >= 0 AND "salary_min" <= "salary_max"
  );

-- Compatibilidade
ALTER TABLE "matches"
  ADD CONSTRAINT "matches_score_check" CHECK (
    "score" BETWEEN 0 AND 100
    AND "stack_score" BETWEEN 0 AND 100
    AND "level_score" BETWEEN 0 AND 100
    AND "similarity_score" BETWEEN 0 AND 100
    AND "salary_score" BETWEEN 0 AND 100
  ),
  ADD CONSTRAINT "matches_eligibility_check" CHECK (
    "is_eligible" = (cardinality("exclusion_reasons") = 0)
  );

-- Candidaturas
ALTER TABLE "applications"
  ADD CONSTRAINT "applications_position_check" CHECK ("position" >= 0),
  ADD CONSTRAINT "applications_closed_reason_check" CHECK (
    "closed_reason" IS NULL OR "stage" = 'CLOSED'
  );

-- Análise e ajuste de currículo
ALTER TABLE "resume_analyses"
  ADD CONSTRAINT "resume_analyses_score_check" CHECK ("score" BETWEEN 0 AND 100),
  ADD CONSTRAINT "resume_analyses_completed_check" CHECK (
    "status" <> 'COMPLETED' OR ("score" IS NOT NULL AND "result" IS NOT NULL)
  );

-- Regra "nunca inventar": uma sugestão bloqueada jamais é aceita
ALTER TABLE "tailoring_suggestions"
  ADD CONSTRAINT "tailoring_suggestions_blocked_check" CHECK (
    NOT ("is_blocked" AND "decision" = 'ACCEPTED')
  );

-- Tokens
ALTER TABLE "ai_usage"
  ADD CONSTRAINT "ai_usage_tokens_check" CHECK ("input_tokens" >= 0 AND "output_tokens" >= 0);
