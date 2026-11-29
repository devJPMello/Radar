import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { User } from '@radar/shared';
import type { Request } from 'express';

export type AuthenticatedUser = Pick<User, 'id' | 'role'>;

export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

export const IS_PUBLIC = Symbol('isPublic');

/** Libera uma rota. Sem isto, toda rota exige access token. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) throw new Error('CurrentUser usado em uma rota pública');
    return user;
  },
);
