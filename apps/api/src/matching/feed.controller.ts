import { Controller, Get, HttpStatus, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type Feed, type FeedQuery, feedQuerySchema, feedSchema } from '@radar/shared';

import { type AuthenticatedUser, CurrentUser } from '../auth/authenticated-user';
import { ApiErrors, ApiZodQuery, ApiZodResponse } from '../common/zod/zod-openapi';
import { ZodValidationPipe } from '../common/zod/zod-validation.pipe';
import { FeedService } from './feed.service';

@ApiTags('feed')
@ApiBearerAuth()
@ApiErrors(HttpStatus.UNAUTHORIZED)
@Controller('feed')
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  @Get()
  @ApiOperation({
    summary: 'Vagas compatíveis, ordenadas pelo score',
    description:
      'Exclui o que não passa pelos filtros eliminatórios das preferências. ' +
      '`pendingAnalysis` conta as vagas que ainda não foram analisadas.',
  })
  @ApiZodQuery(feedQuerySchema)
  @ApiZodResponse(HttpStatus.OK, feedSchema)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(feedQuerySchema)) query: FeedQuery,
  ): Promise<Feed> {
    return this.feed.list(user.id, query);
  }
}
