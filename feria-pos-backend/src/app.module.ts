import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ProductsModule } from './products/products.module.js';
import { MailModule } from './mail/mail.module.js';
import { User } from './users/user.entity.js';
import { Product } from './products/product.entity.js';
import { VerificationCode } from './auth/verification-code.entity.js';
import { AccessLog } from './auth/access-log.entity.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres' as const,
        url: process.env.DATABASE_URL,
        entities: [
          User,
          Product,
          VerificationCode,
          AccessLog,
        ],
        synchronize: false,
        ssl: {
          rejectUnauthorized: false,
        },
      }),
    }),
    UsersModule,
    AuthModule,
    ProductsModule,
    MailModule,
  ],
})
export class AppModule {}