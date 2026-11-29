import { Injectable } from '@nestjs/common';
import { type EmbeddingStatus, resumeContentSchema } from '@radar/shared';

import { AiService } from '../../ai/ai.service';
import { sha256 } from '../../common/hash';
import { PrismaService } from '../../prisma/prisma.service';
import { ResumeVersionsService } from '../../resumes/resume-versions.service';
import { toPreferences } from '../profile.mapper';
import { buildProfileEmbeddingText } from './profile-embedding-text';

interface EmbeddingInput {
  text: string;
  hash: string;
  isCurrent: boolean;
}

@Injectable()
export class ProfileEmbeddingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly versions: ResumeVersionsService,
  ) {}

  async status(userId: string): Promise<EmbeddingStatus> {
    const input = await this.readInput(userId);
    if (!input) return 'MISSING_DATA';
    if (input.isCurrent) return 'READY';
    return this.ai.isConfigured ? 'PENDING' : 'UNAVAILABLE';
  }

  /** Gera o embedding apenas se o currículo, as preferências ou o modelo mudaram. */
  async refresh(userId: string): Promise<void> {
    const input = await this.readInput(userId);
    if (!input || input.isCurrent || !this.ai.isConfigured) return;

    const { data } = await this.ai.embed({ userId, text: input.text });
    // O Prisma não escreve colunas vector; o parâmetro continua protegido contra injeção.
    await this.prisma.$executeRaw`
      UPDATE profiles
      SET embedding = ${JSON.stringify(data)}::vector,
          embedding_model = ${this.ai.embeddingModel},
          embedding_input_hash = ${input.hash},
          updated_at = now()
      WHERE user_id = ${userId}::uuid`;
  }

  private async readInput(userId: string): Promise<EmbeddingInput | null> {
    const [profile, base] = await Promise.all([
      this.prisma.profile.findUnique({ where: { userId } }),
      this.versions.findCurrentBase(userId),
    ]);
    if (!profile || !base) return null;

    const text = buildProfileEmbeddingText(
      resumeContentSchema.parse(base.content),
      toPreferences(profile),
    );
    const hash = sha256(text);
    return {
      text,
      hash,
      isCurrent:
        profile.embeddingInputHash === hash && profile.embeddingModel === this.ai.embeddingModel,
    };
  }
}
