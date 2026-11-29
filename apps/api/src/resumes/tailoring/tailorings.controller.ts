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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type Tailoring,
  tailoringSchema,
  type UpdateSuggestionInput,
  updateSuggestionSchema,
} from '@radar/shared';

import { type AuthenticatedUser, CurrentUser } from '../../auth/authenticated-user';
import { ApiErrors, ApiZodBody, ApiZodResponse } from '../../common/zod/zod-openapi';
import { ZodValidationPipe } from '../../common/zod/zod-validation.pipe';
import { TailoringService } from './tailoring.service';

@ApiTags('resume-ai')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.NOT_FOUND)
@Controller('tailorings/:id')
export class TailoringsController {
  constructor(private readonly tailorings: TailoringService) {}

  @Get()
  @ApiOperation({ summary: 'Um ajuste, com as sugestões e o currículo original' })
  @ApiZodResponse(HttpStatus.OK, tailoringSchema)
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Tailoring> {
    return this.tailorings.get(user.id, id);
  }

  @Patch('suggestions/:suggestionId')
  @ApiOperation({
    summary: 'Aceita, rejeita ou edita uma sugestão',
    description: 'O texto é conferido contra o currículo base; sugestão bloqueada não é aceita.',
  })
  @ApiZodBody(updateSuggestionSchema)
  @ApiZodResponse(HttpStatus.OK, tailoringSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.CONFLICT)
  updateSuggestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('suggestionId', ParseUUIDPipe) suggestionId: string,
    @Body(new ZodValidationPipe(updateSuggestionSchema)) body: UpdateSuggestionInput,
  ): Promise<Tailoring> {
    return this.tailorings.updateSuggestion(user.id, id, suggestionId, body);
  }

  @Post('save')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Salva a versão ajustada com as sugestões aceitas',
    description:
      'Cria uma versão do currículo ligada à vaga e ao cartão do quadro, e pede a nova análise.',
  })
  @ApiZodResponse(HttpStatus.OK, tailoringSchema)
  @ApiErrors(HttpStatus.CONFLICT)
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Tailoring> {
    return this.tailorings.save(user.id, id);
  }
}
