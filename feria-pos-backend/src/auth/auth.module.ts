import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UsersModule } from '../users/users.module.js';
import { MailModule } from '../mail/mail.module.js';

import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtStrategy } from './jwt.strategy.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

import { VerificationCode } from './verification-code.entity.js';
import { VerificationService } from './verification.service.js';
import { EmailActivationService } from './email-activation.service.js';
import { EmailVerificationController } from './email-verification.controller.js';

import { PasswordRecoveryService } from './password-recovery.service.js';
import { PasswordRecoveryController } from './password-recovery.controller.js';

import { TurnstileService } from './turnstile.service.js';
import { AccessLog } from './access-log.entity.js';
import { AccessLogService } from './access-log.service.js';

@Module({
  imports: [
    UsersModule,
    MailModule,
    TypeOrmModule.forFeature([VerificationCode, AccessLog]),
    PassportModule.register({
      defaultStrategy: 'jwt',
    }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET');

        if (!secret || secret.length < 32) {
          throw new Error(
            'JWT_SECRET debe tener al menos 32 caracteres.',
          );
        }

        return {
          secret,
          signOptions: {
            expiresIn: '7d',
          },
        };
      },
    }),
  ],
  controllers: [
    AuthController,
    EmailVerificationController,
    PasswordRecoveryController,
  ],
  providers: [
    AuthService,
    JwtStrategy,
    JwtAuthGuard,
    VerificationService,
    EmailActivationService,
    PasswordRecoveryService,
    TurnstileService,
    AccessLogService,
  ],
  exports: [
    AuthService,
    JwtAuthGuard,
  ],
})
export class AuthModule {}
