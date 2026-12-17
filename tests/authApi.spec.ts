import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError, loginUser } from '../src/services/api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('login API request', () => {
  it('sends the CAPTCHA token with login credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: 'access-token',
          user: {
            id: 8,
            email: 'person@example.com',
            name: 'Person',
            username: 'person',
            businessName: 'Person Studio',
          },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await loginUser(
      'person@example.com',
      'StrongPass1!',
      'turnstile-token',
    );

    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/auth/login');
    expect(JSON.parse(String(options?.body))).toEqual({
      identifier: 'person@example.com',
      password: 'StrongPass1!',
      turnstileToken: 'turnstile-token',
    });
  });

  it('preserves the generic authentication status for attempt warnings', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ message: 'Credenciales incorrectas.' }),
          { status: 401 },
        ),
      ),
    );

    await expect(
      loginUser('unknown@example.com', 'wrong', 'token'),
    ).rejects.toMatchObject({
      status: 401,
      message: 'Credenciales incorrectas.',
    } satisfies Partial<AuthApiError>);
  });
});
