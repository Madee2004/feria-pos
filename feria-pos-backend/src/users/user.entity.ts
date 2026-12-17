import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ unique: true })
  email!: string;

  @Column({ type: 'varchar', length: 40, nullable: true, unique: true })
  username!: string | null;

  @Column({ type: 'integer', default: 0 })
  failedLoginAttempts!: number;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null;

  @Column()
  name!: string;

  @Column({ type: 'varchar', length: 255 })
  businessName!: string;

  @Column()
  passwordHash!: string;

  @Column({
    type: 'timestamp',
    nullable: true,
  })
  emailVerifiedAt!: Date | null;

  @Column({
    type: 'integer',
    default: 0,
  })
  tokenVersion!: number;

  @CreateDateColumn()
  createdAt!: Date;
}