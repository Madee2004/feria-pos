import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateProfileDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString({ message: 'El nombre de usuario debe ser texto.' })
  @MinLength(3, {
    message: 'El nombre de usuario debe tener al menos 3 caracteres.',
  })
  @MaxLength(40, {
    message: 'El nombre de usuario no puede superar 40 caracteres.',
  })
  @Matches(/^[a-zA-Z][a-zA-Z0-9_]*$/, {
    message:
      'El nombre de usuario debe comenzar con una letra y contener solo letras, números o guion bajo.',
  })
  username?: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString({ message: 'El nombre del emprendimiento debe ser texto.' })
  @IsNotEmpty({
    message: 'El nombre del emprendimiento no puede estar vacío.',
  })
  @Matches(/\S/, {
    message: 'El nombre del emprendimiento no puede estar vacío.',
  })
  @MaxLength(255, {
    message:
      'El nombre del emprendimiento no puede superar 255 caracteres.',
  })
  businessName?: string;
}
