import {
  MigrationInterface,
  QueryRunner,
} from 'typeorm';

export class CreateProducts1765400000000
  implements MigrationInterface {

  name = 'CreateProducts1765400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "products" (
        "id" SERIAL NOT NULL,
        "sku" character varying(100) NOT NULL,
        "name" character varying(200) NOT NULL,
        "category" character varying(100) NOT NULL,
        "costPrice" numeric(12,2) NOT NULL DEFAULT 0,
        "salePrice" numeric(12,2) NOT NULL DEFAULT 0,
        "stock" integer NOT NULL DEFAULT 0,
        "minStockAlert" integer NOT NULL DEFAULT 0,
        "imageUrl" character varying(2048),
        "attributes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "productionOrigin" character varying(20),
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_products_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_products_sku" UNIQUE ("sku"),
        CONSTRAINT "CHK_products_cost" CHECK ("costPrice" >= 0),
        CONSTRAINT "CHK_products_sale" CHECK ("salePrice" >= 0),
        CONSTRAINT "CHK_products_stock" CHECK ("stock" >= 0),
        CONSTRAINT "CHK_products_min_stock" CHECK ("minStockAlert" >= 0),
        CONSTRAINT "CHK_products_origin" CHECK (
          "productionOrigin" IS NULL OR
          "productionOrigin" IN ('in_house', 'outsourced')
        )
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "products"
    `);
  }
}
