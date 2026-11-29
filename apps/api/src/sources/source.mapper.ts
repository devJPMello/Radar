import type { IngestionRun, Source } from '@radar/shared';

import type {
  IngestionRun as IngestionRunRow,
  Source as SourceRow,
} from '../generated/prisma/client';

export function toRun(row: IngestionRunRow): IngestionRun {
  return {
    id: row.id,
    status: row.status,
    fetchedCount: row.fetchedCount,
    createdCount: row.createdCount,
    updatedCount: row.updatedCount,
    duplicateCount: row.duplicateCount,
    errorMessage: row.errorMessage,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

export function toSource(
  row: SourceRow & { runs: IngestionRunRow[] },
  intervalHours: number | null,
): Source {
  const [lastRun] = row.runs;
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    type: row.type,
    enabled: row.enabled,
    intervalHours,
    lastSuccessAt: row.lastSuccessAt?.toISOString() ?? null,
    lastRun: lastRun ? toRun(lastRun) : null,
  };
}
