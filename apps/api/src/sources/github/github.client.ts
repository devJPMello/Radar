import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';

import type { Env } from '../../config/env';
import { RateLimitedError, SourceError } from '../source.errors';
import { readJson, SourceHttpClient } from '../source-http.client';

const API_URL = 'https://api.github.com';
const API_VERSION = '2022-11-28';
const DEFAULT_WAIT_MS = 60_000;

/** Só os campos usados. Dados de quem abriu a issue são descartados aqui. */
export const githubIssueSchema = z.object({
  number: z.number().int(),
  title: z.string(),
  body: z.string().nullish(),
  html_url: z.url(),
  state: z.enum(['open', 'closed']),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
  labels: z.array(z.object({ name: z.string() })),
  pull_request: z.unknown().optional(),
});
export type GithubIssue = z.infer<typeof githubIssueSchema>;

export interface GithubPage {
  items: unknown[];
  nextUrl: string | null;
  /** Requisições que ainda cabem no limite atual. */
  remaining: number | null;
}

@Injectable()
export class GithubClient {
  constructor(
    private readonly http: SourceHttpClient,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async listIssues(url: string): Promise<GithubPage> {
    const response = await this.request(url);
    const items = z.array(z.unknown()).safeParse(await readJson(response));
    if (!items.success) throw new SourceError('SOURCE_INVALID_RESPONSE', true);

    const remaining = response.headers.get('x-ratelimit-remaining');
    return {
      items: items.data,
      nextUrl: nextPageUrl(response.headers.get('link')),
      remaining: remaining === null ? null : Number(remaining),
    };
  }

  issuesUrl(repository: string, query: Record<string, string>): string {
    return `${API_URL}/repos/${repository}/issues?${new URLSearchParams(query).toString()}`;
  }

  async getIssue(repository: string, number: number): Promise<GithubIssue> {
    const response = await this.request(`${API_URL}/repos/${repository}/issues/${number}`);
    const issue = githubIssueSchema.safeParse(await readJson(response));
    if (!issue.success) throw new SourceError('SOURCE_INVALID_RESPONSE', false);
    return issue.data;
  }

  private async request(url: string): Promise<Response> {
    const token = this.config.get('GITHUB_TOKEN', { infer: true });
    const response = await this.http.get(url, {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': API_VERSION,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    });
    if (response.ok) return response;

    const retryAt = rateLimitReset(response);
    if (retryAt) throw new RateLimitedError(retryAt);
    if (response.status === 404 || response.status === 410) {
      throw new SourceError('SOURCE_NOT_FOUND', false);
    }
    throw new SourceError('SOURCE_UNAVAILABLE', response.status >= 500);
  }
}

/**
 * Quando a resposta é de limite excedido, diz até quando esperar.
 * Regras da documentação do GitHub: `retry-after` tem prioridade; senão, com a
 * cota zerada, espera-se até `x-ratelimit-reset`.
 */
export function rateLimitReset(response: Response, now = Date.now()): Date | null {
  if (response.status !== 403 && response.status !== 429) return null;

  const retryAfter = Number(response.headers.get('retry-after'));
  if (retryAfter > 0) return new Date(now + retryAfter * 1000);

  if (response.headers.get('x-ratelimit-remaining') === '0') {
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    return new Date(reset > 0 ? reset * 1000 : now + DEFAULT_WAIT_MS);
  }
  // 429 sem cabeçalhos também é limite; um 403 comum é falta de permissão.
  return response.status === 429 ? new Date(now + DEFAULT_WAIT_MS) : null;
}

export function nextPageUrl(link: string | null): string | null {
  const next = link?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
  // Só seguimos páginas da própria API, que recebem o token.
  return next?.startsWith(`${API_URL}/`) ? next : null;
}
