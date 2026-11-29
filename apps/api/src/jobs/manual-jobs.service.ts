import { InjectQueue } from '@nestjs/bullmq';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { ManualJobInput, ManualSubmission } from '@radar/shared';
import type { Queue } from 'bullmq';

import { ApiException } from '../common/errors/api.exception';
import { contentHash } from '../common/hash';
import { canonicalizeUrl, parseGithubIssueUrl } from '../common/url';
import type { Prisma } from '../generated/prisma/client';
import type { PipelineJob } from '../ingestion/ingestion.queues';
import { PipelineQueue } from '../pipeline/pipeline.queue';
import { PrismaService } from '../prisma/prisma.service';
import { QUEUES } from '../queue/queue.module';
import { MANUAL_SOURCE_KEY } from '../sources/built-in-sources';
import { GithubClient } from '../sources/github/github.client';
import { toGithubPayload } from '../sources/github/github.payload';
import type { PastedPayload } from '../sources/manual/manual.adapter';
import { RateLimitedError, SourceError } from '../sources/source.errors';

const SUBMISSION_SELECT = {
  id: true,
  jobId: true,
  contentHash: true,
  processedHash: true,
} as const;

type SubmissionRow = Prisma.JobPostingGetPayload<{ select: typeof SUBMISSION_SELECT }>;

function toSubmission(row: SubmissionRow): ManualSubmission {
  const ready = row.jobId !== null && row.processedHash === row.contentHash;
  return {
    id: row.id,
    status: ready ? 'COMPLETED' : 'PENDING',
    jobId: ready ? row.jobId : null,
  };
}

@Injectable()
export class ManualJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly github: GithubClient,
    @InjectQueue(QUEUES.jobNormalization) private readonly queue: Queue<PipelineJob>,
    private readonly pipeline: PipelineQueue,
  ) {}

  async submit(userId: string, input: ManualJobInput): Promise<ManualSubmission> {
    const url = canonicalizeUrl(input.url);
    const hasDetails = Boolean(input.title && input.description);

    // Um link que o Radar já conhece não precisa ser lido nem digitado.
    const known = await this.findKnown(userId, url);
    if (known && (known.submittedById !== userId || !hasDetails)) {
      await this.prisma.jobSubmission.createMany({
        data: { userId, jobId: known.jobId! },
        skipDuplicates: true,
      });
      await this.pipeline.requestMatching({ jobId: known.jobId! });
      // A vaga já existe, mesmo que a publicação esteja sendo reprocessada.
      return { id: known.id, status: 'COMPLETED', jobId: known.jobId };
    }

    const source = await this.prisma.source.findUniqueOrThrow({
      where: { key: MANUAL_SOURCE_KEY },
    });
    // Cada pessoa tem a própria publicação: o texto colado é privado.
    const externalId = `${userId}:${url}`;
    const previous = await this.prisma.jobPosting.findUnique({
      where: { sourceId_externalId: { sourceId: source.id, externalId } },
      select: { firstSeenAt: true },
    });
    // Reenviar o cadastro não torna a vaga mais nova.
    const now = new Date();
    const payload = await this.readPayload(url, input, previous?.firstSeenAt ?? now);
    const data = {
      url,
      rawPayload: payload,
      contentHash: contentHash(payload),
      lastSeenAt: now,
    };
    const posting = await this.prisma.jobPosting.upsert({
      where: { sourceId_externalId: { sourceId: source.id, externalId } },
      create: {
        ...data,
        sourceId: source.id,
        externalId,
        submittedById: userId,
        firstSeenAt: now,
      },
      update: data,
      select: SUBMISSION_SELECT,
    });

    const submission = toSubmission(posting);
    if (submission.status === 'PENDING') {
      await this.queue.add('normalize', { postingId: posting.id });
    }
    return submission;
  }

  async getStatus(userId: string, id: string): Promise<ManualSubmission> {
    const posting = await this.prisma.jobPosting.findFirst({
      where: { id, submittedById: userId },
      select: SUBMISSION_SELECT,
    });
    if (!posting) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Cadastro não encontrado');
    }
    return toSubmission(posting);
  }

  private findKnown(userId: string, url: string) {
    return this.prisma.jobPosting.findFirst({
      where: {
        url,
        jobId: { not: null },
        OR: [{ submittedById: null }, { submittedById: userId }],
      },
      // Prefere a publicação pública (nulos primeiro).
      orderBy: { submittedById: { sort: 'asc', nulls: 'first' } },
      select: { ...SUBMISSION_SELECT, submittedById: true },
    });
  }

  /**
   * O Radar não lê páginas de sites: muitos proíbem isso nos termos de uso. Só
   * issues do GitHub são buscadas, pela API oficial.
   */
  private async readPayload(
    url: string,
    input: ManualJobInput,
    registeredAt: Date,
  ): Promise<Prisma.InputJsonObject> {
    if (input.title && input.description) {
      const pasted: PastedPayload = {
        kind: 'pasted',
        url,
        title: input.title,
        company: input.company ?? null,
        description: input.description,
        publishedAt: registeredAt.toISOString(),
      };
      return pasted;
    }

    const issue = parseGithubIssueUrl(url);
    if (!issue) throw this.detailsRequired();
    try {
      return {
        ...toGithubPayload(await this.github.getIssue(issue.repository, issue.number)),
      };
    } catch (error) {
      if (error instanceof RateLimitedError || error instanceof SourceError) {
        throw this.detailsRequired();
      }
      throw error;
    }
  }

  private detailsRequired(): ApiException {
    return new ApiException(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'MANUAL_DETAILS_REQUIRED',
      'Não é possível ler este link. Informe o título e a descrição da vaga',
    );
  }
}
