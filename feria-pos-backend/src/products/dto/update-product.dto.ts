import {
  ApiProperty,
  PartialType,
  OmitType,
} from '@nestjs/swagger';
import { IsDateString } from 'class-validator';
import { CreateProductDto } from './create-product.dto.js';

export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['syncId'] as const),
) {
  @ApiProperty({
    description: 'Versión updatedAt del producto leída por el cliente.',
    example: '2026-01-01T00:00:00.000Z',
  })
  @IsDateString()
  expectedUpdatedAt!: string;
}