import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

export class DeleteProductDto {
  @ApiProperty({
    description: 'Versión updatedAt del producto leída por el cliente.',
    example: '2026-01-01T00:00:00.000Z',
  })
  @IsDateString()
  expectedUpdatedAt!: string;
}
