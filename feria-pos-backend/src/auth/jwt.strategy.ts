import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../users/users.service.js';

interface JwtPayload {
  sub: number;
  email: string;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(
  Strategy,
  'jwt',
) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    const secret = configService.get<string>('JWT_SECRET');

    if (!secret || secret.length < 32) {
      throw new Error(
        'JWT_SECRET no está configurada correctamente.',
      );
    }

    super({
      jwtFromRequest:
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: JwtPayload) {
    if (
      !Number.isInteger(payload.sub) ||
      payload.sub <= 0
    ) {
      throw new UnauthorizedException(
        'Token inválido.',
      );
    }

    const user = await this.usersService.findById(
      payload.sub,
    );

    if (!user) {
      throw new UnauthorizedException(
        'Usuario no encontrado.',
      );
    }

    if (!user.emailVerifiedAt) {
      throw new UnauthorizedException(
        'Cuenta pendiente de verificación.',
      );
    }

    if (
      !Number.isInteger(payload.tokenVersion) ||
      payload.tokenVersion !== user.tokenVersion
    ) {
      throw new UnauthorizedException(
        'La sesión ya no es válida. Inicia sesión nuevamente.',
      );
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      username: user.username,
      businessName: user.businessName,
    };
  }
}