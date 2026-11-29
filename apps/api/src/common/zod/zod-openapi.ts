import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBody, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { apiErrorSchema } from '@radar/shared';
import { z } from 'zod';

type AnySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>['schema'];
type OpenApiSchema = Exclude<AnySchema, { $ref: string }>;

/** O Swagger é gerado a partir dos próprios schemas Zod, sem DTOs duplicados. */
function toOpenApi(schema: z.ZodType, io: 'input' | 'output'): OpenApiSchema {
  return z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io,
    unrepresentable: 'any',
  }) as OpenApiSchema;
}

export const ApiZodBody = (schema: z.ZodType) => ApiBody({ schema: toOpenApi(schema, 'input') });

export const ApiZodResponse = (status: HttpStatus, schema: z.ZodType, description = '') =>
  ApiResponse({ status, description, schema: toOpenApi(schema, 'output') });

export function ApiZodQuery(schema: z.ZodObject): MethodDecorator {
  const json = toOpenApi(schema, 'input');
  const decorators = Object.entries(json.properties ?? {}).map(([name, property]) =>
    ApiQuery({ name, required: json.required?.includes(name) ?? false, schema: property }),
  );
  return applyDecorators(...decorators);
}

export const ApiErrors = (...statuses: HttpStatus[]) =>
  applyDecorators(...statuses.map((status) => ApiZodResponse(status, apiErrorSchema)));
