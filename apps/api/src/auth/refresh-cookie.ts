import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';

import type { Env } from '../config/env';

export const REFRESH_COOKIE = 'radar_refresh';

/** Cookie inacessível ao JavaScript e enviado apenas para as rotas de autenticação. */
@Injectable()
export class RefreshCookie {
  constructor(private readonly config: ConfigService<Env, true>) {}

  set(response: Response, token: string, expires: Date): void {
    response.cookie(REFRESH_COOKIE, token, { ...this.options(), expires });
  }

  clear(response: Response): void {
    response.clearCookie(REFRESH_COOKIE, this.options());
  }

  private options(): CookieOptions {
    const sameSite = this.config.get('COOKIE_SAME_SITE', { infer: true });
    return {
      httpOnly: true,
      sameSite,
      secure: sameSite === 'none' || this.config.get('NODE_ENV', { infer: true }) === 'production',
      // O caminho que o navegador vê, que ganha um prefixo quando há um proxy.
      path: `${this.config.get('API_PUBLIC_PATH', { infer: true })}/auth`,
    };
  }
}
