import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { Params } from 'nestjs-pino';

import type { Env } from '../../config/env';

const REQUEST_ID = /^[\w-]{1,64}$/;

/**
 * Logs estruturados. Das requisições registramos só método, caminho e status:
 * nunca cabeçalhos (tokens), corpo (currículos) ou query string.
 */
export function loggerOptions(env: Pick<Env, 'LOG_LEVEL' | 'NODE_ENV'>): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      genReqId: (request: IncomingMessage, response: ServerResponse) => {
        const received = request.headers['x-request-id'];
        const id =
          typeof received === 'string' && REQUEST_ID.test(received) ? received : randomUUID();
        response.setHeader('x-request-id', id);
        return id;
      },
      serializers: {
        req: (request: { id: string; method: string; url: string }) => ({
          id: request.id,
          method: request.method,
          path: request.url.split('?')[0],
        }),
        res: (response: { statusCode: number }) => ({ statusCode: response.statusCode }),
        // O pino-http entrega o erro já serializado; deixamos passar só tipo e código.
        err: (error: { type?: unknown; code?: unknown }) => ({
          type: error.type,
          code: error.code,
        }),
      },
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { singleLine: true } }
          : undefined,
    },
  };
}
