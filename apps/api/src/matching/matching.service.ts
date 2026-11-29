import { Inject, Injectable } from '@nestjs/common';
import { resumeContentSchema } from '@radar/shared';

import { toAnalysisDto } from '../analysis/job-analysis.mapper';
import type { JobAnalysis as JobAnalysisRow, Prisma } from '../generated/prisma/client';
import { visibleTo } from '../jobs/job.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { toPreferences } from '../profiles/profile.mapper';
import { toCandidate } from './candidate';
import { type Candidate, computeMatch, scoringVersion } from './scoring/compute-match';
import type { ScoringConfig } from './scoring/scoring-config';
import { SCORING_CONFIG } from './scoring/scoring.module';

interface Pair {
  userId: string;
  jobId: string;
  candidate: Candidate;
  analysis: JobAnalysisRow;
  similarity: number | null;
}

/** Quem tem perfil ou currículo confirmado recebe matches. */
const MATCHABLE_USER: Prisma.UserWhereInput = {
  OR: [
    { profile: { isNot: null } },
    { resumeVersions: { some: { kind: 'BASE', status: 'CONFIRMED' } } },
  ],
};

const CANDIDATE_SELECT = {
  id: true,
  profile: true,
  resumeVersions: {
    where: { kind: 'BASE', status: 'CONFIRMED' },
    orderBy: [{ confirmedAt: 'desc' }, { version: 'desc' }],
    take: 1,
    select: { content: true },
  },
} satisfies Prisma.UserSelect;

type CandidateRow = Prisma.UserGetPayload<{ select: typeof CANDIDATE_SELECT }>;

function candidateOf({ profile, resumeVersions }: CandidateRow): Candidate {
  const [resume] = resumeVersions;
  return toCandidate(
    profile ? toPreferences(profile) : null,
    resume ? resumeContentSchema.parse(resume.content) : null,
  );
}

/** Etapa 5: o score de cada vaga para cada pessoa. */
@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SCORING_CONFIG) private readonly config: ScoringConfig,
  ) {}

  /** Uma vaga para todos que podem vê-la. */
  async matchJob(jobId: string): Promise<void> {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: { analysis: true, submissions: { select: { userId: true } } },
    });
    if (!job?.analysis || job.closedAt) return;
    const { analysis } = job;

    const users = await this.prisma.user.findMany({
      where: {
        ...MATCHABLE_USER,
        // Vaga privada: só para quem a cadastrou.
        ...(job.isPublic ? {} : { id: { in: job.submissions.map((s) => s.userId) } }),
      },
      select: CANDIDATE_SELECT,
    });
    // Vetores de modelos diferentes não são comparáveis.
    const rows = await this.prisma.$queryRaw<{ id: string; similarity: number }[]>`
      SELECT p.user_id AS id, 1 - (p.embedding <=> j.embedding) AS similarity
      FROM profiles p
      JOIN jobs j ON j.embedding_model = p.embedding_model
      WHERE j.id = ${jobId}::uuid`;
    const similarities = toMap(rows);

    await this.save(
      users.map((user) => ({
        userId: user.id,
        jobId,
        candidate: candidateOf(user),
        analysis,
        similarity: similarities.get(user.id) ?? null,
      })),
    );
  }

  /** Todas as vagas para uma pessoa, quando o perfil ou o currículo mudam. */
  async matchUser(userId: string): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, ...MATCHABLE_USER },
      select: CANDIDATE_SELECT,
    });
    if (!user) return;
    const candidate = candidateOf(user);

    const jobs = await this.prisma.job.findMany({
      where: { ...visibleTo(userId), closedAt: null, analysis: { isNot: null } },
      select: { id: true, analysis: true },
    });
    const rows = await this.prisma.$queryRaw<{ id: string; similarity: number }[]>`
      SELECT j.id, 1 - (j.embedding <=> p.embedding) AS similarity
      FROM jobs j
      JOIN profiles p ON p.embedding_model = j.embedding_model
      WHERE p.user_id = ${userId}::uuid AND j.closed_at IS NULL`;
    const similarities = toMap(rows);

    await this.save(
      jobs.map((job) => ({
        userId,
        jobId: job.id,
        candidate,
        analysis: job.analysis!,
        similarity: similarities.get(job.id) ?? null,
      })),
    );
  }

  /** Tudo em uma transação: o feed vê o recálculo inteiro ou nada dele. */
  private async save(pairs: Pair[]): Promise<void> {
    const version = scoringVersion(this.config);

    const writes = pairs.map(({ userId, jobId, candidate, analysis, similarity }) => {
      const result = computeMatch(
        { candidate, job: toAnalysisDto(analysis), similarity },
        this.config,
      );
      const data = { ...result, scoringVersion: version, computedAt: new Date() };
      // `dismissedAt` fica de fora: recalcular não traz de volta vaga descartada.
      return this.prisma.match.upsert({
        where: { userId_jobId: { userId, jobId } },
        create: { ...data, userId, jobId },
        update: data,
      });
    });
    await this.prisma.$transaction(writes);
  }
}

function toMap(rows: { id: string; similarity: number | null }[]): Map<string, number> {
  return new Map(
    rows.flatMap((row) =>
      // Um vetor nulo faz a distância ser NULL.
      row.similarity === null ? [] : [[row.id, Number(row.similarity)] as const],
    ),
  );
}
