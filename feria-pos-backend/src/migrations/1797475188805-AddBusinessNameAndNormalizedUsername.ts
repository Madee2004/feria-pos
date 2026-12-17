import {
  MigrationInterface,
  QueryRunner,
} from 'typeorm';

export class AddBusinessNameAndNormalizedUsername1797475188805
  implements MigrationInterface {
  name = 'AddBusinessNameAndNormalizedUsername1797475188805';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const collisions: Array<{ count: string }> =
      await queryRunner.query(`
        SELECT COUNT(*) AS count
        FROM (
          SELECT LOWER("username")
          FROM public."users"
          WHERE "username" IS NOT NULL
          GROUP BY LOWER("username")
          HAVING COUNT(*) > 1
        ) AS username_collisions
      `);

    if (Number(collisions[0]?.count ?? 0) > 0) {
      throw new Error(
        'No se puede crear el índice de username: hay valores duplicados sin distinguir mayúsculas.',
      );
    }

    await queryRunner.query(`
      ALTER TABLE public."users"
      ADD COLUMN "businessName" character varying(255)
    `);

    await queryRunner.query(`
      UPDATE public."users"
      SET "businessName" = "name"
      WHERE "businessName" IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE public."users"
      ALTER COLUMN "businessName" SET NOT NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_users_username_lower_unique"
      ON public."users" (LOWER("username"))
      WHERE "username" IS NOT NULL
    `);
  }

  public async down(): Promise<void> {
    throw new Error(
      'Esta migración contiene nombres de emprendimiento definidos por usuarios; no se puede revertir sin perder esos datos.',
    );
  }
}
