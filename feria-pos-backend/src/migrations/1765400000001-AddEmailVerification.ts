import {
  MigrationInterface,
  QueryRunner,
} from 'typeorm';

export class AddEmailVerification1765400000001
  implements MigrationInterface {
  name = 'AddEmailVerification1765400000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN "emailVerifiedAt" TIMESTAMP NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN "tokenVersion" integer NOT NULL DEFAULT 0
    `);

    await queryRunner.query(`
      CREATE TABLE "verification_codes" (
        "id" SERIAL NOT NULL,
        "userId" integer NOT NULL,
        "purpose" character varying(30) NOT NULL,
        "codeHash" character varying(64) NOT NULL,
        "expiresAt" TIMESTAMP NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        "usedAt" TIMESTAMP NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_verification_codes"
          PRIMARY KEY ("id"),
        CONSTRAINT "FK_verification_codes_user"
          FOREIGN KEY ("userId")
          REFERENCES "users"("id")
          ON DELETE CASCADE,
        CONSTRAINT "CHK_verification_purpose"
          CHECK ("purpose" IN (
            'email_verification',
            'password_reset'
          )),
        CONSTRAINT "CHK_verification_attempts"
          CHECK ("attempts" >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_verification_user_purpose_created"
      ON "verification_codes"
      ("userId", "purpose", "createdAt")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "verification_codes"
    `);

    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN "tokenVersion"
    `);

    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN "emailVerifiedAt"
    `);
  }
}
