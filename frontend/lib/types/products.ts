import {
  type ProductAllergen,
  type ProductIngredient,
  type ServingUnit
} from '@/lib/types/product';

export type ProductFormState = {
  name: string;
  category: string;
  price: string;
  stock: string;
  description: string;
  imageUrl: string;
  /** What one serving includes, e.g. "6" + "pcs". Both blank = none. */
  servingQty: string;
  servingUnit: ServingUnit | '';
  /** Bundle Deal (Promo category): the items one bundle includes. */
  bundleItems: Array<{productId: string; qty: number}>;
  prepTimeMinutes: string;
  /** Minimum notice in hours ('' = use the category's). */
  minNoticeHours: string;
  ingredients: ProductIngredient[];
  allergens: ProductAllergen[];
  isAvailable: boolean;
  pointsCost: string;
  /** Sold only through dated Holiday Pre-orders. */
  preOrderOnly: boolean;
  isPreOrder: 'yes' | 'no';
  preOrderPurchaseLimit: string;
  /** YYYY-MM-DD for <input type="date">. */
  preOrderDeadline: string;
  /** How many batches the owner wants ("1".."4") — drives the row count. */
  preOrderBatchCount: string;
  /** One row per batch; times are "HH:MM", stock is a raw input string. */
  preOrderBatches: Array<{
    startTime: string;
    endTime: string;
    stock: string;
  }>;
  promoType: 'percentage' | 'fixed_amount' | 'bundle';
  discountRate: string;
  discountAmount: string;
  promoStartDate: string;
  promoEndDate: string;
  isPromoActive: boolean;
  /** Per-customer cap as typed; '' = no limit. */
  promoPurchaseLimit: string;
};

export const emptyProductForm: ProductFormState = {
  name: '',
  category: '',
  price: '',
  stock: '',
  description: '',
  imageUrl: '',
  servingQty: '',
  servingUnit: '',
  bundleItems: [],
  prepTimeMinutes: '',
  minNoticeHours: '',
  ingredients: [],
  allergens: [],
  isAvailable: true,
  pointsCost: '',
  preOrderOnly: false,
  isPreOrder: 'no',
  preOrderPurchaseLimit: '',
  preOrderDeadline: '',
  preOrderBatchCount: '1',
  preOrderBatches: [{startTime: '', endTime: '', stock: ''}],
  promoType: 'percentage',
  discountRate: '',
  discountAmount: '',
  promoStartDate: '',
  promoEndDate: '',
  isPromoActive: true,
  promoPurchaseLimit: ''
};
