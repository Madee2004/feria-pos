import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

import { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { MailService } from '../mail/mail.service.js';
import { VerificationService } from './verification.service.js';
import {
  VerificationCode,
  VerificationPurpose,
} from './verification-code.entity.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

@Injectable()
export class PasswordRecoveryService {
  private readonly logger = new Logger(PasswordRecoveryService.name);
  private readonly codeSecret: string;

  constructor(
    private readonly usersService: UsersService,
    private readonly verificationService: VerificationService,
    private readonly mailService: MailService,
    private readonly config: ConfigService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {
    const secret = config.get<string>('VERIFICATION_CODE_SECRET');

    if (!secret || secret.length < 32) {
      throw new Error('VERIFICATION_CODE_SECRET no configurada.');
    }

    this.codeSecret = secret;
  }

  async forgotPassword(email: string) {
    const message =
      'Si existe una cuenta verificada con ese correo, ' +
      'recibirás instrucciones de recuperación.';

    const user = await this.usersService.findByEmail(email);

    if (!user || !user.emailVerifiedAt) {
      return { message };
    }

    try {
      const code = await this.verificationService.createCode(
        user.id,
        VerificationPurpose.PASSWORD_RESET,
      );

      await this.mailService.sendPasswordResetCode(
        user.email,
        code,
      );
    } catch (error) {
      this.logger.warn(
        'No se pudo completar una solicitud de recuperación.',
      );
      void error;
    }

    return { message };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const email = dto.email.trim().toLowerCase();

    const passwordHash = await bcrypt.hash(
      dto.newPassword,
      12,
    );

    const updated = await this.dataSource.transaction(
      async (manager): Promise<boolean> => {
        const user = await manager
          .getRepository(User)
          .createQueryBuilder('user')
          .where('user.email = :email', { email })
          .setLock('pessimistic_write')
          .getOne();

        if (!user || !user.emailVerifiedAt) {
          return false;
        }

        const record = await manager
          .getRepository(VerificationCode)
          .createQueryBuilder('code')
          .where('code.userId = :userId', {
            userId: user.id,
          })
          .andWhere('code.purpose = :purpose', {
            purpose: VerificationPurpose.PASSWORD_RESET,
          })
          .andWhere('code.usedAt IS NULL')
          .orderBy('code.createdAt', 'DESC')
          .addOrderBy('code.id', 'DESC')
          .setLock('pessimistic_write')
          .getOne();

        if (
          !record ||
          record.expiresAt.getTime() <= Date.now() ||
          record.attempts >= 5
        ) {
          return false;
        }

        const receivedHash = createHmac(
          'sha256',
          this.codeSecret,
        )
          .update(
            `${user.id}:${VerificationPurpose.PASSWORD_RESET}:${dto.code}`,
          )
          .digest('hex');

        const valid = timingSafeEqual(
          Buffer.from(record.codeHash, 'hex'),
          Buffer.from(receivedHash, 'hex'),
        );

        if (!valid) {
          record.attempts += 1;
          await manager.save(record);
          return false;
        }

        record.usedAt = new Date();
        await manager.save(record);

        await manager
          .createQueryBuilder()
          .update(User)
          .set({
            passwordHash,
            tokenVersion: () => '"tokenVersion" + 1',
          })
          .where('id = :id', { id: user.id })
          .execute();

        return true;
      },
    );

    if (!updated) {
      throw new BadRequestException(
        'Código inválido o vencido.',
      );
    }

    return {
      message: 'Contraseña actualizada correctamente.',
    };
  }
}
