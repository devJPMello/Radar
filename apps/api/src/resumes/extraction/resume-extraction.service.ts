import { Injectable } from '@nestjs/common';

import { AiService } from '../../ai/ai.service';
import { contentHash } from '../../common/hash';
import { PrismaService } from '../../prisma/prisma.service';
import { ResumeVersionsService } from '../resume-versions.service';
import { buildExtractionPrompt, EXTRACTION_SYSTEM_PROMPT } from './extraction.prompt';
import { extractionSchema } from './extraction.schema';
import { toResumeContent } from './to-resume-content';

export class NotAResumeError extends Error {
  readonly code = 'NOT_A_RESUME';
  readonly retryable = false;

  constructor() {
    super('NOT_A_RESUME');
    this.name = 'NotAResumeError';
  }
}

@Injectable()
export class ResumeExtractionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly versions: ResumeVersionsService,
  ) {}

  /** Idempotente: só age sobre uploads ainda pendentes. */
  async extract(uploadId: string): Promise<void> {
    const upload = await this.prisma.resumeUpload.findFirst({
      where: { id: uploadId, status: 'PENDING' },
      select: { userId: true, extractedText: true },
    });
    if (!upload?.extractedText) return;

    const { data } = await this.ai.generateStructured({
      operation: 'RESUME_EXTRACTION',
      userId: upload.userId,
      schemaName: 'resume_extraction',
      schema: extractionSchema,
      system: EXTRACTION_SYSTEM_PROMPT,
      prompt: buildExtractionPrompt(upload.extractedText),
    });
    if (!data.isResume) throw new NotAResumeError();

    const content = toResumeContent(data);
    await this.versions.withVersionNumber(upload.userId, async (tx, version) => {
      const { count } = await tx.resumeUpload.updateMany({
        where: { id: uploadId, status: 'PENDING' },
        data: { status: 'COMPLETED' },
      });
      if (count === 0) return;

      await tx.resumeVersion.create({
        data: {
          userId: upload.userId,
          version,
          kind: 'BASE',
          content,
          contentHash: contentHash(content),
          uploadId,
        },
      });
    });
  }

  async markFailed(uploadId: string, reason: string): Promise<void> {
    await this.prisma.resumeUpload.updateMany({
      where: { id: uploadId, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: reason },
    });
  }
}
