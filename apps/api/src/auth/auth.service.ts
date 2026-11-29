import { randomUUID } from 'node:crypto';

import { HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { LoginInput, RegisterInput, User } from '@radar/shared';

import { ApiException } from '../common/errors/api.exception';
import { sha256 } from '../common/hash';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword, verifyPassword } from './password';
import { TokenService } from './token.service';

export interface Session {
  user: User;
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const USER_FIELDS = { id: true, name: true, email: true, role: true } as const;

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  /** Comparado quando o e-mail não existe, para o tempo de resposta não revelar contas. */
  private dummyHash = '';

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await hashPassword(randomUUID());
  }

  async register({ name, email, password }: RegisterInput): Promise<Session> {
    const passwordHash = await hashPassword(password);
    try {
      const user = await this.prisma.user.create({
        data: { name, email, passwordHash },
        select: USER_FIELDS,
      });
      return await this.startSession(user, randomUUID());
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'EMAIL_ALREADY_REGISTERED',
          'Este e-mail já está cadastrado',
        );
      }
      throw error;
    }
  }

  async login({ email, password }: LoginInput): Promise<Session> {
    const found = await this.prisma.user.findUnique({
      where: { email },
      select: { ...USER_FIELDS, passwordHash: true },
    });
    const matches = await verifyPassword(found?.passwordHash ?? this.dummyHash, password);

    if (!found || !matches) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
        'E-mail ou senha incorretos',
      );
    }
    const { passwordHash: _, ...user } = found;
    return this.startSession(user, randomUUID());
  }

  /**
   * Cada refresh token vale uma única vez. Apresentar um token já usado indica
   * cópia indevida, então toda a família é revogada.
   */
  async refresh(refreshToken: string): Promise<Session> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      include: { user: { select: USER_FIELDS } },
    });
    if (!stored || stored.expiresAt <= new Date()) throw this.invalidRefreshToken();

    const session = await this.withFamilyLock(stored.familyId, async (tx) => {
      // Revogação condicional: entre duas chamadas simultâneas, só uma vence.
      const { count } = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count > 0) return this.startSession(stored.user, stored.familyId, tx);

      // Retorna em vez de lançar, para a revogação ser confirmada.
      await this.revokeFamily(tx, stored.familyId);
      return null;
    });

    if (!session) {
      this.logger.warn({ userId: stored.userId }, 'Reuso de refresh token: sessão revogada');
      throw this.invalidRefreshToken();
    }
    return session;
  }

  async logout(refreshToken: string): Promise<void> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      select: { familyId: true },
    });
    if (!stored) return;

    await this.withFamilyLock(stored.familyId, (tx) => this.revokeFamily(tx, stored.familyId));
  }

  async getUser(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: USER_FIELDS });
    if (!user) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Conta não encontrada');
    }
    return user;
  }

  private async startSession(
    user: User,
    familyId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Session> {
    const refresh = this.tokens.createRefreshToken();
    await db.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: refresh.tokenHash,
        expiresAt: refresh.expiresAt,
      },
    });

    return {
      user,
      accessToken: await this.tokens.signAccessToken(user),
      expiresIn: this.tokens.accessTokenTtlSeconds,
      refreshToken: refresh.token,
      refreshExpiresAt: refresh.expiresAt,
    };
  }

  /**
   * Serializa rotação e revogação de uma mesma sessão. Sem isso, um token criado
   * durante a revogação poderia escapar dela.
   */
  private withFamilyLock<T>(
    familyId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${familyId}, 0))`;
      return work(tx);
    });
  }

  private async revokeFamily(tx: Prisma.TransactionClient, familyId: string): Promise<void> {
    await tx.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private invalidRefreshToken(): ApiException {
    return new ApiException(
      HttpStatus.UNAUTHORIZED,
      'INVALID_REFRESH_TOKEN',
      'Sessão expirada. Entre novamente',
    );
  }
}
