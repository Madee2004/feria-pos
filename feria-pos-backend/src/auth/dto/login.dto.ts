import {
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
export class LoginDto {
  @IsString() @IsNotEmpty() @MaxLength(254) identifier!: string;
  @IsString() @IsNotEmpty() password!: string;
  @IsString() @IsNotEmpty() @MaxLength(2048) turnstileToken!: string;
}
