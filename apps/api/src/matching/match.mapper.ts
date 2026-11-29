import type { Match } from '@radar/shared';

import type { Match as MatchRow } from '../generated/prisma/client';

export function toMatchDto(row: MatchRow): Match {
  return {
    score: row.score,
    stackScore: row.stackScore,
    levelScore: row.levelScore,
    similarityScore: row.similarityScore,
    salaryScore: row.salaryScore,
    matchedSkills: row.matchedSkills,
    missingSkills: row.missingSkills,
    isEligible: row.isEligible,
    exclusionReasons: row.exclusionReasons,
    computedAt: row.computedAt.toISOString(),
  };
}
