import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { User } from './users/user.entity.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        url: process.env.DATABASE_URL,
        entities: [User],
        synchronize: true, // Crea automáticamente la tabla 'users' en Neon
        ssl: {
          rejectUnauthorized: false, // Necesario para conexiones SSL de Neon DB
        },
      }),
    }),
    UsersModule,
    AuthModule,
  ],
})
export class AppModule {}