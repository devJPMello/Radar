import { toAnalysisColumns } from '../../src/analysis/job-analysis.mapper';
import { contentHash } from '../../src/common/hash';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { toJobContent } from '../../src/ingestion/job-content';
import { levelFromTitle } from '../../src/matching/scoring/title-level';
import type { PastedPayload } from '../../src/sources/manual/manual.adapter';
import { type DemoJob, demoJobs } from './demo-jobs';

const DAY_MS = 24 * 60 * 60 * 1000;
const SOURCE_KEY = 'demo';

function toDescription({ analysis }: DemoJob): string {
  const list = (title: string, items: string[]) =>
    items.length ? `\n\n## ${title}\n${items.map((item) => `- ${item}`).join('\n')}` : '';

  return [
    '> Vaga fictícia, para demonstração.\n\n',
    analysis.summary.join(' '),
    list('Requisitos', analysis.requiredRequirements),
    list('Diferenciais', analysis.niceToHaveRequirements),
    list('Tecnologias', analysis.stack),
  ].join('');
}

/** Grava as vagas como se tivessem passado pelo pipeline. Idempotente. */
export async function seedDemoJobs(prisma: PrismaClient): Promise<void> {
  const source = await prisma.source.upsert({
    where: { key: SOURCE_KEY },
    update: {},
    // Tipo manual: não há coleta automática para esta fonte.
    create: { key: SOURCE_KEY, name: 'Dados de demonstração', type: 'MANUAL' },
  });

  for (const demo of demoJobs) {
    const publishedAt = new Date(Date.now() - demo.publishedDaysAgo * DAY_MS);
    const existing = await prisma.jobPosting.findUnique({
      where: { sourceId_externalId: { sourceId: source.id, externalId: demo.id } },
      select: { jobId: true },
    });
    if (existing?.jobId) {
      // Mantém as idades relativas, para os alertas continuarem fazendo sentido.
      await prisma.job.update({ where: { id: existing.jobId }, data: { publishedAt } });
      continue;
    }

    const payload: PastedPayload = {
      kind: 'pasted',
      url: `https://example.com/vagas/${demo.id}`,
      title: demo.title,
      company: demo.company,
      description: toDescription(demo),
      publishedAt: publishedAt.toISOString(),
    };
    const sourceHash = contentHash(payload);
    const normalized = {
      title: demo.title,
      company: demo.company,
      description: payload.description,
      url: payload.url,
      location: demo.location,
      tags: [],
      publishedAt: payload.publishedAt,
    };
    const content = toJobContent(normalized);
    const { summary, ...analysis } = demo.analysis;

    await prisma.job.create({
      data: {
        ...content,
        extractionStatus: 'COMPLETED',
        analysis: {
          create: {
            ...toAnalysisColumns({
              ...analysis,
              titleLevel: levelFromTitle(demo.title),
              summary: summary.join('\n'),
            }),
            contentHash: content.contentHash,
            provider: 'seed',
            model: 'seed',
            promptVersion: 'seed',
          },
        },
        postings: {
          create: {
            sourceId: source.id,
            externalId: demo.id,
            url: payload.url,
            rawPayload: payload,
            contentHash: sourceHash,
            processedHash: sourceHash,
            normalized: { ...normalized, sourceHash },
            publishedAt,
          },
        },
      },
    });
  }
}
