import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { User } from './users/user.entity.js';
import { Product } from './products/product.entity.js';
import { VerificationCode } from './auth/verification-code.entity.js';

if (!process.env.DATABASE_URL) {
  throw new Error(
    'Falta DATABASE_URL en las variables de entorno.',
  );
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [
    User,
    Product,
    VerificationCode,
  ],
  migrations: [
    'dist/migrations/*.js',
  ],
  migrationsTableName: 'migrations',
  synchronize: false,
  ssl: {
    rejectUnauthorized: false,
  },
});