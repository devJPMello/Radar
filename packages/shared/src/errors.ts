import { z } from 'zod';

/** Códigos estáveis: os clientes decidem o que fazer por eles, não pelo texto da mensagem. */
export const errorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'INVALID_CREDENTIALS',
  'INVALID_REFRESH_TOKEN',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'EMAIL_ALREADY_REGISTERED',
  'RESUME_NOT_EDITABLE',
  'MANUAL_DETAILS_REQUIRED',
  'SOURCE_NOT_COLLECTABLE',
  'APPLICATION_IN_PROGRESS',
  'INVALID_APPLICATION_UPDATE',
  'PAYLOAD_TOO_LARGE',
  'PDF_REQUIRED',
  'PDF_UNREADABLE',
  'PDF_WITHOUT_TEXT',
  'PDF_TOO_LONG',
  'AI_NOT_CONFIGURED',
  'AI_DAILY_LIMIT_REACHED',
  'AI_FAILED',
  'RESUME_REQUIRED',
  'SUGGESTION_BLOCKED',
  'TAILORING_NOT_EDITABLE',
  'QUEUE_UNAVAILABLE',
  'TOO_MANY_REQUESTS',
  'SERVICE_UNAVAILABLE',
  'INTERNAL_ERROR',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const apiErrorSchema = z.object({
  statusCode: z.number().int(),
  code: errorCodeSchema,
  message: z.string(),
  details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  requestId: z.string().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
