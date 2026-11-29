import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiError, ErrorCode } from '@radar/shared';
import type { Request, Response } from 'express';

import { Prisma } from '../../generated/prisma/client';
import { ApiException } from './api.exception';
import { toSafeError } from './safe-error';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
};

type ErrorBody = Omit<ApiError, 'requestId'>;

/** Formato único de erro para toda a API. Detalhes internos nunca saem na resposta. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { id?: unknown }>();
    const response = http.getResponse<Response>();
    const body = this.toBody(exception);

    if (body.statusCode >= 500 && !(exception instanceof ApiException)) {
      this.logger.error({ error: toSafeError(exception) }, 'Erro não tratado');
    }

    const requestId = typeof request.id === 'string' ? request.id : undefined;
    response.status(body.statusCode).json({ ...body, requestId } satisfies ApiError);
  }

  private toBody(exception: unknown): ErrorBody {
    if (exception instanceof ApiException) {
      return {
        statusCode: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        details: exception.details,
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      return {
        statusCode,
        code: CODE_BY_STATUS[statusCode] ?? 'BAD_REQUEST',
        message: exception.message,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return { statusCode: 409, code: 'CONFLICT', message: 'Registro já existe' };
      }
      if (exception.code === 'P2025') {
        return { statusCode: 404, code: 'NOT_FOUND', message: 'Registro não encontrado' };
      }
    }

    return { statusCode: 500, code: 'INTERNAL_ERROR', message: 'Erro interno' };
  }
}
