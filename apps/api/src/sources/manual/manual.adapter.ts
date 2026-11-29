import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { githubPayloadSchema, normalizeGithubPayload } from '../github/github.payload';
import type { NormalizedJob, SourceAdapter } from '../source-adapter';

const pastedPayloadSchema = z.object({
  kind: z.literal('pasted'),
  url: z.string(),
  title: z.string(),
  company: z.string().nullable(),
  description: z.string(),
  publishedAt: z.string(),
});
export type PastedPayload = z.infer<typeof pastedPayloadSchema>;

const payloadSchema = z.discriminatedUnion('kind', [pastedPayloadSchema, githubPayloadSchema]);

/** Vagas cadastradas pela pessoa: o texto colado ou uma issue do GitHub. */
@Injectable()
export class ManualAdapter implements SourceAdapter {
  readonly type = 'MANUAL';

  normalize(raw: unknown): NormalizedJob {
    const payload = payloadSchema.parse(raw);
    if (payload.kind === 'github') return normalizeGithubPayload(payload);

    return {
      title: payload.title,
      company: payload.company,
      description: payload.description,
      url: payload.url,
      location: null,
      tags: [],
      publishedAt: payload.publishedAt,
    };
  }
}
