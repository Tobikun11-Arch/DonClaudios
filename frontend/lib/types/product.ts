import {type PreOrderBatch} from '@/lib/preOrder/preOrder';

export type ProductIngredient = {
  name: string;
  iconKey: string;
};

/**
 * An allergen key: a built-in ("peanut", "pork"…) or one the owner added.
 * Labels and icons come from `useAllergenCatalog()`.
 */
export type ProductAllergen = string;

/** "What one serving includes" units (display only, never stock). */
export const SERVING_UNITS = ['pcs', 'slices', 'cups', 'g', 'ml', 'kg', 'pax'] as const;
export type ServingUnit = (typeof SERVING_UNITS)[number];

export const SERVING_UNIT_LABELS: Record<ServingUnit, string> = {
  pcs: 'pieces',
  slices: 'slices',
  cups: 'cups',
  g: 'grams',
  ml: 'ml',
  kg: 'kg',
  pax: 'pax (people)'
};

export type Product = {
  _id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  stockUnit?: string;
  description?: string;
  imageUrl?: string;
  /** What one serving includes, e.g. 6 pcs. Both set or both null. */
  servingQty?: number | null;
  servingUnit?: ServingUnit | null;
  /**
   * Bundle Deal (Promo category, promoType "bundle"): what one bundle holds.
   * Its `stock` is worked out by the server from these items' stock.
   */
  bundleItems?: Array<{productId: string; qty: number}> | null;
  prepTimeMinutes?: number | null;
  /** Own minimum notice in hours (null = the category's). */
  minNoticeHours?: number | null;
  ingredients?: ProductIngredient[];
  allergens?: ProductAllergen[];
  isAvailable: boolean;
  pointsCost?: number | null;
  /**
   * Sold only through dated Holiday Pre-orders: hidden from the menu, the
   * counter and inventory.
   */
  preOrderOnly?: boolean;
  /** Pre-order: only in the 4 eligible categories, signed-in customers only. */
  isPreOrder?: boolean;
  /**
   * Max quantity one customer may order per pre-order DAY (all batches share
   * the allowance). Whole number >= 1.
   */
  preOrderPurchaseLimit?: number | null;
  /** Instant the pre-order DAY ends (end of the owner's chosen day, UTC+8). */
  preOrderDeadline?: string | null;
  /** The batch windows within that day; each owns its own stock. */
  preOrderBatches?: PreOrderBatch[] | null;
  /**
   * Server-computed allowance for the signed-in customer. `null` for guests
   * or non-pre-order products.
   */
  preOrderOrderedToday?: number | null;
  /** How many more this customer may still order today (null = unknown). */
  preOrderRemainingAllowance?: number | null;
  promoType?: 'percentage' | 'fixed_amount' | 'bundle';
  discountRate?: number;
  discountAmount?: number;
  promoStartDate?: string;
  promoEndDate?: string;
  isPromoActive?: boolean;
  /** Max one customer may buy while the promo runs (null = no limit). */
  promoPurchaseLimit?: number | null;
  /** Signed-in customer's count so far (null for guests). */
  promoOrderedCount?: number | null;
  /** How many more this customer may still buy; set only when there is a limit. */
  promoRemainingAllowance?: number | null;
  createdBy: string | {firstName: string; lastName: string} | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ListProductsResponse = {
  products: Product[];
};

export type GetProductResponse = {
  product: Product;
};

export type CreateProductBody = {
  name: string;
  category: string;
  price: number;
  stock: number;
  description?: string;
  imageUrl?: string;
  servingQty?: number | null;
  servingUnit?: ServingUnit | null;
  bundleItems?: Array<{productId: string; qty: number}> | null;
  prepTimeMinutes?: number | null;
  /** Own minimum notice in hours (null = the category's). */
  minNoticeHours?: number | null;
  ingredients?: ProductIngredient[];
  allergens?: ProductAllergen[];
  isAvailable?: boolean;
  pointsCost?: number | null;
  preOrderOnly?: boolean;
  isPreOrder?: boolean;
  preOrderPurchaseLimit?: number | null;
  preOrderDeadline?: string | null;
  /** Sent as `{startTime, endTime, stock}[]`; `sold` is server-managed. */
  preOrderBatches?: Array<{
    startTime: string;
    endTime: string;
    stock: number;
  }> | null;
  promoType?: 'percentage' | 'fixed_amount' | 'bundle';
  discountRate?: number;
  discountAmount?: number;
  promoStartDate?: string;
  promoEndDate?: string;
  isPromoActive?: boolean;
  promoPurchaseLimit?: number | null;
};

export type CreateProductResponse = {
  product: Product;
};

export type UpdateProductBody = Partial<CreateProductBody>;

export type UpdateProductResponse = {
  product: Product;
};

export type DeleteProductResponse = {
  message: string;
};
