import { randomBytes } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { z } from 'zod';

import { sha256 } from '../common/hash';
import type { Env } from '../config/env';
import type { AuthenticatedUser } from './authenticated-user';

const accessPayloadSchema = z.object({ sub: z.uuid(), role: z.enum(['USER', 'ADMIN']) });

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  get accessTokenTtlSeconds(): number {
    return this.config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true });
  }

  signAccessToken(user: AuthenticatedUser): Promise<string> {
    return this.jwt.signAsync({ sub: user.id, role: user.role });
  }

  async verifyAccessToken(token: string): Promise<AuthenticatedUser | null> {
    try {
      const payload = accessPayloadSchema.parse(await this.jwt.verifyAsync<object>(token));
      return { id: payload.sub, role: payload.role };
    } catch {
      return null;
    }
  }

  /**
   * O refresh token é aleatório e opaco. Com 256 bits de entropia, SHA-256 basta
   * para guardá-lo: não há o que adivinhar por força bruta.
   */
  createRefreshToken(): { token: string; tokenHash: string; expiresAt: Date } {
    const token = randomBytes(32).toString('base64url');
    const days = this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    return {
      token,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
    };
  }
}
