import {
  suggestionValueSchema,
  type TailoringSuggestion,
  type TailoringSummary,
  violationSchema,
} from '@radar/shared';

import type {
  ResumeAnalysis,
  ResumeTailoring,
  ResumeVersion,
  TailoringSuggestion as SuggestionRow,
} from '../../generated/prisma/client';
import { toVersionRef } from '../resume-context.service';

type VersionRow = Pick<ResumeVersion, 'id' | 'version' | 'kind'>;

export type TailoringRow = ResumeTailoring & {
  baseVersion: VersionRow;
  resultVersion: VersionRow | null;
};

export type ScoreRow = Pick<
  ResumeAnalysis,
  'resumeVersionId' | 'jobContentHash' | 'status' | 'score'
>;

const value = suggestionValueSchema.nullable();

export function toSuggestion(row: SuggestionRow): TailoringSuggestion {
  return {
    id: row.id,
    section: row.section,
    targetPath: row.targetPath,
    original: value.parse(row.originalValue),
    suggested: suggestionValueSchema.parse(row.suggestedValue),
    edited: value.parse(row.editedValue),
    rationale: row.rationale,
    violations: violationSchema.array().parse(row.violations),
    isBlocked: row.isBlocked,
    decision: row.decision,
  };
}

/** @param analyses As análises da vaga, das mais recentes às mais antigas. */
export function toSummary(row: TailoringRow, analyses: ScoreRow[]): TailoringSummary {
  const before = analyses.find(
    (a) => a.resumeVersionId === row.baseVersionId && a.jobContentHash === row.jobContentHash,
  );
  const after = analyses.find((a) => a.resumeVersionId === row.resultVersionId);

  return {
    id: row.id,
    status: row.status,
    failureReason: row.failureReason,
    baseVersion: toVersionRef(row.baseVersion),
    resultVersion: row.resultVersion && toVersionRef(row.resultVersion),
    scoreBefore: before?.status === 'COMPLETED' ? before.score : null,
    scoreAfter: after?.status === 'COMPLETED' ? after.score : null,
    afterStatus: after?.status ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
