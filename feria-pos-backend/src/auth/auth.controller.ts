import { Controller, Post, Body, HttpCode, HttpStatus, Req, UseGuards, Get, Patch } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { TurnstileService } from './turnstile.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { CurrentUser, type AuthenticatedUser } from './current-user.decorator.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
function metadata(req: Request) {
  // req.ip requiere configurar trust proxy solo para los proxies conocidos.
  return { ip: req.ip ?? null, browser: req.get('user-agent') ?? null };
}
@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService, private readonly turnstileService: TurnstileService) {}
  @Post('register') @ApiOperation({ summary: 'Registrar un nuevo usuario' }) @ApiBody({ type: RegisterDto })
  @ApiResponse({ status: 201, description: 'Usuario registrado correctamente.' })
  async register(@Body() body: RegisterDto) {
    await this.turnstileService.verify(
      body.turnstileToken,
      'register',
    );
    return this.authService.register(body.email, body.name, body.password, body.username);
  }
  @Post('login') @HttpCode(HttpStatus.OK) @ApiOperation({ summary: 'Iniciar sesión' }) @ApiBody({ type: LoginDto })
  async login(@Body() body: LoginDto, @Req() req: Request) {
    await this.turnstileService.verify(
      body.turnstileToken,
      'login',
    );
    const { ip, browser } = metadata(req);
    return this.authService.login(body.identifier, body.password, ip, browser);
  }
  @Get('profile') @UseGuards(JwtAuthGuard) @ApiBearerAuth()
  @ApiOperation({ summary: 'Consultar el perfil de la cuenta autenticada' })
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getProfile(user.id);
  }
  @Patch('profile') @UseGuards(JwtAuthGuard) @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar el perfil de la cuenta autenticada' })
  @ApiBody({ type: UpdateProfileDto })
  async updateProfile(
    @Body() body: UpdateProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.authService.updateProfile(user.id, body);
  }
  @Post('logout') @HttpCode(HttpStatus.OK) @UseGuards(JwtAuthGuard) @ApiBearerAuth()
  @ApiOperation({ summary: 'Registrar salida de sesión' })
  async logout(@Req() req: Request & { user?: { id?: number; userId?: number; sub?: number; sessionId?: string } }) {
    const { ip, browser } = metadata(req);
    const user = req.user;
    const id = user?.id ?? user?.userId ?? user?.sub;
    if (!id) return { message: 'No se pudo identificar la sesión.' };
    return this.authService.logout(id, user?.sessionId, ip, browser);
  }
}
