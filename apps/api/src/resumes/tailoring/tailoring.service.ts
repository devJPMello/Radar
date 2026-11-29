import { InjectQueue } from '@nestjs/bullmq';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  resumeAnalysisResultSchema,
  type Tailoring,
  type TailoringList,
  type UpdateSuggestionInput,
} from '@radar/shared';
import type { Queue } from 'bullmq';

import { AiService } from '../../ai/ai.service';
import { endOfColumn, lockBoard } from '../../applications/board-transaction';
import { ApiException } from '../../common/errors/api.exception';
import { toSafeError } from '../../common/errors/safe-error';
import { contentHash } from '../../common/hash';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { QUEUES } from '../../queue/queue.module';
import { buildResumeJobPrompt } from '../ai-context';
import { assertAiAvailable, enqueueOrFail } from '../ai-queue';
import { ResumeAnalysisService } from '../analysis/resume-analysis.service';
import { readContent, ResumeContextService } from '../resume-context.service';
import { ResumeVersionsService } from '../resume-versions.service';
import { applyChanges, checkSuggestion, fitsTarget, toProposals } from './suggestions';
import { type TailoringRow, toSuggestion, toSummary } from './tailoring.mapper';
import { TAILORING_PROMPT_VERSION, TAILORING_SYSTEM_PROMPT } from './tailoring.prompt';
import { tailoringOutputSchema } from './tailoring.schema';

export interface TailoringJob {
  tailoringId: string;
}

const VERSIONS = {
  baseVersion: { select: { id: true, version: true, kind: true } },
  resultVersion: { select: { id: true, version: true, kind: true } },
} as const;

