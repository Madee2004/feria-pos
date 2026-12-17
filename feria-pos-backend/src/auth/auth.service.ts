import { Injectable, UnauthorizedException, ConflictException, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { UsersService } from '../users/users.service.js';
import type { User } from '../users/user.entity.js';
import * as bcrypt from 'bcrypt';
import { EmailActivationService } from './email-activation.service.js';
import { AccessLogService } from './access-log.service.js';
@Injectable()
export class AuthService {
  constructor(private readonly usersService: UsersService, private readonly jwtService: JwtService,
    private readonly emailActivationService: EmailActivationService, private readonly logs: AccessLogService) {}
  async register(email: string, name: string, pass: string, username: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();
    if (await this.usersService.findByEmail(normalizedEmail)) throw new ConflictException('Este correo electrónico ya está registrado.');
    if (await this.usersService.findByUsername(normalizedUsername)) throw new ConflictException('Este nombre de usuario ya está registrado.');
    const cleanName = name.trim();
    const passwordHash = await bcrypt.hash(pass, 12);
    const newUser = await this.usersService.create({ email: normalizedEmail, username: normalizedUsername,
      name: cleanName, businessName: cleanName, passwordHash, emailVerifiedAt: null, tokenVersion: 0 });
    await this.emailActivationService.requestCode(newUser.email);
    return { message: 'Cuenta creada. Debes verificar tu correo electrónico para activarla.', requiresVerification: true, email: newUser.email };
  }
  async login(identifier: string, pass: string, ip: string | null, browser: string | null) {
    const normalized = identifier.trim().toLowerCase();
    const user = await this.usersService.findByIdentifier(normalized);
    if (!user) {
      // No revelar si la cuenta existe. Añadir limitador por IP en el proxy/API.
      await this.logs.record('LOGIN_FAILED', normalized, null, ip, browser);
      throw new UnauthorizedException('Credenciales incorrectas.');
    }
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      await this.logs.record('LOGIN_BLOCKED', normalized, user.id, ip, browser);
      throw new HttpException({ message: 'Cuenta bloqueada temporalmente. Intenta nuevamente más tarde.', lockedUntil: user.lockedUntil.toISOString() }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const isMatch = await bcrypt.compare(pass, user.passwordHash);
    if (!isMatch) {
      const updated = await this.usersService.registerFailedLogin(user.id);
      await this.logs.record('LOGIN_FAILED', normalized, user.id, ip, browser);
      if (updated?.lockedUntil && updated.lockedUntil.getTime() > Date.now()) {
        await this.logs.record('LOGIN_BLOCKED', normalized, user.id, ip, browser);
        throw new HttpException({ message: 'Tres intentos incorrectos. Cuenta bloqueada durante 15 minutos.', lockedUntil: updated.lockedUntil.toISOString() }, HttpStatus.TOO_MANY_REQUESTS);
      }
      throw new UnauthorizedException('Credenciales incorrectas.');
    }
    if (!user.emailVerifiedAt) throw new UnauthorizedException('Debes verificar tu correo electrónico antes de iniciar sesión.');
    await this.usersService.resetFailedLogin(user.id);
    const sessionId = randomUUID();
    const payload = { sub: user.id, email: user.email, tokenVersion: user.tokenVersion, sessionId };
    await this.logs.record('INGRESO', user.username ?? user.email, user.id, ip, browser, sessionId);
    return { accessToken: this.jwtService.sign(payload), user: { id: user.id, email: user.email, name: user.name, username: user.username, businessName: user.businessName } };
  }
  async getProfile(userId: number) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('No se encontró la cuenta.');
    return this.profileOf(user);
  }
  async updateProfile(userId: number, changes: { username?: string; businessName?: string }) {
    const user = await this.usersService.updateProfile(userId, changes);
    return this.profileOf(user);
  }
  private profileOf(user: User) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      username: user.username,
      businessName: user.businessName,
    };
  }
  async logout(userId: number, sessionId: string | undefined, ip: string | null, browser: string | null) {
    const user = await this.usersService.findById(userId);
    if (user) await this.logs.record('SALIDA', user.username ?? user.email, user.id, ip, browser, sessionId ?? null);
    return { message: 'Salida registrada.' };
  }
}
