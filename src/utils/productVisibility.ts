import type { Product } from '../types';

export function isActiveProduct(
  product: Pick<Product, 'deletedAt'>,
): boolean {
  return !product.deletedAt;
}
