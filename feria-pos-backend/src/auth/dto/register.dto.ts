
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  Matches,
} from 'class-validator';

export class RegisterDto {
  @IsEmail({}, {
    message: 'Debes ingresar un correo electrónico válido.',
  })
  email: string;

  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(/^[a-zA-Z][a-zA-Z0-9_]*$/, { message: 'El usuario debe comenzar con letra y contener solo letras, números o guion bajo.' })
  username: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsString()
  @MinLength(8, {
    message: 'La contraseña debe tener al menos 8 caracteres.',
  })
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, {
    message:
      'La contraseña debe incluir mayúscula, minúscula, número y símbolo.',
  })
  password: string;
  @IsString()
  @IsNotEmpty({
    message: 'Debes completar la verificación CAPTCHA.',
  })
  @MaxLength(2048)
  turnstileToken: string;
}
