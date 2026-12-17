import { validate } from 'class-validator';
import { UpdateProfileDto } from './update-profile.dto.js';

function createDto(
  values: Partial<UpdateProfileDto>,
): UpdateProfileDto {
  return Object.assign(new UpdateProfileDto(), values);
}

describe('UpdateProfileDto', () => {
  it('accepts username and businessName updates', async () => {
    const errors = await validate(
      createDto({
        username: 'seller_2',
        businessName: 'Seller Studio',
      }),
    );

    expect(errors).toHaveLength(0);
  });

  it.each([
    'ab',
    '1seller',
    '_seller',
    'seller-name',
    'a'.repeat(41),
  ])('rejects invalid username %s', async (username) => {
    const errors = await validate(createDto({ username }));

    expect(errors.some((error) => error.property === 'username')).toBe(
      true,
    );
  });

  it('rejects an empty or oversized business name', async () => {
    const emptyNameErrors = await validate(
      createDto({ businessName: ' ' }),
    );
    const longNameErrors = await validate(
      createDto({ businessName: 'a'.repeat(256) }),
    );

    expect(
      emptyNameErrors.some(
        (error) => error.property === 'businessName',
      ),
    ).toBe(true);
    expect(
      longNameErrors.some(
        (error) => error.property === 'businessName',
      ),
    ).toBe(true);
  });

  it('rejects null values instead of treating them as omitted', async () => {
    const errors = await validate(
      createDto({
        username: null as unknown as string,
        businessName: null as unknown as string,
      }),
    );

    expect(errors).toHaveLength(2);
  });
});
