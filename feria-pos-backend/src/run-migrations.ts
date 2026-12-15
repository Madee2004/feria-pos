
import { AppDataSource } from './data-source.js';

async function run() {
  await AppDataSource.initialize();

  try {
    const executed = await AppDataSource.runMigrations({
      transaction: 'all',
    });

    console.log(
      `Migraciones ejecutadas: ${executed.length}`,
    );

    for (const migration of executed) {
      console.log(`- ${migration.name}`);
    }
  } finally {
    await AppDataSource.destroy();
  }
}

run().catch((error: unknown) => {
  console.error('Error al ejecutar migraciones:', error);
  process.exitCode = 1;
});
