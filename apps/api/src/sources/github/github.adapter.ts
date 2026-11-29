import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import type {
  CollectableAdapter,
  CollectionContext,
  CollectionResult,
  NormalizedJob,
  RawPosting,
} from '../source-adapter';
import { RateLimitedError } from '../source.errors';
import {
  GithubClient,
  type GithubIssue,
  githubIssueSchema,
  type GithubPage,
} from './github.client';
import { githubPayloadSchema, normalizeGithubPayload, toGithubPayload } from './github.payload';

export const githubConfigSchema = z.object({
  repository: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  /** Vagas abertas há mais que isto não são importadas. */
  maxAgeDays: z.number().int().min(1).default(90),
  maxPages: z.number().int().min(1).default(10),
});

const cursorSchema = z.object({ updatedSince: z.iso.datetime() });

const PAGE_SIZE = '100';
/** Deixa folga na cota para o cadastro manual. */
const RESERVED_REQUESTS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOTICE_LABEL = /avisos/i;

/** Vagas publicadas como issues de um repositório, lidas pela API oficial. */
@Injectable()
export class GithubAdapter implements CollectableAdapter {
  readonly type = 'GITHUB_ISSUES';

  constructor(private readonly github: GithubClient) {}

  /**
   * A primeira coleta traz as issues abertas. As seguintes trazem tudo o que mudou
   * desde a anterior, inclusive o que foi fechado. A ordem crescente por data de
   * atualização permite parar no meio e continuar depois.
   */
  async collect({ config, cursor, now }: CollectionContext): Promise<CollectionResult> {
    const { repository, maxAgeDays, maxPages } = githubConfigSchema.parse(config);
    const previous = cursorSchema.safeParse(cursor).data;
    const oldest = new Date(now.getTime() - maxAgeDays * DAY_MS);
    const since = previous?.updatedSince ?? oldest.toISOString();

    let url: string | null = this.github.issuesUrl(repository, {
      state: previous ? 'all' : 'open',
      sort: 'updated',
      direction: 'asc',
      since,
      per_page: PAGE_SIZE,
    });
    const postings: RawPosting[] = [];
    let invalid = 0;
    let updatedSince = since;

    for (let page = 0; url && page < maxPages; page += 1) {
      let result: GithubPage;
      try {
        result = await this.github.listIssues(url);
      } catch (error) {
        // O que já foi lido é aproveitado; o resto fica para a próxima coleta.
        if (error instanceof RateLimitedError && page > 0) break;
        throw error;
      }

      for (const item of result.items) {
        const issue = githubIssueSchema.safeParse(item);
        if (!issue.success) {
          invalid += 1;
          continue;
        }
        updatedSince = issue.data.updated_at;
        if (isJobPosting(issue.data)) postings.push(toRawPosting(issue.data, oldest));
      }

      url = result.nextUrl;
      if (result.remaining !== null && result.remaining <= RESERVED_REQUESTS) break;
    }

    return { postings, cursor: { updatedSince }, invalid };
  }

  normalize(payload: unknown): NormalizedJob {
    return normalizeGithubPayload(githubPayloadSchema.parse(payload));
  }
}

/** Pull requests aparecem na mesma lista; avisos dos moderadores não são vagas. */
function isJobPosting(issue: GithubIssue): boolean {
  return !issue.pull_request && !issue.labels.some((label) => NOTICE_LABEL.test(label.name));
}

function toRawPosting(issue: GithubIssue, oldest: Date): RawPosting {
  const publishedAt = new Date(issue.created_at);
  const closed = issue.state === 'closed';

  return {
    externalId: String(issue.number),
    url: issue.html_url,
    publishedAt,
    closed,
    // Um comentário "atualiza" uma issue antiga, o que não a torna vaga nova.
    creatable: !closed && publishedAt >= oldest,
    payload: { ...toGithubPayload(issue) },
  };
}
