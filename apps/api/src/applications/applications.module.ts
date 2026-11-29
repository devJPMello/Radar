import { Module } from '@nestjs/common';

import { ApplicationsService } from './applications.service';
import { BoardController } from './board.controller';
import { BoardService } from './board.service';
import { JobActionsController } from './job-actions.controller';

@Module({
  controllers: [JobActionsController, BoardController],
  providers: [ApplicationsService, BoardService],
})
export class ApplicationsModule {}
