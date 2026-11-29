import {
  type ResumeUpload,
  type ResumeVersion,
  resumeContentSchema,
  type ResumeVersionSummary,
} from '@radar/shared';

import type {
  ResumeUpload as ResumeUploadRow,
  ResumeVersion as ResumeVersionRow,
} from '../generated/prisma/client';

export const UPLOAD_SELECT = {
  id: true,
  fileName: true,
  status: true,
  failureReason: true,
  createdAt: true,
  resumeVersion: { select: { id: true } },
} as const;

type UploadView = Pick<
  ResumeUploadRow,
  'id' | 'fileName' | 'status' | 'failureReason' | 'createdAt'
> & { resumeVersion: { id: string } | null };

export function toUpload(row: UploadView): ResumeUpload {
  return {
    id: row.id,
    fileName: row.fileName,
    status: row.status,
    failureReason: row.failureReason,
    resumeVersionId: row.resumeVersion?.id ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toVersionSummary(row: Omit<ResumeVersionRow, 'content'>): ResumeVersionSummary {
  return {
    id: row.id,
    version: row.version,
    kind: row.kind,
    status: row.status,
    parentId: row.parentId,
    jobId: row.jobId,
    confirmedAt: row.confirmedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toVersion(row: ResumeVersionRow): ResumeVersion {
  return { ...toVersionSummary(row), content: resumeContentSchema.parse(row.content) };
}
