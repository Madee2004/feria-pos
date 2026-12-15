import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';
import * as bcrypt from 'bcrypt';
import { EmailActivationService } from './email-activation.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly emailActivationService: EmailActivationService,
  ) { }

  async register(email: string, name: string, pass: string) {
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await this.usersService.findByEmail(
      normalizedEmail,
    );

    if (existing) {
      throw new ConflictException(
        'Este correo electrónico ya está registrado.',
      );
    }

    const passwordHash = await bcrypt.hash(pass, 12);

    const newUser = await this.usersService.create({
      email: normalizedEmail,
      name: name.trim(),
      passwordHash,
      emailVerifiedAt: null,
      tokenVersion: 0,
    });
    await this.emailActivationService.requestCode(newUser.email);
    return {
      message:
        'Cuenta creada. Debes verificar tu correo electrónico para activarla.',
      requiresVerification: true,
      email: newUser.email,
    };
  }

  async login(email: string, pass: string) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.usersService.findByEmail(
      normalizedEmail,
    );

    if (!user) {
      throw new UnauthorizedException(
        'Credenciales incorrectas.',
      );
    }

    const isMatch = await bcrypt.compare(
      pass,
      user.passwordHash,
    );

    if (!isMatch) {
      throw new UnauthorizedException(
        'Credenciales incorrectas.',
      );
    }

    if (!user.emailVerifiedAt) {
      throw new UnauthorizedException(
        'Debes verificar tu correo electrónico antes de iniciar sesión.',
      );
    }

    const payload = {
      sub: user.id,
      email: user.email,
      tokenVersion: user.tokenVersion,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    };
  }
}
