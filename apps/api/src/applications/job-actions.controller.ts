import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type JobApplication, jobApplicationSchema } from '@radar/shared';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodResponse } from '../common/zod/zod-openapi';
import { ApplicationsService } from './applications.service';

@ApiTags('ações da vaga')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.NOT_FOUND)
@Controller('jobs/:id')
export class JobActionsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Put('saved')
  @ApiOperation({ summary: 'Salva a vaga no quadro de candidaturas' })
  @ApiZodResponse(HttpStatus.OK, jobApplicationSchema)
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<JobApplication> {
    return this.applications.save(user.id, jobId);
  }

  @Delete('saved')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove uma vaga salva' })
  @ApiErrors(HttpStatus.CONFLICT)
  unsave(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<void> {
    return this.applications.unsave(user.id, jobId);
  }

  @Put('applied')
  @ApiOperation({ summary: 'Marca a vaga como candidatada' })
  @ApiZodResponse(HttpStatus.OK, jobApplicationSchema)
  apply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<JobApplication> {
    return this.applications.markApplied(user.id, jobId);
  }

  @Put('dismissed')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Tira a vaga do feed' })
  @ApiErrors(HttpStatus.CONFLICT)
  dismiss(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<void> {
    return this.applications.dismiss(user.id, jobId);
  }

  @Delete('dismissed')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Devolve ao feed uma vaga descartada' })
  restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<void> {
    return this.applications.restore(user.id, jobId);
  }
}
