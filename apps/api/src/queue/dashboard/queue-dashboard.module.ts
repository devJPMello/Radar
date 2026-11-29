import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { QUEUES } from '../queue.module';
import { AdminBasicAuth } from './admin-basic-auth';

export const DASHBOARD_ROUTE = '/admin/queues';

@Module({
  providers: [AdminBasicAuth],
  exports: [AdminBasicAuth],
})
class DashboardAuthModule {}

const queueNames = Object.values(QUEUES);

/** Painel de acompanhamento das filas (Bull Board). */
@Module({
  imports: [
    BullModule.registerQueue(...queueNames.map((name) => ({ name }))),
    BullBoardModule.forRootAsync({
      imports: [DashboardAuthModule],
      inject: [AdminBasicAuth],
      useFactory: (auth: AdminBasicAuth) => ({
        route: DASHBOARD_ROUTE,
        adapter: ExpressAdapter,
        middleware: auth.middleware,
      }),
    }),
    BullBoardModule.forFeature(...queueNames.map((name) => ({ name, adapter: BullMQAdapter }))),
  ],
})
export class QueueDashboardModule {}
