import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  type Paginated,
  paginatedSchema,
  type PaginationQuery,
  paginationQuerySchema,
  RESUME_UPLOAD_MAX_BYTES,
  type ResumeUpload,
  resumeUploadSchema,
  type ResumeVersion,
  resumeVersionSchema,
  type ResumeVersionSummary,
  resumeVersionSummarySchema,
  type UpdateResumeContentInput,
  updateResumeContentSchema,
} from '@radar/shared';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodBody, ApiZodQuery, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import { ResumeUploadsService, type UploadedPdf } from './resume-uploads.service';
import { ResumeVersionsService } from './resume-versions.service';

@ApiTags('resumes')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED)
@Controller('resumes')
export class ResumesController {
  constructor(
    private readonly uploads: ResumeUploadsService,
    private readonly versions: ResumeVersionsService,
  ) {}

  @Post('uploads')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(ThrottlerGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: RESUME_UPLOAD_MAX_BYTES, files: 1, fields: 0 },
    }),
  )
  @ApiOperation({
    summary: 'Envia o currículo em PDF',
    description:
      'A leitura por IA é assíncrona: consulte o upload até `status` deixar de ser PENDING. ' +
      'O arquivo não é armazenado.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiZodResponse(HttpStatus.ACCEPTED, resumeUploadSchema)
  @ApiErrors(
    HttpStatus.BAD_REQUEST,
    HttpStatus.PAYLOAD_TOO_LARGE,
    HttpStatus.UNPROCESSABLE_ENTITY,
    HttpStatus.TOO_MANY_REQUESTS,
    HttpStatus.SERVICE_UNAVAILABLE,
  )
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedPdf | undefined,
  ): Promise<ResumeUpload> {
    return this.uploads.create(user.id, file);
  }

  @Get('uploads')
  @ApiOperation({ summary: 'Lista os uploads, do mais recente ao mais antigo' })
  @ApiZodQuery(paginationQuerySchema)
  @ApiZodResponse(HttpStatus.OK, paginatedSchema(resumeUploadSchema))
  listUploads(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ): Promise<Paginated<ResumeUpload>> {
    return this.uploads.list(user.id, query);
  }

  @Get('uploads/:id')
  @ApiOperation({ summary: 'Situação de um upload' })
  @ApiZodResponse(HttpStatus.OK, resumeUploadSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  getUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ResumeUpload> {
    return this.uploads.get(user.id, id);
  }

  @Get('versions')
  @ApiOperation({ summary: 'Lista as versões do currículo' })
  @ApiZodQuery(paginationQuerySchema)
  @ApiZodResponse(HttpStatus.OK, paginatedSchema(resumeVersionSummarySchema))
  listVersions(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ): Promise<Paginated<ResumeVersionSummary>> {
    return this.versions.list(user.id, query);
  }

  @Get('base')
  @ApiOperation({ summary: 'Currículo base vigente' })
  @ApiZodResponse(HttpStatus.OK, resumeVersionSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  getBase(@CurrentUser() user: AuthenticatedUser): Promise<ResumeVersion> {
    return this.versions.getCurrentBase(user.id);
  }

  @Get('versions/:id')
  @ApiOperation({ summary: 'Uma versão, com o conteúdo estruturado' })
  @ApiZodResponse(HttpStatus.OK, resumeVersionSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  getVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ResumeVersion> {
    return this.versions.get(user.id, id);
  }

  @Put('versions/:id')
  @ApiOperation({ summary: 'Corrige o conteúdo de um rascunho' })
  @ApiZodBody(updateResumeContentSchema)
  @ApiZodResponse(HttpStatus.OK, resumeVersionSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  updateVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateResumeContentSchema)) body: UpdateResumeContentInput,
  ): Promise<ResumeVersion> {
    return this.versions.updateDraft(user.id, id, body.content);
  }

  @Get('versions/:id/pdf')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Exporta uma versão confirmada em PDF',
    description: 'Uma coluna, sem tabelas nem imagens, para ser lido por triagem automática.',
  })
  @ApiProduces('application/pdf')
  @ApiResponse({ status: HttpStatus.OK, schema: { type: 'string', format: 'binary' } })
  @ApiErrors(HttpStatus.NOT_FOUND)
  async exportPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { file, fileName } = await this.versions.exportPdf(user.id, id);
    return new StreamableFile(file, {
      type: 'application/pdf',
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  @Post('versions/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirma o rascunho como currículo base' })
  @ApiZodResponse(HttpStatus.OK, resumeVersionSchema)
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  confirmVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ResumeVersion> {
    return this.versions.confirm(user.id, id);
  }

  @Post('versions/:id/revisions')
  @ApiOperation({ summary: 'Abre um novo rascunho a partir de uma versão confirmada' })
  @ApiZodResponse(HttpStatus.CREATED, resumeVersionSchema)
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  reviseVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ResumeVersion> {
    return this.versions.revise(user.id, id);
  }
}
