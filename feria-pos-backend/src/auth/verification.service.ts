import {
    Injectable,
    BadRequestException,
    InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
    createHmac,
    randomInt,
    timingSafeEqual,
} from 'node:crypto';

import {
    VerificationCode,
    VerificationPurpose,
} from './verification-code.entity.js';

@Injectable()
export class VerificationService {
    private readonly secret: string;
    private readonly codeLifetimeMs = 10 * 60 * 1000;
    private readonly resendDelayMs = 60 * 1000;
    private readonly maxAttempts = 5;

    constructor(
        @InjectRepository(VerificationCode)
        private readonly codes: Repository<VerificationCode>,
        config: ConfigService,
    ) {
        const secret = config.get<string>(
            'VERIFICATION_CODE_SECRET',
        );

        if (!secret || secret.length < 32) {
            throw new Error(
                'VERIFICATION_CODE_SECRET debe tener al menos 32 caracteres.',
            );
        }

        this.secret = secret;
    }

    private generateCode(): string {
        return randomInt(0, 1_000_000)
            .toString()
            .padStart(6, '0');
    }

    private hashCode(
        userId: number,
        purpose: VerificationPurpose,
        code: string,
    ): string {
        return createHmac('sha256', this.secret)
            .update(`${userId}:${purpose}:${code}`)
            .digest('hex');
    }

    async createCode(
        userId: number,
        purpose: VerificationPurpose,
    ): Promise<string> {
        const code = this.generateCode();
        const codeHash = this.hashCode(userId, purpose, code);

        await this.codes.manager.transaction(async (manager) => {
            // Bloquear el usuario para serializar solicitudes simultáneas.
            await manager.query(
                'SELECT id FROM users WHERE id = $1 FOR UPDATE',
                [userId],
            );

            // Comparar fechas directamente en PostgreSQL.
            const recentCodes = await manager.query(
                `
            SELECT id
            FROM verification_codes
            WHERE "userId" = $1
              AND purpose = $2
              AND "createdAt" > (
                  CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
                  - INTERVAL '60 seconds'
              )
            LIMIT 1
            `,
                [userId, purpose],
            );

            if (recentCodes.length > 0) {
                throw new BadRequestException(
                    'Espera 60 segundos antes de solicitar otro código.',
                );
            }

            // Invalidar los códigos anteriores.
            await manager
                .createQueryBuilder()
                .update(VerificationCode)
                .set({ usedAt: new Date() })
                .where('"userId" = :userId', { userId })
                .andWhere('purpose = :purpose', { purpose })
                .andWhere('"usedAt" IS NULL')
                .execute();

            // Crear el nuevo código.
            await manager.save(
                VerificationCode,
                manager.create(VerificationCode, {
                    userId,
                    purpose,
                    codeHash,
                    expiresAt: new Date(
                        Date.now() + this.codeLifetimeMs,
                    ),
                    attempts: 0,
                    usedAt: null,
                }),
            );
        });

        return code;
    }



    async consumeCode(
        userId: number,
        purpose: VerificationPurpose,
        code: string,
    ): Promise<void> {
        if (!/^\d{6}$/.test(code)) {
            throw new BadRequestException('Código inválido o vencido.');
        }

        const valid = await this.codes.manager.transaction(
            async (manager): Promise<boolean> => {
                const record = await manager
                    .getRepository(VerificationCode)
                    .createQueryBuilder('verification')
                    .where('verification.userId = :userId', { userId })
                    .andWhere('verification.purpose = :purpose', { purpose })
                    .andWhere('verification.usedAt IS NULL')
                    .orderBy('verification.createdAt', 'DESC')
                    .addOrderBy('verification.id', 'DESC')
                    .setLock('pessimistic_write')
                    .getOne();

                if (
                    !record ||
                    record.expiresAt.getTime() <= Date.now() ||
                    record.attempts >= this.maxAttempts
                ) {
                    return false;
                }

                const expected = Buffer.from(record.codeHash, 'hex');
                const received = Buffer.from(
                    this.hashCode(userId, purpose, code),
                    'hex',
                );

                if (!timingSafeEqual(expected, received)) {
                    await manager.increment(
                        VerificationCode,
                        { id: record.id },
                        'attempts',
                        1,
                    );
                    return false;
                }

                record.usedAt = new Date();
                await manager.save(record);
                return true;
            },
        );

        if (!valid) {
            throw new BadRequestException('Código inválido o vencido.');
        }
    }

}
