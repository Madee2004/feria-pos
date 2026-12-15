import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { EmailActivationService } from './email-activation.service.js';
import { RequestVerificationDto } from './dto/request-verification.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';

@ApiTags('Verificación de correo')
@Controller('auth')
export class EmailVerificationController {
  constructor(
    private readonly activationService: EmailActivationService,
  ) {}

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Solicitar código de activación por correo',
  })
  @ApiResponse({
    status: 200,
    description: 'Solicitud procesada.',
  })
  requestVerification(
    @Body() dto: RequestVerificationDto,
  ) {
    return this.activationService.requestCode(dto.email);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activar cuenta mediante código de correo',
  })
  @ApiResponse({
    status: 200,
    description: 'Correo verificado.',
  })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.activationService.verifyEmail(dto);
  }
}
