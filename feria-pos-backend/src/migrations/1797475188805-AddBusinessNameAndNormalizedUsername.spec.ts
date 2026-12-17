import type { QueryRunner } from 'typeorm';
import { AddBusinessNameAndNormalizedUsername1797475188805 } from './1797475188805-AddBusinessNameAndNormalizedUsername.js';

describe('AddBusinessNameAndNormalizedUsername migration', () => {
  it('checks username collisions, backfills businessName only when null, and adds normalized uniqueness', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce([{ count: '0' }])
      .mockResolvedValue(undefined);
    const migration = new AddBusinessNameAndNormalizedUsername1797475188805();

    await migration.up({ query } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledTimes(5);
    expect(query.mock.calls[0][0]).toContain(
      'HAVING COUNT(*) > 1',
    );
    expect(query.mock.calls[2][0]).toContain(
      'WHERE "businessName" IS NULL',
    );
    expect(query.mock.calls[4][0]).toContain(
      'LOWER("username")',
    );
  });

  it('stops before changing the schema when username collisions exist', async () => {
    const query = vi.fn().mockResolvedValueOnce([{ count: '1' }]);
    const migration = new AddBusinessNameAndNormalizedUsername1797475188805();

    await expect(
      migration.up({ query } as unknown as QueryRunner),
    ).rejects.toThrow('hay valores duplicados');
    expect(query).toHaveBeenCalledTimes(1);
  });
});
