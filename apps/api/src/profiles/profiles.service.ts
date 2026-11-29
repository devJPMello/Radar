import { Injectable } from '@nestjs/common';
import type { Preferences, Profile } from '@radar/shared';

import { PipelineQueue } from '../pipeline/pipeline.queue';
import { PrismaService } from '../prisma/prisma.service';
import { ResumeVersionsService } from '../resumes/resume-versions.service';
import { ProfileEmbeddingQueue } from './embedding/profile-embedding.queue';
import { ProfileEmbeddingService } from './embedding/profile-embedding.service';
import { toPreferences } from './profile.mapper';

@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly versions: ResumeVersionsService,
    private readonly embeddings: ProfileEmbeddingService,
    private readonly embeddingQueue: ProfileEmbeddingQueue,
    private readonly pipeline: PipelineQueue,
  ) {}

  async get(userId: string): Promise<Profile> {
    const [row, base, embeddingStatus] = await Promise.all([
      this.prisma.profile.findUnique({ where: { userId } }),
      this.versions.findCurrentBase(userId),
      this.embeddings.status(userId),
    ]);

    return {
      preferences: row ? toPreferences(row) : null,
      baseResume: base ? { id: base.id, version: base.version } : null,
      embeddingStatus,
    };
  }

  async savePreferences(userId: string, preferences: Preferences): Promise<Profile> {
    await this.prisma.profile.upsert({
      where: { userId },
      create: { userId, ...preferences },
      update: preferences,
    });
    // Os filtros valem de imediato; o embedding refina o score depois.
    await this.pipeline.requestMatching({ userId });
    await this.embeddingQueue.enqueue(userId);
    return this.get(userId);
  }
}
