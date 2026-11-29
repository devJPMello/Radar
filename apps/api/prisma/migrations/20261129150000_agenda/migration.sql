-- CreateEnum
CREATE TYPE "AgendaEventKind" AS ENUM ('MEETING', 'INTERVIEW', 'TECHNICAL_TEST', 'DEADLINE', 'OTHER');

-- CreateTable
CREATE TABLE "agenda_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "application_id" UUID,
    "kind" "AgendaEventKind" NOT NULL,
    "title" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "start_time" VARCHAR(5),
    "end_time" VARCHAR(5),
    "location" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "agenda_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agenda_events_user_id_date_idx" ON "agenda_events"("user_id", "date");

-- CreateIndex
CREATE INDEX "agenda_events_application_id_idx" ON "agenda_events"("application_id");

-- AddForeignKey
ALTER TABLE "agenda_events" ADD CONSTRAINT "agenda_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agenda_events" ADD CONSTRAINT "agenda_events_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Horários no formato "HH:mm"; o término exige um início anterior a ele.
ALTER TABLE "agenda_events" ADD CONSTRAINT "agenda_events_time_format_check" CHECK (
    ("start_time" IS NULL OR "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') AND
    ("end_time" IS NULL OR "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);
ALTER TABLE "agenda_events" ADD CONSTRAINT "agenda_events_time_order_check" CHECK (
    "end_time" IS NULL OR ("start_time" IS NOT NULL AND "end_time" > "start_time")
);
