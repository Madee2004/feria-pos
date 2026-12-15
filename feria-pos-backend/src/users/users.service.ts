import { Injectable } from '@nestjs/common';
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

  async create(userData: Partial<User>): Promise<User> {
    const user = this.userRepository.create({
      ...userData,
      email: userData.email?.trim().toLowerCase(),
    });

    return this.userRepository.save(user);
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
}
