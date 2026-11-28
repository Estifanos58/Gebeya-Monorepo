import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import * as cookieParser from 'cookie-parser';
import * as express from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';

function resolveAllowedOrigins(): string[] {
  const raw = [process.env.CORS_ORIGINS, process.env.FRONTEND_URL]
    .filter((v): v is string => Boolean(v && v.trim().length > 0))
    .join(',');

  const parsed = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (parsed.length > 0) {
    return Array.from(new Set(parsed));
  }

  return ['http://localhost:4200', 'http://localhost:3000'];
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });

  const allowedOrigins = resolveAllowedOrigins();
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  });

  const options = new DocumentBuilder()
    .setTitle('Gebeya Multi-Vendor Marketplace API')
    .setDescription(
      'Modernized NestJS backend supporting the Gebeya 3D marketplace, multi-vendor checkout, SKU inventory, 3D/model-view metadata, and vendor studio.',
    )
    .setVersion('2.0')
    .addBearerAuth()
    .addCookieAuth('accessToken')
    .build();

  const document = SwaggerModule.createDocument(app, options);
  SwaggerModule.setup('api-docs', app, document);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useLogger(new Logger());
  app.use(cookieParser());

  const uploadsDir = path.resolve(
    process.env.UPLOADS_DIR ?? path.join(process.cwd(), 'uploads'),
  );
  fs.mkdirSync(path.join(uploadsDir, 'models'), { recursive: true });
  app.use('/uploads', express.static(uploadsDir));

  const assetsDir =
    process.env.ASSETS_DIR ??
    path.resolve(process.cwd(), '../frontend/public/assets');
  if (fs.existsSync(assetsDir)) {
    app.use('/assets', express.static(assetsDir));
  }

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
bootstrap();
