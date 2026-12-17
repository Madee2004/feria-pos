import {
  getUserProfile,
  registerUser,
  updateUserProfile,
} from '../../../src/services/api.js';

describe('registerUser', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends every required field to POST /auth/register', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        message: 'Cuenta creada.',
        requiresVerification: true,
        email: 'person@example.com',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await registerUser(
      'person@example.com',
      'Feria',
      'feria_user',
      'StrongPass1!',
      'captcha-token',
    );

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/register$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          email: 'person@example.com',
          name: 'Feria',
          username: 'feria_user',
          password: 'StrongPass1!',
          turnstileToken: 'captcha-token',
        }),
      }),
    );
  });

  it('fetches the authenticated account profile', async () => {
    const profile = {
      id: 8,
      email: 'person@example.com',
      name: 'Account name',
      username: 'seller_8',
      businessName: 'Seller Studio',
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => profile,
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getUserProfile('access-token')).resolves.toEqual(
      profile,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/profile$/),
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer access-token',
        }),
      }),
    );
  });

  it('updates the authenticated profile with PATCH', async () => {
    const profile = {
      id: 8,
      email: 'person@example.com',
      name: 'Account name',
      username: 'seller_new',
      businessName: 'New Studio',
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => profile,
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      updateUserProfile('access-token', {
        username: 'seller_new',
        businessName: 'New Studio',
      }),
    ).resolves.toEqual(profile);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/profile$/),
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          username: 'seller_new',
          businessName: 'New Studio',
        }),
        headers: expect.objectContaining({
          Authorization: 'Bearer access-token',
        }),
      }),
    );
  });
});
