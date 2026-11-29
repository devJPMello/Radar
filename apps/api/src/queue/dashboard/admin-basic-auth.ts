import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';

import { verifyPassword } from '../../auth/password';
import { toSafeError } from '../../common/errors/safe-error';
import { sha256 } from '../../common/hash';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';

/** O painel faz várias requisições por tela; conferir a senha em todas seria caro. */
const CACHE_MS = 60_000;
const FAILURE_WINDOW_MS = 60_000;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protege o painel de filas com HTTP Basic, pois ele é aberto direto no navegador.
 * Só administradores entram. Use apenas sobre HTTPS fora da máquina local.
 */
@Injectable()
export class AdminBasicAuth {
  private readonly logger = new Logger(AdminBasicAuth.name);
  private readonly accepted = new Map<string, number>();
  private readonly failures = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  readonly middleware = (request: Request, response: Response, next: NextFunction): void => {
    this.authorize(request, response)
      .then((allowed) => {
        if (allowed) next();
      })
      .catch((error: unknown) => {
        this.logger.error({ error: toSafeError(error) }, 'Falha ao autenticar no painel');
        response.status(500).end();
      });
  };

  private async authorize(request: Request, response: Response): Promise<boolean> {
    // O navegador reenvia credenciais Basic sozinho: ações só valem se partirem do painel.
    if (!SAFE_METHODS.has(request.method) && isCrossSite(request)) {
      response.status(403).end();
      return false;
    }

    const header = request.headers.authorization;
    const credentials = parseBasic(header);
    if (!credentials) return this.challenge(response);

    const key = sha256(header!);
    if ((this.accepted.get(key) ?? 0) > Date.now()) return true;

    const ip = request.ip ?? 'unknown';
    if (this.isBlocked(ip)) {
      response.status(429).end();
      return false;
    }

    const user = await this.prisma.user.findUnique({
      where: { email: credentials.email.toLowerCase() },
      select: { passwordHash: true, role: true },
    });
    const valid =
      user?.role === 'ADMIN' && (await verifyPassword(user.passwordHash, credentials.password));
    if (!valid) {
      this.recordFailure(ip);
      return this.challenge(response);
    }

    this.accepted.set(key, Date.now() + CACHE_MS);
    return true;
  }

  private challenge(response: Response): false {
    response.setHeader('WWW-Authenticate', 'Basic realm="Radar: filas", charset="UTF-8"');
    response.status(401).end();
    return false;
  }

  private isBlocked(ip: string): boolean {
    const entry = this.failures.get(ip);
    if (!entry || entry.resetAt <= Date.now()) return false;
    return entry.count >= this.config.get('AUTH_RATE_LIMIT', { infer: true });
  }

  private recordFailure(ip: string): void {
    const now = Date.now();
    for (const [key, entry] of this.failures) {
      if (entry.resetAt <= now) this.failures.delete(key);
    }
    const entry = this.failures.get(ip) ?? { count: 0, resetAt: now + FAILURE_WINDOW_MS };
    entry.count += 1;
    this.failures.set(ip, entry);
  }
}

export function parseBasic(header: string | undefined): { email: string; password: string } | null {
  const [scheme, encoded] = header?.split(' ') ?? [];
  if (scheme?.toLowerCase() !== 'basic' || !encoded) return null;

  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  const separator = decoded.indexOf(':');
  if (separator < 1) return null;
  return { email: decoded.slice(0, separator), password: decoded.slice(separator + 1) };
}

function isCrossSite(request: Request): boolean {
  const site = request.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return true;

  const { origin, host } = request.headers;
  if (!origin) return false;
  return URL.parse(origin)?.host !== host;
}
