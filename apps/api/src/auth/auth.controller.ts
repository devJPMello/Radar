import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  type AuthResponse,
  authResponseSchema,
  type LoginInput,
  loginSchema,
  type RefreshInput,
  refreshSchema,
  type RegisterInput,
  registerSchema,
  TOKEN_TRANSPORT_HEADER,
  type User,
  userSchema,
} from '@radar/shared';
import type { Request, Response } from 'express';

import { ApiException } from '../common/errors/api.exception';
import { ApiErrors, ApiZodBody, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import type { Env } from '../config/env';
import { type AuthenticatedUser, CurrentUser, Public } from './authenticated-user';
import { AuthService, type Session } from './auth.service';
import { REFRESH_COOKIE, RefreshCookie } from './refresh-cookie';

type Transport = 'cookie' | 'body';

const TransportHeader = () =>
  ApiHeader({
    name: TOKEN_TRANSPORT_HEADER,
    required: false,
    description: 'Envie "body" para receber o refresh token no corpo (apps nativos).',
  });

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookie: RefreshCookie,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('register')
  @ApiOperation({ summary: 'Cria uma conta e inicia a sessão' })
  @TransportHeader()
  @ApiZodBody(registerSchema)
  @ApiZodResponse(HttpStatus.CREATED, authResponseSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.CONFLICT, HttpStatus.TOO_MANY_REQUESTS)
  async register(
    @Body(new ZodValidationPipe(registerSchema)) input: RegisterInput,
    @Headers(TOKEN_TRANSPORT_HEADER) transport: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const session = await this.auth.register(input);
    return this.respond(response, session, transport === 'body' ? 'body' : 'cookie');
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Inicia a sessão' })
  @TransportHeader()
  @ApiZodBody(loginSchema)
  @ApiZodResponse(HttpStatus.OK, authResponseSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED, HttpStatus.TOO_MANY_REQUESTS)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) input: LoginInput,
    @Headers(TOKEN_TRANSPORT_HEADER) transport: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const session = await this.auth.login(input);
    return this.respond(response, session, transport === 'body' ? 'body' : 'cookie');
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Troca o refresh token por uma nova sessão',
    description:
      'O token vem do cookie ou do corpo, e o novo token volta pelo mesmo caminho. ' +
      'Cada token vale uma única vez.',
  })
  @ApiZodBody(refreshSchema)
  @ApiZodResponse(HttpStatus.OK, authResponseSchema)
  @ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN)
  async refresh(
    @Body(new ZodValidationPipe(refreshSchema)) input: RefreshInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const { token, transport } = this.readRefreshToken(input, request);
    if (!token) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'INVALID_REFRESH_TOKEN',
        'Sessão expirada. Entre novamente',
      );
    }
    return this.respond(response, await this.auth.refresh(token), transport);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Encerra a sessão' })
  @ApiZodBody(refreshSchema)
  @ApiErrors(HttpStatus.FORBIDDEN)
  async logout(
    @Body(new ZodValidationPipe(refreshSchema)) input: RefreshInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const { token, transport } = this.readRefreshToken(input, request);
    if (token) await this.auth.logout(token);
    if (transport === 'cookie') this.cookie.clear(response);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dados do usuário autenticado' })
  @ApiZodResponse(HttpStatus.OK, userSchema)
  @ApiErrors(HttpStatus.UNAUTHORIZED)
  me(@CurrentUser() user: AuthenticatedUser): Promise<User> {
    return this.auth.getUser(user.id);
  }

  /**
   * A resposta usa o mesmo caminho do pedido. Assim um script na página não consegue
   * trocar o cookie (que ele não lê) por um token legível no corpo.
   */
  private readRefreshToken(
    input: RefreshInput,
    request: Request,
  ): { token: string | undefined; transport: Transport } {
    if (input.refreshToken) return { token: input.refreshToken, transport: 'body' };

    // Proteção contra CSRF: quando o navegador informa a origem, ela precisa ser a do app.
    const { origin } = request.headers;
    const webOrigin = new URL(this.config.get('WEB_ORIGIN', { infer: true })).origin;
    if (origin && origin !== webOrigin) {
      throw new ApiException(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Origem não autorizada');
    }

    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    return { token: cookies?.[REFRESH_COOKIE], transport: 'cookie' };
  }

  private respond(response: Response, session: Session, transport: Transport): AuthResponse {
    const { refreshToken, refreshExpiresAt, ...body } = session;
    response.setHeader('Cache-Control', 'no-store');
    if (transport === 'body') return { ...body, refreshToken };

    this.cookie.set(response, refreshToken, refreshExpiresAt);
    return body;
  }
}
