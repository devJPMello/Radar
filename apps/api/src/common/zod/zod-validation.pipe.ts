import { HttpStatus, Injectable, PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

import { ApiException } from '../errors/api.exception';

/** Valida a entrada com um schema Zod, o mesmo usado pelos clientes. */
@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;

    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      'Dados inválidos',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
}
