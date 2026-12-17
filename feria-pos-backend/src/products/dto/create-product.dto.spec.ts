import { validate } from 'class-validator';
import {
  CreateProductDto,
  ProductAttributeDto,
} from './create-product.dto.js';

function createDto(overrides: Partial<CreateProductDto> = {}) {
  return Object.assign(new CreateProductDto(), {
    sku: 'OTR-001',
    name: 'Producto genérico',
    category: 'Otros',
    costPrice: 0,
    salePrice: 10,
    stock: 0,
    minStockAlert: 0,
    ...overrides,
  });
}

describe('CreateProductDto', () => {
  it('accepts a valid SKU', async () => {
    expect(await validate(createDto({ sku: 'OTR-001' }))).toHaveLength(0);
  });

  it.each(['', '   '])('rejects an empty or whitespace-only SKU', async sku => {
    const errors = await validate(createDto({ sku }));
    const skuError = errors.find(error => error.property === 'sku');

    expect(skuError).toBeDefined();
    expect(Object.values(skuError?.constraints ?? {})).toContain(
      'El SKU es obligatorio.',
    );
  });

  it('accepts a generic product without category-specific attributes', async () => {
    expect(await validate(createDto())).toHaveLength(0);
  });

  it('reports an invalid attribute name as an attribute-name error', async () => {
    const attribute = Object.assign(new ProductAttributeDto(), {
      name: '   ',
      value: '44mm',
    });
    const errors = await validate(attribute);

    expect(errors.some(
      error =>
        error.property === 'name' &&
        Object.values(error.constraints ?? {}).includes(
          'El nombre del atributo es obligatorio.',
        ),
    )).toBe(true);
  });

  it.each([
    [{ name: '   ' }, 'name'],
    [{ category: '  ' }, 'category'],
    [{ costPrice: -1 }, 'costPrice'],
    [{ salePrice: -1 }, 'salePrice'],
    [{ stock: -1 }, 'stock'],
    [{ minStockAlert: -1 }, 'minStockAlert'],
  ])('rejects invalid required and numeric values', async (overrides, field) => {
    const errors = await validate(createDto(overrides));
    expect(errors.some(error => error.property === field)).toBe(true);
  });
});
