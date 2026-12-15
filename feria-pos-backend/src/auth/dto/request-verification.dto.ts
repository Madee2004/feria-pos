import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class RequestVerificationDto {
  @ApiProperty({ example: 'prueba@feriapos.com' })
  @IsEmail()
  email!: string;
}
