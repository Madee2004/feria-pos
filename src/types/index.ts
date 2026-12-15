export type SupplyUnitType =
  | 'sheet_bundle'
  | 'weight'
  | 'volume'
  | 'length'
  | 'area'
  | 'unit';

export interface MaterialSupply {
  id?: number;
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStockAlert: number;
  imageUrl?: string;
  attributes: ProductAttribute[];
  createdAt: string;
  productionOrigin?: ProductionOrigin;

  // Sincronización
  syncId?: string;
  serverId?: number;
  syncStatus?: 'pending' | 'synced' | 'error';
  updatedAt?: string;

  // Nuevos campos opcionales
  color?: string;
  properties?: Record<string, string>;
}

export interface ImportedProductInput {
  name: string;
  sku?: string;
  category?: string;
  price: number;
  stock: number;
  cost?: number;
  imageUrl?: string;
}

export interface Machinery {
  id?: number;
  name: string;
  purchasePrice: number;
  estimatedLifespanUses: number;
  depreciationPerUse: number;
  type: 'printer' | 'cutter' | 'badge_press' | 'other';
}

export type ProductionOrigin = 'in_house' | 'outsourced';

export interface OutsourcedConfig {
  pricingMode: 'per_sheet' | 'per_unit';
  sheetFormat?: string;
  sheetCost?: number;
  unitsPerSheet?: number;
  directUnitCost?: number;
}

export interface InHouseConfig {
  sheetSupplyId?: number;
  laminateSupplyId?: number;
  unitsPerSheet?: number;
  selectedMachineryIds?: number[];
  laborSeconds?: number;
  hourlyWage?: number;
}

export interface SheetYieldEntry {
  sheet: string;
  yield: number;
}

export interface VariantOption {
  label: string;
  mode?: 'direct_cost' | 'sheet_yield' | 'fractional_supply';
  defaultCost?: number;
  baseSheetFormat?: string;
  baseYield?: number;
  extraYields?: SheetYieldEntry[];
  linkedSupplyId?: number;
}

export interface CategoryField {
  name: string;
  type: 'select' | 'text' | 'number';
  options: string[];
  variantOptions?: VariantOption[];
  defaultValue?: string;
}

export type CostingMethod =
  | 'sheet'
  | 'unit'
  | 'materials'
  | 'batch';

export interface CategoryConfig {
  id?: number;
  name: string;
  fields: CategoryField[];

  // Opcional: categorías anteriores siguen funcionando
  costingMethod?: CostingMethod;
}

export interface ProductAttribute {
  name: string;
  value: string;
}

export interface Product {
  id?: number;
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStockAlert: number;
  imageUrl?: string;
  attributes: ProductAttribute[];
  createdAt: string;
  productionOrigin?: ProductionOrigin;
  ownerId?: number;
  serverId?: number;
  syncStatus?: 'pending' | 'synced' | 'error';
  updatedAt?: string;
  syncId?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  subtotal: number;
}

export interface Sale {
  id?: number;
  ownerId: number;
  syncId: string;
  items: CartItem[];
  total: number;
  paymentMethod: 'efectivo' | 'qr';
  timestamp: string;
  syncedWithBackend: boolean;
}

export interface User {
  id?: number;
  email: string;
  name: string;
  role?: string;
  createdAt?: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface LoginCredentials {
  email: string;
  password: string;
}
