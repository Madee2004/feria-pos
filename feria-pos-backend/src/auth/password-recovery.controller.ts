import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { PasswordRecoveryService } from './password-recovery.service.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

@ApiTags('Recuperación de contraseña')
@Controller('auth')
export class PasswordRecoveryController {
  constructor(
    private readonly recoveryService: PasswordRecoveryService,
  ) {}

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Solicitar código para recuperar contraseña',
  })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.recoveryService.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cambiar contraseña con código de verificación',
  })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.recoveryService.resetPassword(dto);
  }
}
