import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiError, ErrorCode } from '@radar/shared';

/** Erro de negócio com código estável para os clientes. */
export class ApiException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ApiError['details'],
  ) {
    super(message, status);
  }
}
