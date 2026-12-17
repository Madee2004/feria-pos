import { validate } from 'class-validator';
import { RegisterDto } from './register.dto.js';

function createDto(username?: unknown): RegisterDto {
  return Object.assign(new RegisterDto(), {
    email: 'person@example.com',
    name: 'Feria',
    password: 'StrongPass1!',
    turnstileToken: 'captcha-token',
    ...(username === undefined ? {} : { username }),
  });
}

describe('RegisterDto username', () => {
  it.each(['abc', 'a'.repeat(40), 'A1_user'])(
    'accepts a valid username (%s)',
    async (username) => {
      const errors = await validate(createDto(username));

      expect(errors).toHaveLength(0);
    },
  );

  it.each([
    undefined,
    'ab',
    'a'.repeat(41),
    '1user',
    '_user',
    'user-name',
    'user name',
  ])('rejects invalid username %s', async (username) => {
    const errors = await validate(createDto(username));
    const usernameErrors = errors.find(
      (error) => error.property === 'username',
    );

    expect(usernameErrors).toBeDefined();
    expect(Object.values(usernameErrors?.constraints ?? {})).not.toHaveLength(
      0,
    );
  });

  it('rejects a whitespace-only display name', async () => {
    const errors = await validate(
      Object.assign(createDto('seller'), { name: '   ' }),
    );
    expect(errors.some(error => error.property === 'name')).toBe(true);
  });
});
