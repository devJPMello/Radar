import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  Paginated,
  PaginationQuery,
  ResumeContent,
  ResumeVersion,
  ResumeVersionSummary,
} from '@radar/shared';

import { ApiException } from '../common/errors/api.exception';
import { contentHash } from '../common/hash';
import { Prisma, type ResumeVersion as ResumeVersionRow } from '../generated/prisma/client';
import { PipelineQueue } from '../pipeline/pipeline.queue';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileEmbeddingQueue } from '../profiles/embedding/profile-embedding.queue';
import { renderResumePdf } from './pdf/resume-pdf';
import { toVersion, toVersionSummary } from './resume.mapper';

const VERSION_NUMBER_ATTEMPTS = 3;

@Injectable()
export class ResumeVersionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: ProfileEmbeddingQueue,
    private readonly pipeline: PipelineQueue,
  ) {}

  async list(
    userId: string,
    { page, pageSize }: PaginationQuery,
  ): Promise<Paginated<ResumeVersionSummary>> {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.resumeVersion.findMany({
        where: { userId },
        orderBy: { version: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        omit: { content: true },
      }),
      this.prisma.resumeVersion.count({ where: { userId } }),
    ]);
    return { items: rows.map(toVersionSummary), page, pageSize, total };
  }

  async get(userId: string, id: string): Promise<ResumeVersion> {
    return toVersion(await this.findOwned(userId, id));
  }

  /** O currículo base vigente: o confirmado mais recentemente. */
  async getCurrentBase(userId: string): Promise<ResumeVersion> {
    const row = await this.findCurrentBase(userId);
    if (!row) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Nenhum currículo base confirmado ainda',
      );
    }
    return toVersion(row);
  }

  findCurrentBase(userId: string): Promise<ResumeVersionRow | null> {
    return this.prisma.resumeVersion.findFirst({
      where: { userId, kind: 'BASE', status: 'CONFIRMED' },
      orderBy: [{ confirmedAt: 'desc' }, { version: 'desc' }],
    });
  }

  /** Só versões confirmadas: um rascunho ainda não foi conferido. */
  async exportPdf(userId: string, id: string): Promise<{ file: Buffer; fileName: string }> {
    const row = await this.findOwned(userId, id);
    if (row.status !== 'CONFIRMED') {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Confirme o currículo antes de exportar',
      );
    }
    return {
      file: await renderResumePdf(toVersion(row).content),
      fileName: `curriculo-v${row.version}.pdf`,
    };
  }

  /** Correções do usuário sobre um rascunho. */
  async updateDraft(userId: string, id: string, content: ResumeContent): Promise<ResumeVersion> {
    // O filtro por status torna a imutabilidade atômica.
    const { count } = await this.prisma.resumeVersion.updateMany({
      where: { id, userId, kind: 'BASE', status: 'DRAFT' },
      data: { content, contentHash: contentHash(content) },
    });
    if (count === 0) await this.explainNotEditable(userId, id);
    return this.get(userId, id);
  }

  /** Transforma o rascunho no currículo base. */
  async confirm(userId: string, id: string): Promise<ResumeVersion> {
    const { count } = await this.prisma.resumeVersion.updateMany({
      where: { id, userId, kind: 'BASE', status: 'DRAFT' },
      data: { status: 'CONFIRMED', confirmedAt: new Date() },
    });
    if (count === 0) await this.explainNotEditable(userId, id);

    await this.pipeline.requestMatching({ userId });
    await this.embeddings.enqueue(userId);
    return this.get(userId, id);
  }

  /** Cria um rascunho a partir de uma versão confirmada, que permanece intacta. */
  async revise(userId: string, id: string): Promise<ResumeVersion> {
    const source = await this.findOwned(userId, id);
    if (source.kind !== 'BASE' || source.status !== 'CONFIRMED') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'RESUME_NOT_EDITABLE',
        'Só é possível revisar um currículo base confirmado',
      );
    }

    const row = await this.withVersionNumber(userId, (tx, version) =>
      tx.resumeVersion.create({
        data: {
          userId,
          version,
          kind: 'BASE',
          parentId: source.id,
          content: source.content as Prisma.InputJsonValue,
          contentHash: source.contentHash,
        },
      }),
    );
    return toVersion(row);
  }

  /**
   * Numera versões em sequência por usuário. Se duas criações disputarem o mesmo
   * número, a restrição de unicidade rejeita uma e ela tenta o seguinte.
   */
  async withVersionNumber<T>(
    userId: string,
    work: (tx: Prisma.TransactionClient, version: number) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const { _max } = await tx.resumeVersion.aggregate({
            where: { userId },
            _max: { version: true },
          });
          return work(tx, (_max.version ?? 0) + 1);
        });
      } catch (error) {
        const conflict =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!conflict || attempt >= VERSION_NUMBER_ATTEMPTS) throw error;
      }
    }
  }

  private async findOwned(userId: string, id: string): Promise<ResumeVersionRow> {
    const row = await this.prisma.resumeVersion.findFirst({ where: { id, userId } });
    // O mesmo 404 para "não existe" e "é de outra pessoa".
    if (!row) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Currículo não encontrado');
    }
    return row;
  }

  private async explainNotEditable(userId: string, id: string): Promise<never> {
    await this.findOwned(userId, id);
    throw new ApiException(
      HttpStatus.CONFLICT,
      'RESUME_NOT_EDITABLE',
      'Esta versão já foi confirmada. Crie uma revisão para alterá-la',
    );
  }
}
