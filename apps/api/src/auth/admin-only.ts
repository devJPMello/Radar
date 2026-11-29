import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  UseGuards,
} from '@nestjs/common';

import { ApiException } from '../common/errors/api.exception';
import type { AuthenticatedRequest } from './authenticated-user';

/** Roda depois do guard global, que já autenticou o usuário. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (user?.role !== 'ADMIN') {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'Acesso restrito a administradores',
      );
    }
    return true;
  }
}

export const AdminOnly = () => applyDecorators(UseGuards(AdminGuard));
