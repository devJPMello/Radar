import { resumeContentSchema, type SuggestionDecision } from '@radar/shared';

import { contentHash } from '../../src/common/hash';
import { Prisma, type PrismaClient } from '../../src/generated/prisma/client';
import { toAnalysisResult } from '../../src/resumes/analysis/to-analysis-result';
import { filterLetter } from '../../src/resumes/cover-letter/filter-letter';
import { createVerifier } from '../../src/resumes/integrity/verify-resume';
import {
  applyChanges,
  checkSuggestion,
  toProposals,
} from '../../src/resumes/tailoring/suggestions';
import { demoResume } from './demo-resume';
import { type DemoRound, openRound, savedRound } from './demo-tailoring';

const PROVENANCE = { provider: 'seed', model: 'seed', promptVersion: 'seed' };

/**
 * Análises, um ajuste aberto, um salvo e uma carta, para a demonstração funcionar
 * sem chave de IA. Só age sobre o currículo de demonstração ainda sem análises.
 */
export async function seedDemoTailoring(prisma: PrismaClient, userId: string): Promise<void> {
  if (await prisma.resumeAnalysis.count({ where: { userId } })) return;

  const base = await prisma.resumeVersion.findFirst({
    where: { userId, kind: 'BASE', status: 'CONFIRMED' },
    orderBy: [{ confirmedAt: 'desc' }, { version: 'desc' }],
  });
  // As respostas citam trechos deste currículo: com outro, não fariam sentido.
  const demoHash = contentHash(resumeContentSchema.parse(demoResume));
  if (!base || base.contentHash !== demoHash) return;

  const resume = resumeContentSchema.parse(base.content);
  const profile = await prisma.profile.findUnique({ where: { userId } });
  const profileSkills = profile?.stack ?? [];

  /** Cria a análise do currículo base e o ajuste com as sugestões já verificadas. */
  const seedRound = async (round: DemoRound, accepted: string[] = []) => {
    const posting = await prisma.jobPosting.findFirst({
      where: { externalId: round.job, source: { key: 'demo' } },
      include: { job: { include: { analysis: true } } },
    });
    const job = posting?.job;
    if (!job) return null;

    const verifier = createVerifier({
      base: resume,
      profileSkills,
      jobTerms: job.analysis?.stack ?? [],
    });
    const target = { userId, jobId: job.id, jobContentHash: job.contentHash };
    await prisma.resumeAnalysis.create({
      data: {
        ...target,
        ...PROVENANCE,
        resumeVersionId: base.id,
        status: 'COMPLETED',
        ...toAnalysisResult(round.analysis, resume),
      },
    });

    const suggestions = toProposals(resume, round.tailoring).map((proposal, position) => {
      const violations = checkSuggestion(verifier, proposal.targetPath, proposal.suggested);
      const chosen = accepted.includes(proposal.targetPath);
      const decision: SuggestionDecision = !accepted.length
        ? 'PENDING'
        : chosen
          ? 'ACCEPTED'
          : 'REJECTED';
      return {
        position,
        section: proposal.section,
        targetPath: proposal.targetPath,
        originalValue: proposal.original ?? Prisma.DbNull,
        suggestedValue: proposal.suggested,
        rationale: proposal.rationale,
        violations,
        isBlocked: violations.length > 0,
        decision: decision,
        decidedAt: decision === 'PENDING' ? null : new Date(),
      };
    });
    const tailoring = await prisma.resumeTailoring.create({
      data: {
        ...target,
        ...PROVENANCE,
        baseVersionId: base.id,
        status: 'READY',
        suggestions: { create: suggestions },
      },
    });
    return { job, verifier, target, tailoring, suggestions };
  };

  await seedRound(openRound);

  const saved = await seedRound(savedRound, savedRound.accepted);
  if (!saved) return;

  const { job, verifier, target, tailoring } = saved;
  const content = applyChanges(
    resume,
    saved.suggestions
      .filter((suggestion) => suggestion.decision === 'ACCEPTED')
      .map(({ targetPath, suggestedValue }) => ({ targetPath, value: suggestedValue })),
  );
  const violations = verifier.resume(content);
  if (violations.length) {
    throw new Error(`Versão de demonstração inválida: ${JSON.stringify(violations)}`);
  }

  const latest = await prisma.resumeVersion.aggregate({
    where: { userId },
    _max: { version: true },
  });
  const version = await prisma.resumeVersion.create({
    data: {
      userId,
      version: (latest._max.version ?? 0) + 1,
      kind: 'TAILORED',
      status: 'CONFIRMED',
      confirmedAt: new Date(),
      parentId: base.id,
      jobId: job.id,
      content,
      contentHash: contentHash(content),
    },
  });
  await prisma.resumeTailoring.update({
    where: { id: tailoring.id },
    data: { status: 'SAVED', resultVersionId: version.id },
  });
  await prisma.resumeAnalysis.create({
    data: {
      ...target,
      ...PROVENANCE,
      resumeVersionId: version.id,
      status: 'COMPLETED',
      ...toAnalysisResult(
        { ...savedRound.analysis, score: savedRound.scoreAfter, weaklyShown: [] },
        content,
      ),
    },
  });
  await prisma.application.updateMany({
    where: { userId, jobId: job.id, stage: 'SAVED' },
    data: { resumeVersionId: version.id },
  });
  await prisma.coverLetter.create({
    data: {
      userId,
      jobId: job.id,
      resumeVersionId: version.id,
      ...filterLetter(verifier, savedRound.letter, job),
      ...PROVENANCE,
    },
  });
}
