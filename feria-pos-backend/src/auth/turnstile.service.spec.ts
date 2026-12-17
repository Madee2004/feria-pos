import { ConfigService } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import { TurnstileService } from './turnstile.service.js';

function providerResponse(body: unknown): Response {
  return {
    ok: true,
    json: async () => body,
  } as Response;
}

describe('TurnstileService', () => {
  const config = {
    get: vi.fn((key: string) => {
      if (key === 'TURNSTILE_SECRET_KEY') return 'server-secret';
      if (key === 'TURNSTILE_EXPECTED_HOSTNAME') {
        return 'feria-pos-one.vercel.app';
      }
      return undefined;
    }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('accepts a fresh token only for its configured action and hostname', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      providerResponse({
        success: true,
        hostname: 'feria-pos-one.vercel.app',
        action: 'login',
        challenge_ts: new Date().toISOString(),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const service = new TurnstileService(
      config as unknown as ConfigService,
    );

    await expect(
      service.verify('single-use-token', 'login'),
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0][1]?.body)).toContain(
      'response=single-use-token',
    );
  });

  it('rejects expired challenges and action mismatches', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(providerResponse({
        success: true,
        hostname: 'feria-pos-one.vercel.app',
        action: 'register',
        challenge_ts: new Date(
          Date.now() - 6 * 60_000,
        ).toISOString(),
      }))
      .mockResolvedValueOnce(providerResponse({
        success: true,
        hostname: 'feria-pos-one.vercel.app',
        action: 'register',
        challenge_ts: new Date().toISOString(),
      }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new TurnstileService(
      config as unknown as ConfigService,
    );

    await expect(
      service.verify('expired-token', 'register'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.verify('wrong-action-token', 'login'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a provider-reported reused token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        providerResponse({
          success: true,
          hostname: 'feria-pos-one.vercel.app',
          action: 'register',
          challenge_ts: new Date().toISOString(),
        }),
      )
      .mockResolvedValueOnce(
        providerResponse({
          success: false,
          'error-codes': ['timeout-or-duplicate'],
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const service = new TurnstileService(
      config as unknown as ConfigService,
    );

    await service.verify('reused-token', 'register');
    await expect(
      service.verify('reused-token', 'register'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
