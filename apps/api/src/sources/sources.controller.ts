import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type IngestionRun,
  ingestionRunSchema,
  type Paginated,
  paginatedSchema,
  type PaginationQuery,
  paginationQuerySchema,
  type Source,
  sourceSchema,
  type UpdateSourceInput,
  updateSourceSchema,
} from '@radar/shared';
import { z } from 'zod';

import { AdminOnly } from '../auth/admin-only';
import { ApiErrors, ApiZodBody, ApiZodQuery, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import { SourcesService } from './sources.service';

@ApiTags('sources (admin)')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN)
@AdminOnly()
@Controller('sources')
export class SourcesController {
  constructor(private readonly sources: SourcesService) {}

  @Get()
  @ApiOperation({ summary: 'Fontes de vagas e o resultado da última coleta' })
  @ApiZodResponse(HttpStatus.OK, z.array(sourceSchema))
  list(): Promise<Source[]> {
    return this.sources.list();
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Liga ou desliga uma fonte' })
  @ApiZodBody(updateSourceSchema)
  @ApiZodResponse(HttpStatus.OK, sourceSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateSourceSchema)) input: UpdateSourceInput,
  ): Promise<Source> {
    return this.sources.setEnabled(id, input.enabled);
  }

  @Post(':id/runs')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Dispara uma coleta agora',
    description: 'Respeita o limite diário da fonte. Acompanhe pelo histórico.',
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  run(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.sources.triggerRun(id);
  }

  @Get(':id/runs')
  @ApiOperation({ summary: 'Histórico de coletas' })
  @ApiZodQuery(paginationQuerySchema)
  @ApiZodResponse(HttpStatus.OK, paginatedSchema(ingestionRunSchema))
  @ApiErrors(HttpStatus.NOT_FOUND)
  runs(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ): Promise<Paginated<IngestionRun>> {
    return this.sources.listRuns(id, query);
  }
}
