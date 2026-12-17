import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface TurnstileResponse {
  success: boolean;
  'error-codes'?: string[];
  hostname?: string;
  action?: string;
  challenge_ts?: string;
}

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);
  private readonly secretKey: string;
  private readonly expectedHostname: string | undefined;

  constructor(private readonly config: ConfigService) {
    const secret = this.config.get<string>('TURNSTILE_SECRET_KEY');

    if (!secret) {
      throw new Error('Falta TURNSTILE_SECRET_KEY en .env');
    }

    this.secretKey = secret;
    this.expectedHostname = this.config.get<string>(
      'TURNSTILE_EXPECTED_HOSTNAME',
    );
  }

  async verify(
    token: string,
    expectedAction: 'register' | 'login',
  ): Promise<void> {
    if (!token || token.length > 2048) {
      throw new BadRequestException('Completa la verificación CAPTCHA.');
    }

    const form = new URLSearchParams({
      secret: this.secretKey,
      response: token,
    });

    let result: TurnstileResponse;

    try {
      const response = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form,
          signal: AbortSignal.timeout(10000),
        },
      );

      if (!response.ok) {
        throw new Error(`Cloudflare respondió HTTP ${response.status}`);
      }

      result = (await response.json()) as TurnstileResponse;
    } catch (error) {
      this.logger.error(
        'Error consultando Turnstile',
        error instanceof Error ? error.message : String(error),
      );

      throw new ServiceUnavailableException(
        'No se pudo validar el CAPTCHA. Inténtalo nuevamente.',
      );
    }

    if (!result.success) {
      this.logger.warn(
        `Turnstile rechazó el token: ${(result['error-codes'] ?? []).join(', ')}`,
      );

      throw new BadRequestException(
        'CAPTCHA inválido o vencido. Inténtalo nuevamente.',
      );
    }

    const challengeTime = Date.parse(result.challenge_ts ?? '');
    const now = Date.now();
    if (
      !Number.isFinite(challengeTime) ||
      challengeTime > now + 30_000 ||
      now - challengeTime > 5 * 60_000
    ) {
      throw new BadRequestException(
        'CAPTCHA vencido. Regenera la verificación e inténtalo nuevamente.',
      );
    }

    if (
      this.expectedHostname &&
      result.hostname !== this.expectedHostname
    ) {
      throw new BadRequestException(
        'El CAPTCHA no corresponde a esta aplicación.',
      );
    }

    if (result.action !== expectedAction) {
      throw new BadRequestException(
        'La verificación CAPTCHA no corresponde a esta acción.',
      );
    }
  }
}
