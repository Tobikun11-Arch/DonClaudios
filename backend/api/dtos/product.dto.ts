import {z} from 'zod';
import {STOCK_UNITS} from '../models/Category.model';
import {SERVING_UNITS} from '../models/Product.model';

/** Allergen keys; product.service checks each one against the catalog. */
export type ProductAllergen = string;

export const productIngredient = z.object({
  name: z.string().min(1).max(80),
  iconKey: z.string().min(1).max(64)
});

/**
 * One pre-order batch. Only the wall-clock window and its stock come from
 * the client — `sold` is maintained server-side and is never accepted here.
 */
export const preOrderBatchDto = z.object({
  startTime: z.string().trim().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  endTime: z.string().trim().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  stock: z.coerce.number().int().min(1)
});

export const createProductDto = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  price: z.coerce.number().min(0),
  stock: z.coerce.number().int().min(0),
  stockUnit: z.enum(STOCK_UNITS).optional(),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  // "What one serving includes" (e.g. 6 pcs). Display only, not stock.
  // null/'' clears; product.service keeps the pair all-or-nothing.
  servingQty: z.preprocess(
    value => (value === '' || value === null ? null : value),
    z.coerce.number().positive().max(9999).nullable().optional()
  ),
  servingUnit: z.preprocess(
    value => (value === '' || value === null ? null : value),
    z.enum(SERVING_UNITS).nullable().optional()
  ),
  prepTimeMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  // Bundle Deal contents (Promo category, promoType "bundle"); null clears.
  bundleItems: z
    .array(z.object({productId: z.string().min(1), qty: z.coerce.number().int().min(1).max(99)}))
    .max(30)
    .nullable()
    .optional(),
  // Own minimum notice in hours; null/'' = use the category's.
  minNoticeHours: z.preprocess(
    value => (value === '' || value === null ? null : value),
    z.coerce.number().int().min(0).max(72).nullable().optional()
  ),
  ingredients: z.array(productIngredient).max(50).optional(),
  allergens: z.array(z.string().trim().min(1).max(40)).max(40).optional(),
  isAvailable: z.coerce.boolean().optional(),
  pointsCost: z.preprocess(
    value => (value === '' || value === null ? null : value),
    z.coerce.number().int().min(0).nullable().optional()
  ),
  promoType: z.enum(['percentage', 'fixed_amount', 'bundle']).optional(),
  discountRate: z.preprocess(
    value => (value === '' || value === null ? undefined : value),
    z.coerce.number().min(0).max(100).optional()
  ),
  discountAmount: z.preprocess(
    value => (value === '' || value === null ? undefined : value),
    z.coerce.number().min(0).optional()
  ),
  promoStartDate: z.string().optional(),
  promoEndDate: z.string().optional(),
  isPromoActive: z.coerce.boolean().optional(),
  // Per-customer cap for a Promo item; '' / null clears it.
  promoPurchaseLimit: z.preprocess(
    value => (value === '' || value === null ? null : value),
    z.coerce.number().int().min(1).max(999).nullable().optional()
  ),
  // Pre-order fields. The cross-field rules (eligible category, limit > 0,
  // deadline required and not in the past) are enforced in product.service
  // so the checks stay next to the database write.
  //
  // The deadline is accepted as a raw string on purpose: it may be a
  // bare 'YYYY-MM-DD' from <input type="date">, and converting that to the
  // correct end-of-day instant is done once, in preOrder.ts.
  // Sold only through dated Holiday Pre-orders (hidden from the regular menu).
  preOrderOnly: z.boolean().optional(),
  isPreOrder: z.coerce.boolean().optional(),
  preOrderPurchaseLimit: z.preprocess(
    value => (value === '' || value === null ? null : value),
    z.coerce.number().int().min(1).nullable().optional()
  ),
  preOrderDeadline: z.preprocess(
    value => (value === '' || value === null ? null : value),
    z.string().nullable().optional()
  ),
  // null clears every batch (pre-order off); undefined means "not touched"
  // on a partial update so existing batches carry over.
  preOrderBatches: z.preprocess(
    value => (value === '' ? null : value),
    z.array(preOrderBatchDto).max(7).nullable().optional()
  )
});

export type CreateProductDto = z.infer<typeof createProductDto>;

export const updateProductDto = createProductDto.partial();

export type UpdateProductDto = z.infer<typeof updateProductDto>;
