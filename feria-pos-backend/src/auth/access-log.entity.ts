import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
@Entity('access_logs')
export class AccessLog {
  @PrimaryGeneratedColumn('increment') id!: number;
  @Column({ type: 'integer', nullable: true }) userId!: number | null;
  @Column({ type: 'varchar', length: 254 }) identifier!: string;
  @Column({ type: 'varchar', length: 32 }) event!: string;
  @Column({ type: 'varchar', length: 45, nullable: true }) ip!: string | null;
  @Column({ type: 'text', nullable: true }) browser!: string | null;
  @Column({ type: 'uuid', nullable: true }) sessionId!: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
}
