
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);


  const allowedOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:8081',
    'http://localhost:8082',
    'https://feria-pos-one.vercel.app',
    ...(process.env.FRONTEND_URL ?? '')
      .split(',')
      .map(origin => origin.trim())
      .filter(Boolean),
  ];

  app.enableCors({
    origin: [...new Set(allowedOrigins)],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });


  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Feria POS API')
    .setDescription(
      'API REST para gestión de inventario, ventas y usuarios.'
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const swaggerDocument = SwaggerModule.createDocument(
    app,
    swaggerConfig,
  );

  SwaggerModule.setup(
    'api/docs',
    app,
    swaggerDocument,
  );

  const port = Number(process.env.PORT) || 3000;

  await app.listen(port);

  console.log(`Feria POS API: http://localhost:${port}`);
  console.log(`Swagger: http://localhost:${port}/api/docs`);
}

await bootstrap();