/** Uma decisão ou um salvamento por vez em cada ajuste. */
async function lockTailoring(tx: Prisma.TransactionClient, key: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`tailoring:${key}`}, 0))`;
}

/** A IA propõe, a pessoa decide, e só o que passa pela verificação vira versão. */
@Injectable()
export class TailoringService {
  private readonly logger = new Logger(TailoringService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly context: ResumeContextService,
    private readonly versions: ResumeVersionsService,
    private readonly analyses: ResumeAnalysisService,
    @InjectQueue(QUEUES.resumeTailoring) private readonly queue: Queue<TailoringJob>,
  ) {}

  async list(userId: string, jobId: string): Promise<TailoringList> {
    await this.context.findJob(userId, jobId);
    const rows = await this.prisma.resumeTailoring.findMany({
      where: { userId, jobId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: VERSIONS,
    });
    const scores = await this.scores(userId, jobId);
    return { items: rows.map((row) => toSummary(row, scores)) };
  }

  /** Abre um ajuste do currículo base. Um já aberto para o mesmo texto é reaproveitado. */
  async create(userId: string, jobId: string): Promise<Tailoring> {
    const job = await this.context.findJob(userId, jobId);
    const base = await this.context.requireVersion(userId);
    const target = { userId, jobId, baseVersionId: base.id, jobContentHash: job.contentHash };

    const { id, status } = await this.prisma.$transaction(async (tx) => {
      await lockTailoring(tx, `${userId}:${jobId}`);
      const open = await tx.resumeTailoring.findFirst({
        where: { ...target, status: { in: ['PENDING', 'READY'] } },
        select: { id: true, status: true },
      });
      if (open) return open;

      assertAiAvailable(this.ai);
      return tx.resumeTailoring.create({
        data: { ...target, promptVersion: TAILORING_PROMPT_VERSION },
        select: { id: true, status: true },
      });
    });

    if (status === 'PENDING') {
      await enqueueOrFail(
        this.logger,
        () => this.queue.add('tailor', { tailoringId: id }, { deduplication: { id } }),
        (code) => this.markFailed(id, code),
      );
    }
    return this.get(userId, id);
  }

  async get(userId: string, id: string): Promise<Tailoring> {
    const row = await this.prisma.resumeTailoring.findFirst({
      where: { id, userId },
      include: {
        baseVersion: true,
        resultVersion: VERSIONS.resultVersion,
        job: { select: { id: true, title: true, company: true, contentHash: true } },
        suggestions: { orderBy: { position: 'asc' } },
      },
    });
    if (!row) throw this.notFound();

    const [scores, analysis, application] = await Promise.all([
      this.scores(userId, row.jobId),
      this.prisma.resumeAnalysis.findFirst({
        where: {
          resumeVersionId: row.baseVersionId,
          jobId: row.jobId,
          jobContentHash: row.jobContentHash,
          status: 'COMPLETED',
        },
        select: { result: true },
      }),
      this.prisma.application.findUnique({
        where: { userId_jobId: { userId, jobId: row.jobId } },
        select: { id: true },
      }),
    ]);

    return {
      ...toSummary(row satisfies TailoringRow, scores),
      job: { id: row.job.id, title: row.job.title, company: row.job.company },
      baseContent: readContent(row.baseVersion),
      suggestions: row.suggestions.map(toSuggestion),
      gaps: analysis ? resumeAnalysisResultSchema.parse(analysis.result).missing : [],
      isOutdated: row.job.contentHash !== row.jobContentHash,
      applicationId: application?.id ?? null,
    };
  }

  /** Chamado pela fila. Só age sobre ajustes ainda pendentes. */
  async tailor(tailoringId: string): Promise<void> {
    const row = await this.prisma.resumeTailoring.findFirst({
      where: { id: tailoringId, status: 'PENDING' },
      include: { baseVersion: true, job: { include: { analysis: true } } },
    });
    if (!row) return;
    if (row.job.contentHash !== row.jobContentHash) {
      return this.markFailed(tailoringId, 'JOB_CHANGED');
    }

    const skills = await this.context.profileSkills(row.userId);
    const input = this.context.context(row.job, row.baseVersion, skills);
    const analysis = await this.analyses.state(row.userId, row.jobId, row.baseVersionId);
    const { data, ...provenance } = await this.ai.generateStructured({
      operation: 'RESUME_TAILORING',
      userId: row.userId,
      schemaName: 'resume_tailoring',
      schema: tailoringOutputSchema,
      system: TAILORING_SYSTEM_PROMPT,
      prompt: buildResumeJobPrompt(input, analysis.analysis?.result?.missing),
    });

    const verifier = this.context.verifier(row.job, row.baseVersion, skills);
    const suggestions = toProposals(input.resume, data).map((proposal, position) => {
      const violations = checkSuggestion(verifier, proposal.targetPath, proposal.suggested);
      return {
        tailoringId,
        position,
        section: proposal.section,
        targetPath: proposal.targetPath,
        originalValue: proposal.original ?? Prisma.DbNull,
        suggestedValue: proposal.suggested,
        rationale: proposal.rationale,
        violations,
        isBlocked: violations.length > 0,
      };
    });

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.resumeTailoring.updateMany({
        where: { id: tailoringId, status: 'PENDING' },
        data: { status: 'READY', ...provenance },
      });
      if (count) await tx.tailoringSuggestion.createMany({ data: suggestions });
    });
  }

  async markFailed(id: string, reason: string): Promise<void> {
    await this.prisma.resumeTailoring.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: reason },
    });
  }

  /** Aceita, rejeita ou reescreve uma sugestão. Todo texto novo é verificado de novo. */
  async updateSuggestion(
    userId: string,
    id: string,
    suggestionId: string,
    input: UpdateSuggestionInput,
  ): Promise<Tailoring> {
    const { jobId, baseVersion } = await this.findOwned(userId, id);
    const job = await this.context.findJob(userId, jobId);
    const skills = await this.context.profileSkills(userId);
    const verifier = this.context.verifier(job, baseVersion, skills);
    const base = readContent(baseVersion);

    await this.prisma.$transaction(async (tx) => {
      await lockTailoring(tx, id);
      await this.assertEditable(tx, id);
      const row = await tx.tailoringSuggestion.findFirst({
        where: { id: suggestionId, tailoringId: id },
      });
      if (!row)
        throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Sugestão não encontrada');

      const current = toSuggestion(row);
      let edited = input.edited === undefined ? current.edited : input.edited;
      if (edited !== null && !fitsTarget(base, current.targetPath, edited)) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'BAD_REQUEST',
          'O texto não cabe neste campo do currículo',
        );
      }
      if (edited !== null && contentHash(edited) === contentHash(current.suggested)) edited = null;

      const violations = checkSuggestion(verifier, current.targetPath, edited ?? current.suggested);
      const isBlocked = violations.length > 0;
      if (isBlocked && input.decision === 'ACCEPTED') {
        const items = violations.map((violation) => violation.value).join(', ');
        throw new ApiException(
          HttpStatus.CONFLICT,
          'SUGGESTION_BLOCKED',
          `Não é possível aceitar: ${items} não está no seu currículo base`,
        );
      }
      const decision =
        input.decision ??
        (isBlocked && current.decision === 'ACCEPTED' ? 'PENDING' : current.decision);

      await tx.tailoringSuggestion.update({
        where: { id: suggestionId },
        data: {
          editedValue: edited ?? Prisma.DbNull,
          violations,
          isBlocked,
          decision,
          decidedAt: decision === 'PENDING' ? null : new Date(),
        },
      });
    });
    return this.get(userId, id);
  }

  /**
   * Cria a versão ajustada com as sugestões aceitas, a liga ao cartão da vaga e
   * pede a nova análise, para comparar as notas.
   */
  async save(userId: string, id: string): Promise<Tailoring> {
    const { jobId, baseVersion } = await this.findOwned(userId, id);
    const job = await this.context.findJob(userId, jobId);
    const skills = await this.context.profileSkills(userId);
    const verifier = this.context.verifier(job, baseVersion, skills);

    const versionId = await this.versions.withVersionNumber(userId, async (tx, version) => {
      await lockTailoring(tx, id);
      await this.assertEditable(tx, id);
      const accepted = await tx.tailoringSuggestion.findMany({
        where: { tailoringId: id, decision: 'ACCEPTED' },
        orderBy: { position: 'asc' },
      });
      if (!accepted.length) {
        throw new ApiException(HttpStatus.CONFLICT, 'CONFLICT', 'Aceite ao menos uma sugestão');
      }

      const content = applyChanges(
        readContent(baseVersion),
        accepted.map(toSuggestion).map((s) => ({
          targetPath: s.targetPath,
          value: s.edited ?? s.suggested,
        })),
      );
      // Segunda barreira, sobre o documento inteiro: o perfil pode ter mudado.
      const violations = verifier.resume(content);
      if (violations.length) {
        const items = violations.map((violation) => violation.value).join(', ');
        throw new ApiException(
          HttpStatus.CONFLICT,
          'SUGGESTION_BLOCKED',
          `A versão cita itens que não estão no seu currículo base: ${items}`,
        );
      }

      const created = await tx.resumeVersion.create({
        data: {
          userId,
          version,
          kind: 'TAILORED',
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          parentId: baseVersion.id,
          jobId,
          content,
          contentHash: contentHash(content),
        },
        select: { id: true },
      });
      await tx.resumeTailoring.update({
        where: { id },
        data: { status: 'SAVED', resultVersionId: created.id },
      });
      await tx.tailoringSuggestion.updateMany({
        where: { tailoringId: id, decision: 'PENDING' },
        data: { decision: 'REJECTED', decidedAt: new Date() },
      });
      await attachToBoard(tx, userId, jobId, created.id);
      return created.id;
    });

    // A versão já está salva: a nova nota é um complemento e não pode desfazê-la.
    try {
      await this.analyses.request(userId, jobId, versionId);
    } catch (error) {
      this.logger.warn({ tailoringId: id, error: toSafeError(error) }, 'Sem nova análise');
    }
    return this.get(userId, id);
  }

  private async findOwned(userId: string, id: string) {
    const row = await this.prisma.resumeTailoring.findFirst({
      where: { id, userId },
      select: { jobId: true, baseVersion: true },
    });
    if (!row) throw this.notFound();
    return row;
  }

  private async assertEditable(tx: Prisma.TransactionClient, id: string): Promise<void> {
    const ready = await tx.resumeTailoring.count({ where: { id, status: 'READY' } });
    if (!ready) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'TAILORING_NOT_EDITABLE',
        'Este ajuste ainda não está pronto ou já foi salvo',
      );
    }
  }

  private scores(userId: string, jobId: string) {
    return this.prisma.resumeAnalysis.findMany({
      where: { userId, jobId },
      orderBy: { updatedAt: 'desc' },
      select: { resumeVersionId: true, jobContentHash: true, status: true, score: true },
    });
  }

  private notFound(): ApiException {
    return new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Ajuste não encontrado');
  }
}

/**
 * Registra no quadro qual currículo vai para a vaga. Uma candidatura já enviada
 * mantém a versão que a empresa recebeu.
 */
async function attachToBoard(
  tx: Prisma.TransactionClient,
  userId: string,
  jobId: string,
  resumeVersionId: string,
): Promise<void> {
  await lockBoard(tx, userId);
  const application = await tx.application.findUnique({
    where: { userId_jobId: { userId, jobId } },
    select: { id: true, stage: true },
  });

  if (!application) {
    await tx.application.create({
      data: {
        userId,
        jobId,
        resumeVersionId,
        position: await endOfColumn(tx, userId, 'SAVED'),
        events: { create: { toStage: 'SAVED' } },
      },
    });
  } else if (application.stage === 'SAVED') {
    await tx.application.update({ where: { id: application.id }, data: { resumeVersionId } });
  }
}
