import {
    Injectable,
    BadRequestException,
} from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
import { MailService } from '../mail/mail.service.js';
import { VerificationService } from './verification.service.js';
import { VerificationPurpose } from './verification-code.entity.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';

@Injectable()
export class EmailActivationService {
    constructor(
        private readonly usersService: UsersService,
        private readonly verificationService: VerificationService,
        private readonly mailService: MailService,
    ) { }

    async requestCode(email: string) {
        const normalizedEmail = email.trim().toLowerCase();
        const message =
            'Si la cuenta existe y está pendiente de activación, ' +
            'recibirás un código por correo.';

        const user = await this.usersService.findByEmail(
            normalizedEmail,
        );

        if (!user || user.emailVerifiedAt) {
            return { message };
        }

        try {
            const code = await this.verificationService.createCode(
                user.id,
                VerificationPurpose.EMAIL_VERIFICATION,
            );

            await this.mailService.sendVerificationCode(
                user.email,
                code,
            );
        } catch (error) {
            console.error(
                '[EMAIL VERIFICATION] Error:',
                error instanceof Error ? error.message : error,
            );
        }

        return { message };
    }

    async verifyEmail(dto: VerifyEmailDto) {
        const email = dto.email.trim().toLowerCase();
        const user = await this.usersService.findByEmail(email);

        if (!user || user.emailVerifiedAt) {
            throw new BadRequestException(
                'Código inválido o cuenta no disponible.',
            );
        }

        await this.verificationService.consumeCode(
            user.id,
            VerificationPurpose.EMAIL_VERIFICATION,
            dto.code,
        );

        await this.usersService.markEmailVerified(user.id);

        return {
            message: 'Correo verificado correctamente.',
        };
    }
}