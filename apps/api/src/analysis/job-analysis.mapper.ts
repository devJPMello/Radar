import type { JobAnalysis } from '@radar/shared';

import type { JobAnalysis as JobAnalysisRow } from '../generated/prisma/client';

export function toAnalysisDto(row: JobAnalysisRow): JobAnalysis {
  const hasSalary = row.salaryMin !== null || row.salaryMax !== null;
  return {
    realLevel: row.realLevel,
    titleLevel: row.titleLevel,
    minYearsExperience: row.minYearsExperience,
    stack: row.stack,
    requiredRequirements: row.requiredRequirements,
    niceToHaveRequirements: row.niceToHaveRequirements,
    contractType: row.contractType,
    workModel: row.workModel,
    salary: hasSalary
      ? {
          min: row.salaryMin,
          max: row.salaryMax,
          currency: row.salaryCurrency,
          period: row.salaryPeriod,
        }
      : null,
    requiresEnglish: row.requiresEnglish,
    summary: row.summary,
  };
}

/** Colunas da tabela a partir do formato usado na aplicação. */
export function toAnalysisColumns({ salary, ...analysis }: JobAnalysis) {
  return {
    ...analysis,
    salaryMin: salary?.min ?? null,
    salaryMax: salary?.max ?? null,
    salaryCurrency: salary?.currency ?? null,
    salaryPeriod: salary?.period ?? null,
  };
}
