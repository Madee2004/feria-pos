import {
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';

export interface ProductAttribute {
  name: string;
  value: string;
}

@Entity('products')
@Index('UQ_products_user_sku', ['userId', 'sku'], {
  unique: true,
})
@Index('UQ_products_user_sync_id', ['userId', 'syncId'], {
  unique: true,
})
export class Product {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer' })
  userId!: number;

  @Column({ type: 'uuid', nullable: true })
  syncId!: string | null;

  @Column({ type: 'varchar', length: 100 })
  sku!: string;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 100 })
  category!: string;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  costPrice!: number;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  salePrice!: number;

  @Column({ type: 'integer', default: 0 })
  stock!: number;

  @Column({ type: 'integer', default: 0 })
  minStockAlert!: number;

  @Column({
    type: 'varchar',
    length: 2048,
    nullable: true,
  })
  imageUrl!: string | null;

  @Column({
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  attributes!: ProductAttribute[];

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  productionOrigin!: 'in_house' | 'outsourced' | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamp', nullable: true })
  deletedAt!: Date | null;
}
