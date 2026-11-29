import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type Insights, insightsSchema } from '@radar/shared';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodResponse } from '../common/zod/zod-openapi';
import { InsightsService } from './insights.service';

@ApiTags('insights')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED)
@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  @ApiOperation({ summary: 'Números das candidaturas e das vagas abertas' })
  @ApiZodResponse(HttpStatus.OK, insightsSchema)
  get(@CurrentUser() user: AuthenticatedUser): Promise<Insights> {
    return this.insights.get(user.id);
  }
}
