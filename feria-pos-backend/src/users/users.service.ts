import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) { }

  async findById(id: number): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id },
    });
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: {
        email: email.trim().toLowerCase(),
      },
    });
  }

  async findByIdentifier(identifier: string): Promise<User | null> {
    const value = identifier.trim().toLowerCase();
    return this.userRepository.findOne({ where: [{ email: value }, { username: value }] });
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { username: username.trim().toLowerCase() } });
  }

  // Incremento atómico para peticiones concurrentes.
  async registerFailedLogin(id: number): Promise<User | null> {
    await this.userRepository.query(`
      UPDATE users SET
        "failedLoginAttempts" = CASE
          WHEN "lockedUntil" IS NOT NULL AND "lockedUntil" <= NOW() THEN 1
          ELSE "failedLoginAttempts" + 1 END,
        "lockedUntil" = CASE
          WHEN (CASE WHEN "lockedUntil" IS NOT NULL AND "lockedUntil" <= NOW() THEN 1
                ELSE "failedLoginAttempts" + 1 END) >= 3
          THEN NOW() + INTERVAL '15 minutes' ELSE NULL END
      WHERE id = $1 AND ("lockedUntil" IS NULL OR "lockedUntil" <= NOW())
    `, [id]);
    return this.findById(id);
  }

  async resetFailedLogin(id: number): Promise<void> {
    await this.userRepository.update(id, { failedLoginAttempts: 0, lockedUntil: null });
  }

  async create(userData: Partial<User>): Promise<User> {
    const user = this.userRepository.create({
      ...userData,
      email: userData.email?.trim().toLowerCase(),
    });

    try {
      return await this.userRepository.save(user);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'El correo electrónico o nombre de usuario ya está registrado.',
        );
      }
      throw error;
    }
  }

  async updateProfile(
    id: number,
    changes: { username?: string; businessName?: string },
  ): Promise<User> {
    if (!changes.username && !changes.businessName) {
      throw new BadRequestException(
        'Debes indicar un nombre de usuario o de emprendimiento.',
      );
    }

    const user = await this.findById(id);

    if (!user) {
      throw new NotFoundException('No se encontró la cuenta.');
    }

    if (changes.username !== undefined) {
      const username = changes.username.trim().toLowerCase();
      const duplicates: Array<{ id: number }> =
        await this.userRepository.query(
          `SELECT id
           FROM "users"
           WHERE LOWER("username") = $1 AND id <> $2
           LIMIT 1`,
          [username, id],
        );

      if (duplicates.length > 0) {
        throw new ConflictException(
          'Este nombre de usuario ya está registrado.',
        );
      }

      user.username = username;
    }

    if (changes.businessName !== undefined) {
      user.businessName = changes.businessName.trim();
    }

    try {
      return await this.userRepository.save(user);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'Este nombre de usuario ya está registrado.',
        );
      }

      throw error;
    }
  }

  async markEmailVerified(id: number): Promise<void> {
    await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        emailVerifiedAt: new Date(),
      })
      .where('id = :id', { id })
      .andWhere('"emailVerifiedAt" IS NULL')
      .execute();
  }
  async updatePassword(
    id: number,
    passwordHash: string,
  ): Promise<void> {
    await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        passwordHash,
        tokenVersion: () => '"tokenVersion" + 1',
      })
      .where('id = :id', { id })
      .execute();
  }

  private isUniqueViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }

    const driverError = (
      error as { driverError?: { code?: string } }
    ).driverError;

    return driverError?.code === '23505';
  }
}
