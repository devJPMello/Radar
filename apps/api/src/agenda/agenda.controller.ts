import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type Agenda,
  type AgendaEvent,
  type AgendaEventInput,
  agendaEventInputSchema,
  agendaEventSchema,
  type AgendaQuery,
  agendaQuerySchema,
  agendaSchema,
} from '@radar/shared';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodBody, ApiZodQuery, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import { AgendaService } from './agenda.service';

@ApiTags('agenda')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED)
@Controller('agenda')
export class AgendaController {
  constructor(private readonly agenda: AgendaService) {}

  @Get()
  @ApiOperation({ summary: 'Compromissos de um intervalo de datas, em ordem' })
  @ApiZodQuery(agendaQuerySchema)
  @ApiZodResponse(HttpStatus.OK, agendaSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(agendaQuerySchema)) query: AgendaQuery,
  ): Promise<Agenda> {
    return this.agenda.list(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Marca um compromisso' })
  @ApiZodBody(agendaEventInputSchema)
  @ApiZodResponse(HttpStatus.CREATED, agendaEventSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(agendaEventInputSchema)) input: AgendaEventInput,
  ): Promise<AgendaEvent> {
    return this.agenda.create(user.id, input);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Substitui os dados de um compromisso' })
  @ApiZodBody(agendaEventInputSchema)
  @ApiZodResponse(HttpStatus.OK, agendaEventSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(agendaEventInputSchema)) input: AgendaEventInput,
  ): Promise<AgendaEvent> {
    return this.agenda.update(user.id, id, input);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Desmarca um compromisso' })
  @ApiErrors(HttpStatus.NOT_FOUND)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.agenda.remove(user.id, id);
  }
}
