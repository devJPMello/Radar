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
  type CoverLetter,
  coverLetterSchema,
  type CoverLetterState,
  coverLetterStateSchema,
  type ResumeAnalysis,
  resumeAnalysisSchema,
  type ResumeAnalysisState,
  resumeAnalysisStateSchema,
  type ResumeVersionChoice,
  resumeVersionChoiceSchema,
  type Tailoring,
  type TailoringList,
  tailoringListSchema,
  tailoringSchema,
} from '@radar/shared';
import { z } from 'zod';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodBody, ApiZodQuery, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import { ResumeAnalysisService } from './analysis/resume-analysis.service';
import { CoverLetterService } from './cover-letter/cover-letter.service';
import { TailoringService } from './tailoring/tailoring.service';

const analysisQuerySchema = z.object({ resumeVersionId: z.uuid().optional() });

/** O currículo diante de uma vaga: análise, ajuste e carta. */
@ApiTags('resume-ai')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED)
@Controller('jobs/:id')
export class JobResumeController {
  constructor(
    private readonly analyses: ResumeAnalysisService,
    private readonly tailorings: TailoringService,
    private readonly letters: CoverLetterService,
  ) {}

  @Get('resume-analysis')
  @ApiOperation({ summary: 'Análise em cache do currículo para a vaga' })
  @ApiZodQuery(analysisQuerySchema)
  @ApiZodResponse(HttpStatus.OK, resumeAnalysisStateSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  analysis(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
    @Query(new ZodValidationPipe(analysisQuerySchema)) query: ResumeVersionChoice,
  ): Promise<ResumeAnalysisState> {
    return this.analyses.state(user.id, jobId, query.resumeVersionId);
  }

  @Post('resume-analysis')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(ThrottlerGuard)
  @ApiOperation({
    summary: 'Pede a análise do currículo para a vaga',
    description:
      'Há uma análise por par versão do currículo e texto da vaga. Enquanto `status` for ' +
      'PENDING, consulte novamente.',
  })
  @ApiZodBody(resumeVersionChoiceSchema)
  @ApiZodResponse(HttpStatus.ACCEPTED, resumeAnalysisSchema)
  @ApiErrors(
    HttpStatus.BAD_REQUEST,
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
    HttpStatus.TOO_MANY_REQUESTS,
    HttpStatus.SERVICE_UNAVAILABLE,
  )
  analyze(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
    @Body(new ZodValidationPipe(resumeVersionChoiceSchema)) body: ResumeVersionChoice,
  ): Promise<ResumeAnalysis> {
    return this.analyses.request(user.id, jobId, body.resumeVersionId);
  }

  @Get('tailorings')
  @ApiOperation({ summary: 'Ajustes do currículo feitos para a vaga' })
  @ApiZodResponse(HttpStatus.OK, tailoringListSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  listTailorings(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<TailoringList> {
    return this.tailorings.list(user.id, jobId);
  }

  @Post('tailorings')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(ThrottlerGuard)
  @ApiOperation({
    summary: 'Pede um ajuste do currículo base para a vaga',
    description: 'Um ajuste ainda aberto para o mesmo texto é devolvido em vez de criar outro.',
  })
  @ApiZodResponse(HttpStatus.ACCEPTED, tailoringSchema)
  @ApiErrors(
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
    HttpStatus.TOO_MANY_REQUESTS,
    HttpStatus.SERVICE_UNAVAILABLE,
  )
  createTailoring(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<Tailoring> {
    return this.tailorings.create(user.id, jobId);
  }

  @Get('cover-letter')
  @ApiOperation({ summary: 'Última carta de apresentação da vaga' })
  @ApiZodResponse(HttpStatus.OK, coverLetterStateSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  coverLetter(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<CoverLetterState> {
    return this.letters.latest(user.id, jobId);
  }

  @Post('cover-letter')
  @UseGuards(ThrottlerGuard)
  @ApiOperation({
    summary: 'Escreve uma carta de apresentação',
    description: 'Frases que citem o que não está no currículo base são removidas.',
  })
  @ApiZodBody(resumeVersionChoiceSchema)
  @ApiZodResponse(HttpStatus.CREATED, coverLetterSchema)
  @ApiErrors(
    HttpStatus.BAD_REQUEST,
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
    HttpStatus.TOO_MANY_REQUESTS,
    HttpStatus.BAD_GATEWAY,
    HttpStatus.SERVICE_UNAVAILABLE,
  )
  writeCoverLetter(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) jobId: string,
    @Body(new ZodValidationPipe(resumeVersionChoiceSchema)) body: ResumeVersionChoice,
  ): Promise<CoverLetter> {
    return this.letters.create(user.id, jobId, body.resumeVersionId);
  }
}
