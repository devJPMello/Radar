import { Injectable } from '@nestjs/common';
import { ZodError } from 'zod';

import { canonicalizeUrl } from '../common/url';
import { PrismaService } from '../prisma/prisma.service';
import {
  type NormalizedJob,
  normalizedJobSchema,
  type SourceAdapter,
} from '../sources/source-adapter';
import { SourceRegistry } from '../sources/source-registry';
import type { StoredNormalized } from './stored-normalized';

export class NormalizationError extends Error {
  readonly code = 'NORMALIZATION_FAILED';
  /** O mesmo conteúdo falharia de novo. */
  readonly retryable = false;

  constructor() {
    super('NORMALIZATION_FAILED');
    this.name = 'NormalizationError';
  }
}

@Injectable()
export class NormalizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SourceRegistry,
  ) {}

  /** Devolve verdadeiro quando há algo para a etapa seguinte. */
  async normalize(postingId: string): Promise<boolean> {
    const posting = await this.prisma.jobPosting.findUnique({
      where: { id: postingId },
      include: { source: { select: { type: true } } },
    });
    if (!posting || posting.closedAt) return false;
    if (posting.processedHash === posting.contentHash) return false;

    const job = parseWith(this.registry.get(posting.source.type), posting.rawPayload);
    const normalized: StoredNormalized = {
      ...job,
      url: canonicalizeUrl(job.url),
      sourceHash: posting.contentHash,
    };

    // Se o conteúdo mudou nesse meio-tempo, outro job cuidará da versão nova.
    const { count } = await this.prisma.jobPosting.updateMany({
      where: { id: postingId, contentHash: posting.contentHash },
      data: { normalized },
    });
    return count > 0;
  }
}

function parseWith(adapter: SourceAdapter, payload: unknown): NormalizedJob {
  try {
    return normalizedJobSchema.parse(adapter.normalize(payload));
  } catch (error) {
    if (error instanceof ZodError) throw new NormalizationError();
    throw error;
  }
}
