
import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly provider: string;
  private readonly resend?: Resend;
  private readonly transporter?: nodemailer.Transporter;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    this.provider = config.get<string>('MAIL_PROVIDER') ?? 'resend';

    if (this.provider === 'gmail') {
      const user = config.get<string>('GMAIL_USER');
      const password = config.get<string>('GMAIL_APP_PASSWORD');

      if (!user || !password) {
        throw new Error(
          'Faltan GMAIL_USER o GMAIL_APP_PASSWORD en .env',
        );
      }

      this.from = `"Feria POS" <${user}>`;

      this.transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: {
          user,
          pass: password,
        },
      });
    } else if (this.provider === 'resend') {
      const apiKey = config.get<string>('RESEND_API_KEY');
      const from = config.get<string>('MAIL_FROM');

      if (!apiKey || !from) {
        throw new Error(
          'Faltan RESEND_API_KEY o MAIL_FROM en .env',
        );
      }

      this.resend = new Resend(apiKey);
      this.from = from;
    } else {
      throw new Error(`Proveedor de correo no soportado: ${this.provider}`);
    }
  }

  async sendVerificationCode(
    email: string,
    code: string,
  ): Promise<void> {
    await this.sendCode(
      email,
      'Verifica tu cuenta de Feria POS',
      'Tu código de verificación es:',
      code,
    );
  }

  async sendPasswordResetCode(
    email: string,
    code: string,
  ): Promise<void> {
    await this.sendCode(
      email,
      'Recuperación de contraseña - Feria POS',
      'Tu código para recuperar tu contraseña es:',
      code,
    );
  }

  private async sendCode(
    email: string,
    subject: string,
    description: string,
    code: string,
  ): Promise<void> {
    const text =
      `${description}\n\n${code}\n\n` +
      'Este código vence en 10 minutos.\n' +
      'Si no solicitaste este código, ignora este mensaje.';

    try {
      if (this.provider === 'gmail') {
        await this.transporter!.sendMail({
          from: this.from,
          to: email,
          subject,
          text,
        });
      } else {
        const result = await this.resend!.emails.send({
          from: this.from,
          to: [email],
          subject,
          text,
        });

        if (result.error) {
          throw new Error(result.error.message);
        }
      }

      this.logger.log(`Correo enviado mediante ${this.provider}`);
    } catch (error) {
      this.logger.error(
        'Error al enviar correo:',
        error instanceof Error ? error.message : String(error),
      );

      throw new InternalServerErrorException(
        'No se pudo enviar el correo electrónico.',
      );
    }
  }
}
