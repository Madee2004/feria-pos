import { afterEach, describe, expect, it } from 'vitest';
import { InventoryDB, seedInitialData } from '../src/db';

const databases: InventoryDB[] = [];

afterEach(async () => {
  await Promise.all(databases.splice(0).map(database => database.delete()));
});

function createDatabase(): InventoryDB {
  const database = new InventoryDB(`seed-${crypto.randomUUID()}`);
  databases.push(database);
  return database;
}

describe('initial local categories', () => {
  it('adds Otros when existing categories are present without overwriting them', async () => {
    const database = createDatabase();
    await database.open();
    const customFields = [{
      name: 'Material propio',
      type: 'text' as const,
      options: [],
    }];
    await database.categories.add({
      name: 'Personalizada',
      fields: customFields,
    });

    await seedInitialData(database);

    expect(await database.categories.toArray()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Personalizada',
          fields: customFields,
        }),
        expect.objectContaining({ name: 'Otros', fields: [] }),
      ]),
    );
  });

  it('keeps an existing case-insensitive Otros category unchanged', async () => {
    const database = createDatabase();
    await database.open();
    const customFields = [{
      name: 'Formato custom',
      type: 'text' as const,
      options: [],
    }];
    await database.categories.add({
      name: 'otros',
      fields: customFields,
    });

    await seedInitialData(database);

    const otherCategories = (await database.categories.toArray())
      .filter(category => category.name.trim().toLowerCase() === 'otros');
    expect(otherCategories).toHaveLength(1);
    expect(otherCategories[0].fields).toEqual(customFields);
  });
});
