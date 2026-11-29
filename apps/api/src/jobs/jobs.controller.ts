import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  type JobDetail,
  jobDetailSchema,
  type JobsQuery,
  jobsQuerySchema,
  type JobSummary,
  jobSummarySchema,
  type ManualJobInput,
  manualJobSchema,
  type ManualSubmission,
  manualSubmissionSchema,
  type Paginated,
  paginatedSchema,
  type SourceOption,
  sourceOptionSchema,
} from '@radar/shared';
import { z } from 'zod';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodBody, ApiZodQuery, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import { JobsService } from './jobs.service';
import { ManualJobsService } from './manual-jobs.service';

@ApiTags('jobs')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED)
@Controller('jobs')
export class JobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly manual: ManualJobsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Vagas abertas, das mais recentes às mais antigas' })
  @ApiZodQuery(jobsQuerySchema)
  @ApiZodResponse(HttpStatus.OK, paginatedSchema(jobSummarySchema))
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(jobsQuerySchema)) query: JobsQuery,
  ): Promise<Paginated<JobSummary>> {
    return this.jobs.list(user.id, query);
  }

  @Get('sources')
  @ApiOperation({ summary: 'Fontes com vagas abertas, para filtrar' })
  @ApiZodResponse(HttpStatus.OK, z.array(sourceOptionSchema))
  sources(@CurrentUser() user: AuthenticatedUser): Promise<SourceOption[]> {
    return this.jobs.listSources(user.id);
  }

  @Post('manual')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(ThrottlerGuard)
  @ApiOperation({
    summary: 'Cadastra uma vaga pelo link',
    description:
      'Links já coletados e issues do GitHub são reconhecidos sozinhos. Para os demais, ' +
      'envie título e descrição. Se `status` vier PENDING, consulte o cadastro.',
  })
  @ApiZodBody(manualJobSchema)
  @ApiZodResponse(HttpStatus.ACCEPTED, manualSubmissionSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.UNPROCESSABLE_ENTITY, HttpStatus.TOO_MANY_REQUESTS)
  submit(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(manualJobSchema)) input: ManualJobInput,
  ): Promise<ManualSubmission> {
    return this.manual.submit(user.id, input);
  }

  @Get('manual/:id')
  @ApiOperation({ summary: 'Situação de um cadastro manual' })
  @ApiZodResponse(HttpStatus.OK, manualSubmissionSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  submissionStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ManualSubmission> {
    return this.manual.getStatus(user.id, id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe de uma vaga, com a descrição original' })
  @ApiZodResponse(HttpStatus.OK, jobDetailSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<JobDetail> {
    return this.jobs.get(user.id, id);
  }
}
