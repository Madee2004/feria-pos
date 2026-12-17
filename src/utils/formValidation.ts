export interface ProductFormValues {
  name: string;
  category: string;
  sku: string;
  costPrice: string | number;
  salePrice: string | number;
  stock: string | number;
  minStockAlert: string | number;
}

function isMoney(value: string | number, allowZero: boolean): boolean {
  const raw = String(value).trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(raw)) return false;
  const parsed = Number(value);
  return (
    raw !== '' &&
    Number.isFinite(parsed) &&
    (allowZero ? parsed >= 0 : parsed > 0) &&
    parsed <= 9999999999.99 &&
    Math.abs(parsed * 100 - Math.round(parsed * 100)) < 1e-8
  );
}

export function validateProductForm(
  values: ProductFormValues,
): string | null {
  if (!values.name.trim()) return 'El nombre del producto es obligatorio.';
  if (values.name.trim().length > 200) {
    return 'El nombre del producto no puede superar 200 caracteres.';
  }
  if (!values.category.trim()) return 'Selecciona una categoría.';
  if (values.category.trim().length > 100) {
    return 'La categoría no puede superar 100 caracteres.';
  }
  if (values.sku.trim().length > 100) {
    return 'El SKU no puede superar 100 caracteres.';
  }
  if (!isMoney(values.costPrice, true)) {
    return 'El costo debe ser un número válido, no negativo y con máximo dos decimales.';
  }
  if (!isMoney(values.salePrice, false)) {
    return 'El precio de venta debe ser mayor a cero y tener máximo dos decimales.';
  }

  const stock = Number(values.stock);
  const minStockAlert = Number(values.minStockAlert);
  if (
    String(values.stock).trim() === '' ||
    !/^-?\d+$/.test(String(values.stock).trim()) ||
    !Number.isSafeInteger(stock) ||
    stock < 0
  ) {
    return 'El stock debe ser un número entero igual o mayor a cero.';
  }
  if (
    String(values.minStockAlert).trim() === '' ||
    !/^-?\d+$/.test(String(values.minStockAlert).trim()) ||
    !Number.isSafeInteger(minStockAlert) ||
    minStockAlert < 0
  ) {
    return 'La alerta de stock debe ser un entero igual o mayor a cero.';
  }

  return null;
}

export interface SupplyFormValues {
  name: string;
  category: string;
  purchaseCost: string;
  capacity: string;
}

export function validateSupplyForm(
  values: SupplyFormValues,
): string | null {
  if (!values.name.trim()) return 'El nombre del insumo es obligatorio.';
  if (values.name.trim().length > 200) {
    return 'El nombre del insumo no puede superar 200 caracteres.';
  }
  if (!values.category.trim()) return 'La categoría es obligatoria.';
  if (values.category.trim().length > 100) {
    return 'La categoría no puede superar 100 caracteres.';
  }

  const cost = Number(values.purchaseCost);
  if (
    values.purchaseCost.trim() === '' ||
    !/^-?\d+(?:\.\d{1,2})?$/.test(values.purchaseCost.trim()) ||
    !Number.isFinite(cost) ||
    cost < 0 ||
    cost > 9999999999.99
  ) {
    return 'El costo debe ser un número válido igual o mayor a cero.';
  }

  const capacity = Number(values.capacity);
  if (
    values.capacity.trim() === '' ||
    !/^\d+(?:\.\d{1,6})?$/.test(values.capacity.trim()) ||
    !Number.isFinite(capacity) ||
    capacity <= 0 ||
    capacity > 9999999999.99
  ) {
    return 'La cantidad comprada debe ser un número mayor a cero.';
  }

  return null;
}
