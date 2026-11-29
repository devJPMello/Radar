import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type ApplicationCard,
  applicationCardSchema,
  type ApplicationDetail,
  applicationDetailSchema,
  type Board,
  boardSchema,
  type MoveApplicationInput,
  moveApplicationSchema,
  type UpdateApplicationInput,
  updateApplicationSchema,
} from '@radar/shared';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodBody, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import { BoardService } from './board.service';

@ApiTags('candidaturas')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED)
@Controller('applications')
export class BoardController {
  constructor(private readonly board: BoardService) {}

  @Get()
  @ApiOperation({ summary: 'O quadro de candidaturas, na ordem das colunas' })
  @ApiZodResponse(HttpStatus.OK, boardSchema)
  list(@CurrentUser() user: AuthenticatedUser): Promise<Board> {
    return this.board.list(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Uma candidatura, com anotações e histórico' })
  @ApiZodResponse(HttpStatus.OK, applicationDetailSchema)
  @ApiErrors(HttpStatus.NOT_FOUND)
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApplicationDetail> {
    return this.board.get(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Anotações, contato, datas, currículo enviado e motivo' })
  @ApiZodBody(updateApplicationSchema)
  @ApiZodResponse(HttpStatus.OK, applicationDetailSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateApplicationSchema)) input: UpdateApplicationInput,
  ): Promise<ApplicationDetail> {
    return this.board.update(user.id, id, input);
  }

  @Put(':id/position')
  @ApiOperation({ summary: 'Move o cartão de coluna ou de posição' })
  @ApiZodBody(moveApplicationSchema)
  @ApiZodResponse(HttpStatus.OK, applicationCardSchema)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND)
  move(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(moveApplicationSchema)) input: MoveApplicationInput,
  ): Promise<ApplicationCard> {
    return this.board.move(user.id, id, input);
  }

  @Post(':id/follow-up')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Registra um follow-up feito' })
  @ApiZodResponse(HttpStatus.OK, applicationDetailSchema)
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  followUp(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApplicationDetail> {
    return this.board.registerFollowUp(user.id, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a candidatura e o histórico dela' })
  @ApiErrors(HttpStatus.NOT_FOUND)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.board.remove(user.id, id);
  }
}
