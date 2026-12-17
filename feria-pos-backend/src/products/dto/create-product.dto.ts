import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ProductAttributeDto {
  @ApiProperty({ example: 'Tamaño' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'El nombre del atributo es obligatorio.',
  })
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: '44mm' })
  @IsString()
  @MaxLength(500)
  value!: string;
}

export class CreateProductDto {
  @ApiProperty({ example: 'PIN-044-001' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'El SKU es obligatorio.' })
  @MaxLength(100)
  sku!: string;

  @ApiProperty({ example: 'Pin de personaje' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'El nombre del producto es obligatorio.' })
  @MaxLength(200)
  name!: string;

  @ApiProperty({ example: 'Pines' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'La categoría es obligatoria.' })
  @MaxLength(100)
  category!: string;

  @ApiProperty({ example: 2.5 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999.99)
  costPrice!: number;

  @ApiProperty({ example: 5 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999.99)
  salePrice!: number;

  @ApiProperty({ example: 50 })
  @IsInt()
  @Min(0)
  stock!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(0)
  minStockAlert!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(2048)
  imageUrl?: string | null;

  @ApiPropertyOptional({ type: [ProductAttributeDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductAttributeDto)
  attributes?: ProductAttributeDto[];

  @ApiPropertyOptional({
    enum: ['in_house', 'outsourced'],
  })
  @IsOptional()
  @IsEnum(['in_house', 'outsourced'])
  productionOrigin?: 'in_house' | 'outsourced';

  @ApiPropertyOptional({
    description: 'Identificador único para sincronización',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsOptional()
  @IsUUID('4')
  syncId?: string;
}
