import { Injectable } from '@nestjs/common';
import { JOB_LIMITS } from '@radar/shared';
import { z } from 'zod';

import type {
  CollectableAdapter,
  CollectionContext,
  CollectionResult,
  NormalizedJob,
  RawPosting,
} from '../source-adapter';
import { RateLimitedError, SourceError } from '../source.errors';
import { readJson, SourceHttpClient } from '../source-http.client';
import { htmlToMarkdown } from './html-to-markdown';

const API_URL = 'https://remotive.com/api/remote-jobs';
const RATE_LIMIT_WAIT_MS = 6 * 60 * 60 * 1000;

export const remotiveConfigSchema = z.object({
  /** A API devolve todas as áreas; só estas interessam. */
  categories: z
    .array(z.string())
    .default([
      'Software Development',
      'Data and Analytics',
      'DevOps / Sysadmin',
      'DevOps',
      'QA',
      'Quality Assurance',
      'Information Technology',
      'Artificial Intelligence',
    ]),
});

const responseSchema = z.object({ jobs: z.array(z.unknown()) });

const remotiveJobSchema = z.object({
  id: z.number().int(),
  url: z.url(),
  title: z.string().min(1),
  company_name: z.string().nullish(),
  category: z.string(),
  tags: z.array(z.string()).nullish(),
  job_type: z.string().nullish(),
  publication_date: z.string(),
  candidate_required_location: z.string().nullish(),
  salary: z.string().nullish(),
  description: z.string().min(1),
});

const payloadSchema = z.object({
  kind: z.literal('remotive'),
  url: z.string(),
  title: z.string(),
  company: z.string(),
  category: z.string(),
  tags: z.array(z.string()),
  jobType: z.string(),
  location: z.string(),
  salary: z.string(),
  descriptionHtml: z.string(),
  publishedAt: z.string(),
});

/**
 * API pública da Remotive. Os termos exigem citar a fonte e linkar a vaga original,
 * e pedem no máximo quatro consultas por dia.
 */
@Injectable()
export class RemotiveAdapter implements CollectableAdapter {
  readonly type = 'REMOTIVE';
  readonly maxRunsPerDay = 4;
  readonly staleAfterDays = 14;

  constructor(private readonly http: SourceHttpClient) {}

  async collect({ config }: CollectionContext): Promise<CollectionResult> {
    const wanted = new Set(
      remotiveConfigSchema.parse(config).categories.map((category) => category.toLowerCase()),
    );
    const response = await this.http.get(API_URL, { Accept: 'application/json' });
    if (response.status === 429) {
      throw new RateLimitedError(new Date(Date.now() + RATE_LIMIT_WAIT_MS));
    }
    if (!response.ok) throw new SourceError('SOURCE_UNAVAILABLE', response.status >= 500);

    const body = responseSchema.safeParse(await readJson(response));
    if (!body.success) throw new SourceError('SOURCE_INVALID_RESPONSE', true);

    const postings: RawPosting[] = [];
    let invalid = 0;
    for (const item of body.data.jobs) {
      const job = remotiveJobSchema.safeParse(item);
      const publishedAt = job.success ? parseDate(job.data.publication_date) : null;
      if (!job.success || !publishedAt) {
        invalid += 1;
        continue;
      }
      if (!wanted.has(job.data.category.toLowerCase())) continue;
      postings.push(toRawPosting(job.data, publishedAt));
    }

    return { postings, cursor: null, invalid };
  }

  normalize(raw: unknown): NormalizedJob {
    const payload = payloadSchema.parse(raw);
    const tags = [...payload.tags, payload.jobType, payload.salary && `Salário: ${payload.salary}`];

    return {
      title: payload.title.trim().slice(0, JOB_LIMITS.title),
      company: payload.company.trim().slice(0, JOB_LIMITS.company) || null,
      description: (htmlToMarkdown(payload.descriptionHtml) || payload.title).slice(
        0,
        JOB_LIMITS.description,
      ),
      url: payload.url,
      location: payload.location.trim().slice(0, JOB_LIMITS.location) || null,
      tags: tags
        .map((tag) => tag.trim().slice(0, JOB_LIMITS.tag))
        .filter(Boolean)
        .slice(0, JOB_LIMITS.tags),
      publishedAt: payload.publishedAt,
    };
  }
}

/** A API informa datas sem fuso; são tratadas como UTC. */
function parseDate(value: string): Date | null {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const date = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toRawPosting(job: z.infer<typeof remotiveJobSchema>, publishedAt: Date): RawPosting {
  const payload: z.infer<typeof payloadSchema> = {
    kind: 'remotive',
    url: job.url,
    title: job.title,
    company: job.company_name ?? '',
    category: job.category,
    tags: job.tags ?? [],
    jobType: job.job_type ?? '',
    location: job.candidate_required_location ?? '',
    salary: job.salary ?? '',
    descriptionHtml: job.description,
    publishedAt: publishedAt.toISOString(),
  };

  return {
    externalId: String(job.id),
    url: job.url,
    publishedAt,
    closed: false,
    creatable: true,
    payload,
  };
}
