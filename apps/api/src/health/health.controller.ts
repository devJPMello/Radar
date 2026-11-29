import { Controller, Get, HttpStatus, Ip, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { Public } from '../auth/authenticated-user';
import { ApiErrors, ApiZodResponse } from '../common/zod/zod-openapi';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Verifica se a API e o banco estão no ar' })
  @ApiZodResponse(HttpStatus.OK, z.object({ status: z.literal('ok') }))
  @ApiErrors(HttpStatus.SERVICE_UNAVAILABLE)
  async check(): Promise<{ status: 'ok' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('Banco de dados indisponível');
    }
    return { status: 'ok' };
  }

  /** Devolve a quem pede apenas o próprio endereço, para ajustar TRUST_PROXY_HOPS. */
  @Public()
  @Get('client-ip')
  @ApiOperation({ summary: 'IP que a API atribui a quem pede (conferência do proxy)' })
  @ApiZodResponse(HttpStatus.OK, z.object({ ip: z.string() }))
  clientIp(@Ip() ip: string): { ip: string } {
    return { ip };
  }
}
