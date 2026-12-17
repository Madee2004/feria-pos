import { describe, expect, it } from 'vitest';
import {
  validateProductForm,
  validateSupplyForm,
} from '../src/utils/formValidation';

const validProduct = {
  name: 'Producto genérico',
  category: 'Otros',
  sku: 'OTR-001',
  costPrice: '0',
  salePrice: '12.50',
  stock: '0',
  minStockAlert: '0',
};

describe('product form validation', () => {
  it('allows generic products in Otros without category attributes', () => {
    expect(validateProductForm(validProduct)).toBeNull();
  });

  it.each([
    [{ ...validProduct, name: '  ' }, 'nombre'],
    [{ ...validProduct, salePrice: '-1' }, 'precio de venta'],
    [{ ...validProduct, stock: '1.5' }, 'stock debe ser un número entero'],
    [{ ...validProduct, costPrice: '1.234' }, 'máximo dos decimales'],
    [{ ...validProduct, salePrice: '1e2' }, 'precio de venta'],
  ])('rejects invalid product values with a useful message', (values, message) => {
    expect(validateProductForm(values)).toContain(message);
  });
});

describe('supply form validation', () => {
  it('requires a valid nonnegative cost and positive capacity', () => {
    expect(validateSupplyForm({
      name: 'Papel',
      category: 'Papelería',
      purchaseCost: '25',
      capacity: '100',
    })).toBeNull();

    expect(validateSupplyForm({
      name: 'Papel',
      category: 'Papelería',
      purchaseCost: '-1',
      capacity: '100',
    })).toContain('costo');

    expect(validateSupplyForm({
      name: 'Papel',
      category: 'Papelería',
      purchaseCost: '25',
      capacity: '0',
    })).toContain('cantidad comprada');
  });
});
