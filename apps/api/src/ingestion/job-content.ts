import { contentHash } from '../common/hash';
import type { NormalizedJob } from '../sources/source-adapter';
import { normalizeCompany, normalizeTitle } from './deduplication/text-normalization';

/** Colunas da vaga canônica derivadas de uma publicação normalizada. */
export function toJobContent(job: NormalizedJob) {
  return {
    title: job.title,
    normalizedTitle: normalizeTitle(job.title),
    company: job.company,
    normalizedCompany: normalizeCompany(job.company),
    description: job.description,
    url: job.url,
    location: job.location,
    tags: job.tags,
    publishedAt: new Date(job.publishedAt),
    // Só o que a IA lê: se isto não muda, a vaga não é analisada de novo.
    contentHash: contentHash({
      title: job.title,
      company: job.company,
      description: job.description,
      location: job.location,
      tags: job.tags,
    }),
  };
}
