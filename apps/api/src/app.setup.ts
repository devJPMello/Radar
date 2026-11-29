import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { Express } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';

import type { Env } from './config/env';

/** Configuração HTTP compartilhada entre a aplicação e os testes e2e. */
export function setupApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.useLogger(app.get(Logger));
  // Atrás de um proxy, é isto que faz `request.ip` ser o de quem pede.
  (app.getHttpAdapter().getInstance() as Express).set(
    'trust proxy',
    config.get('TRUST_PROXY_HOPS', { infer: true }),
  );
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: new URL(config.get('WEB_ORIGIN', { infer: true })).origin,
    credentials: true,
  });
  app.enableShutdownHooks();

  const document = new DocumentBuilder()
    .setTitle('Radar API')
    .setDescription('Agregador de vagas de tecnologia')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, document));
}
