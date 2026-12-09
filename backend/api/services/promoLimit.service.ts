import type {ClientSession} from 'mongoose';
import {ApiError} from '../utils/error';
import {productRepository} from '../repositories/product.repository';
import {orderRepository} from '../repositories/order.repository';
import {orderItemRepository} from '../repositories/orderItem.repository';

/**
 * Promo purchase limit: the owner caps how many of one Promo item a customer
 * may buy while the promo runs. Counts every non-cancelled order the customer
 * placed since the promo started. Guests have no history, so for them the
 * limit caps a single order.
 */

type PromoLike = {
  _id?: unknown;
  name?: string | null;
  promoPurchaseLimit?: number | null;
  promoStartDate?: Date | string | null;
};

function limitOf(product: PromoLike): number | null {
  const limit = product.promoPurchaseLimit;
  return typeof limit === 'number' && Number.isInteger(limit) && limit >= 1 ? limit : null;
}

/** Units of each limited promo this customer already ordered during the promo. */
export async function promoOrderedByProduct(
  customerId: string | undefined,
  products: PromoLike[],
  session?: ClientSession
): Promise<Map<string, number>> {
  const totals = new Map<string, number>();
  const limited = products.filter(p => p._id != null && limitOf(p) != null);
  if (!customerId || limited.length === 0) return totals;

  const startById = new Map(
    limited.map(p => [String(p._id), p.promoStartDate ? new Date(p.promoStartDate).getTime() : 0])
  );
  const from = Math.min(...startById.values());

  const orders = await orderRepository.listPaginated(
    {customerId, orderStatus: {$ne: 'cancelled'}, createdAt: {$gte: new Date(from)}},
    0,
    0,
    session
  );
  if (orders.length === 0) return totals;

  const createdById = new Map(orders.map(o => [String((o as any)._id), new Date((o as any).createdAt).getTime()]));
  const items = await orderItemRepository.listLeanByOrderIds([...createdById.keys()], session);
  for (const item of items as Array<Record<string, any>>) {
    const productId = String(item.productId);
    const start = startById.get(productId);
    if (start === undefined) continue;
    if ((createdById.get(String(item.orderId)) ?? 0) < start) continue;
    totals.set(productId, (totals.get(productId) ?? 0) + (Number(item.quantity) || 0));
  }
  return totals;
}

/** Throw when `requested` more would take the customer past the promo limit. */
export function assertPromoWithinLimit(product: PromoLike, alreadyOrdered: number, requested: number) {
  const limit = limitOf(product);
  if (limit == null) return;
  const remaining = Math.max(0, limit - alreadyOrdered);
  if (requested <= remaining) return;
  const name = product.name ?? 'This promo';
  throw new ApiError(
    400,
    'PROMO_LIMIT_EXCEEDED',
    remaining === 0
      ? `"${name}" is limited to ${limit} per customer, and you have already ordered the maximum.`
      : `"${name}" is limited to ${limit} per customer. You can order ${remaining} more.`
  );
}

/** Order-time check over the order's lines (bundle lines keep the bundle's id). */
export async function assertPromoLimits(input: {
  items: Array<{productId: string; quantity: number}>;
  customerId?: string;
  session?: ClientSession;
}) {
  const qty = new Map<string, number>();
  for (const i of input.items) qty.set(i.productId, (qty.get(i.productId) ?? 0) + i.quantity);

  const products = (await productRepository.findManyByIds([...qty.keys()], input.session as any)).filter(
    p => limitOf(p as PromoLike) != null
  ) as PromoLike[];
  if (products.length === 0) return;

  const ordered = await promoOrderedByProduct(input.customerId, products, input.session);
  for (const p of products) {
    const id = String(p._id);
    assertPromoWithinLimit(p, ordered.get(id) ?? 0, qty.get(id) ?? 0);
  }
}

/** Adds `promoOrderedCount` / `promoRemainingAllowance` for the signed-in customer. */
export async function attachPromoAllowance(
  products: Array<Record<string, any>>,
  customerId?: string
): Promise<Array<Record<string, any>>> {
  const limited = products.filter(p => limitOf(p) != null);
  if (limited.length === 0) return products;
  const ordered = await promoOrderedByProduct(customerId, limited);
  for (const p of limited) {
    const used = customerId ? ordered.get(String(p._id)) ?? 0 : 0;
    p.promoOrderedCount = customerId ? used : null;
    p.promoRemainingAllowance = Math.max(0, (limitOf(p) as number) - used);
  }
  return products;
}
