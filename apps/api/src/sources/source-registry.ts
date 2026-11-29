import { Injectable } from '@nestjs/common';

import type { SourceType } from '../generated/prisma/enums';
import { GithubAdapter } from './github/github.adapter';
import { ManualAdapter } from './manual/manual.adapter';
import { RemotiveAdapter } from './remotive/remotive.adapter';
import type { SourceAdapter } from './source-adapter';

/**
 * Para acrescentar uma fonte: escreva o adapter, registre-o aqui e declare-a em
 * `built-in-sources.ts`.
 */
@Injectable()
export class SourceRegistry {
  private readonly adapters: Record<SourceType, SourceAdapter>;

  constructor(github: GithubAdapter, remotive: RemotiveAdapter, manual: ManualAdapter) {
    this.adapters = { GITHUB_ISSUES: github, REMOTIVE: remotive, MANUAL: manual };
  }

  get(type: SourceType): SourceAdapter {
    return this.adapters[type];
  }
}
