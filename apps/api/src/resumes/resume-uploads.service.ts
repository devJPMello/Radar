import { InjectQueue } from '@nestjs/bullmq';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { ErrorCode, Paginated, PaginationQuery, ResumeUpload } from '@radar/shared';
import type { Queue } from 'bullmq';

import { AiService } from '../ai/ai.service';
import { ApiException } from '../common/errors/api.exception';
import { toSafeError } from '../common/errors/safe-error';
import { sha256 } from '../common/hash';
import { PrismaService } from '../prisma/prisma.service';
import { QUEUES } from '../queue/queue.module';
import { extractPdfText, looksLikePdf, PdfError, type PdfProblem } from './extraction/pdf-text';
import type { ResumeExtractionJob } from './extraction/resume-extraction.processor';
import { toUpload, UPLOAD_SELECT } from './resume.mapper';

const PDF_MESSAGES: Record<PdfProblem, string> = {
  PDF_UNREADABLE: 'Não foi possível ler o PDF. Verifique se ele não está protegido por senha',
  PDF_WITHOUT_TEXT: 'O PDF não tem texto selecionável. Exporte o currículo em vez de digitalizá-lo',
  PDF_TOO_LONG: 'O currículo é longo demais (máximo de 10 páginas)',
};

export interface UploadedPdf {
  originalname: string;
  buffer: Buffer;
}

@Injectable()
export class ResumeUploadsService {
  private readonly logger = new Logger(ResumeUploadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    @InjectQueue(QUEUES.resumeExtraction) private readonly queue: Queue<ResumeExtractionJob>,
  ) {}

  async create(userId: string, file: UploadedPdf | undefined): Promise<ResumeUpload> {
    if (!file || !looksLikePdf(file.buffer)) {
      throw this.reject(HttpStatus.BAD_REQUEST, 'PDF_REQUIRED', 'Envie o currículo em PDF');
    }
    if (!this.ai.isConfigured) {
      throw this.reject(
        HttpStatus.SERVICE_UNAVAILABLE,
        'AI_NOT_CONFIGURED',
        'A leitura de currículos está indisponível: nenhum provedor de IA configurado',
      );
    }

    const hash = sha256(file.buffer);
    // O mesmo arquivo não é enviado duas vezes à IA.
    const existing = await this.prisma.resumeUpload.findFirst({
      where: { userId, sha256: hash },
      orderBy: { createdAt: 'desc' },
      select: UPLOAD_SELECT,
    });
    if (existing && existing.status !== 'FAILED') return toUpload(existing);

    const extractedText = await this.readText(file.buffer);
    const data = {
      fileName: toFileName(file.originalname),
      sizeBytes: file.buffer.length,
      extractedText,
      status: 'PENDING' as const,
      failureReason: null,
    };
    const upload = existing
      ? await this.prisma.resumeUpload.update({
          where: { id: existing.id },
          data,
          select: UPLOAD_SELECT,
        })
      : await this.prisma.resumeUpload.create({
          data: { ...data, userId, sha256: hash },
          select: UPLOAD_SELECT,
        });

    await this.enqueue(upload.id);
    return toUpload(upload);
  }

  async list(
    userId: string,
    { page, pageSize }: PaginationQuery,
  ): Promise<Paginated<ResumeUpload>> {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.resumeUpload.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: UPLOAD_SELECT,
      }),
      this.prisma.resumeUpload.count({ where: { userId } }),
    ]);
    return { items: rows.map(toUpload), page, pageSize, total };
  }

  async get(userId: string, id: string): Promise<ResumeUpload> {
    const upload = await this.prisma.resumeUpload.findFirst({
      where: { id, userId },
      select: UPLOAD_SELECT,
    });
    if (!upload) {
      throw this.reject(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Upload não encontrado');
    }
    return toUpload(upload);
  }

  private async readText(file: Buffer): Promise<string> {
    try {
      return await extractPdfText(file);
    } catch (error) {
      if (!(error instanceof PdfError)) throw error;
      throw this.reject(HttpStatus.UNPROCESSABLE_ENTITY, error.code, PDF_MESSAGES[error.code]);
    }
  }

  private async enqueue(uploadId: string): Promise<void> {
    try {
      await this.queue.add('extract', { uploadId });
    } catch (error) {
      this.logger.error({ uploadId, error: toSafeError(error) }, 'Falha ao enfileirar currículo');
      await this.prisma.resumeUpload.update({
        where: { id: uploadId },
        data: { status: 'FAILED', failureReason: 'QUEUE_UNAVAILABLE' },
      });
      throw this.reject(
        HttpStatus.SERVICE_UNAVAILABLE,
        'QUEUE_UNAVAILABLE',
        'Não foi possível processar agora. Tente enviar novamente',
      );
    }
  }

  private reject(status: HttpStatus, code: ErrorCode, message: string): ApiException {
    return new ApiException(status, code, message);
  }
}

/** O multer entrega o nome em latin1; navegadores o enviam em UTF-8. */
function toFileName(originalName: string): string {
  const utf8 = Buffer.from(originalName, 'latin1').toString('utf8');
  // eslint-disable-next-line no-control-regex
  return utf8.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) || 'curriculo.pdf';
}
