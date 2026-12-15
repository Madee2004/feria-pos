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

  @Column()
  name!: string;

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