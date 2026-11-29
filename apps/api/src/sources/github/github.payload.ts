import { JOB_LIMITS } from '@radar/shared';
import { z } from 'zod';

import type { NormalizedJob } from '../source-adapter';
import { cleanMarkdown } from './clean-markdown';
import type { GithubIssue } from './github.client';
import { parseTitle } from './parse-title';

export const githubPayloadSchema = z.object({
  kind: z.literal('github'),
  title: z.string(),
  body: z.string(),
  labels: z.array(z.string()),
  url: z.string(),
  createdAt: z.string(),
});
export type GithubPayload = z.infer<typeof githubPayloadSchema>;

/** Etiquetas de moderação dos repositórios, que não descrevem a vaga. */
const MODERATION_LABELS = /^(verificada|formato-sugerido|link-quebrado|em-triagem)$/i;

export function toGithubPayload(issue: GithubIssue): GithubPayload {
  return {
    kind: 'github',
    title: issue.title,
    body: issue.body ?? '',
    labels: issue.labels.map((label) => label.name),
    url: issue.html_url,
    createdAt: issue.created_at,
  };
}

export function normalizeGithubPayload(payload: GithubPayload): NormalizedJob {
  const { title, company, location } = parseTitle(payload.title);
  const description = cleanMarkdown(payload.body) || payload.title;

  return {
    title: title.slice(0, JOB_LIMITS.title),
    company: company?.slice(0, JOB_LIMITS.company) ?? null,
    description: description.slice(0, JOB_LIMITS.description),
    url: payload.url,
    location: location?.slice(0, JOB_LIMITS.location) ?? null,
    tags: payload.labels
      .map((label) => label.trim().slice(0, JOB_LIMITS.tag))
      .filter((label) => label && !MODERATION_LABELS.test(label))
      .slice(0, JOB_LIMITS.tags),
    publishedAt: payload.createdAt,
  };
}
