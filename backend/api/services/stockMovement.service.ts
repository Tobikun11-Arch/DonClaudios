import mongoose from 'mongoose';
import {ApiError} from '../utils/error';
import {productRepository} from '../repositories/product.repository';
import {stockMovementRepository} from '../repositories/stockMovement.repository';
import {orderItemRepository} from '../repositories/orderItem.repository';
import {adminRepository} from '../repositories/admin.repository';
import {notificationService} from './notification.service';
import {getPreOrderState, type PreOrderBatchStored} from '../config/preOrder';
import type {StockMovementType} from '../models/StockMovement.model';
import type {AdminDocument} from '../models/Admin.model';
import {isBundleProduct, toStockLines} from './bundle.service';

/** Bundles hold no stock: restock or adjust the items inside instead. */
function assertNotBundle(product: Parameters<typeof isBundleProduct>[0] & {name?: string}) {
  if (isBundleProduct(product)) {
    throw new ApiError(
      400,
      'BUNDLE_HAS_NO_STOCK',
      `"${product?.name}" is a bundle. Its stock comes from the items inside, so restock those instead.`
    );
  }
}

const LOW_STOCK_THRESHOLD = 10;

/**
 * Pick the batch an order item's stock should come from, in order of
 * preference: the batch stamped on the item at checkout, the batch that is
 * live right now (counter sales), then any batch that still has stock.
 *
 * Returns null when no batch can cover the quantity — the caller logs and
 * continues, because `product.stock` is the hard gate and bookkeeping drift
 * must never block a legitimate order.
 */
function resolveBatchForItem(
  product: {
    preOrderDeadline?: Date | string | null;
    preOrderBatches?: PreOrderBatchStored[] | null;
  },
  stampedStart: string | null | undefined,
  now: Date
): PreOrderBatchStored | null {
  const batches = product.preOrderBatches ?? [];
  const remaining = (b: PreOrderBatchStored) => b.stock - b.sold;

  const stamped = stampedStart
    ? batches.find(b => b.startTime === stampedStart)
    : undefined;
  if (stamped && remaining(stamped) > 0) return stamped;

  const state = getPreOrderState(
    {
      isPreOrder: true,
      preOrderDeadline: product.preOrderDeadline ?? null,
      preOrderBatches: batches
    },
    now
  );
  if (state.liveBatch) {
    const live = batches[state.liveBatch.index];
    if (live && remaining(live) > 0) return live;
  }

  return batches.find(b => remaining(b) > 0) ?? null;
}

async function notifyAdminsLowStock(
  products: Array<{productId: string; name: string; stock: number}>
) {
  const lowProducts = products.filter(p => p.stock <= LOW_STOCK_THRESHOLD);
  if (lowProducts.length === 0) return;

  try {
    const admins = (await adminRepository.listAll()) as
      | (AdminDocument & {_id: unknown})[]
      | null;
    for (const admin of admins ?? []) {
      for (const product of lowProducts) {
        try {
          const isOut = product.stock <= 0;
          await notificationService.createForAdmin({
            adminId: String(admin._id),
            type: 'low_stock',
            title: isOut ? 'Product out of stock' : 'Low product stock alert',
            message: isOut
              ? `"${product.name}" is now out of stock.`
              : `"${product.name}" is low on stock (${product.stock} remaining).`,
            link: '/owner/dashboard?tab=inventory',
            preferenceKey: 'inventory.Low stock alerts'
          });
        } catch (error) {
          console.error('Failed to create low stock notification for admin', error);
        }
      }
    }
  } catch (error) {
    console.error('Failed to notify admins about low stock', error);
  }
}

export const stockMovementService = {
  async restockProduct(
    productId: string,
    adminId: string,
    data: {quantity: number; note?: string}
  ) {
    const product = await productRepository.findById(productId);
    if (!product) {
      throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    assertNotBundle(product);

    const updated = await productRepository.changeStock(productId, data.quantity);
    if (!updated) {
      throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    const newStock = updated.stock;
    const previousStock = newStock - data.quantity;

    await stockMovementRepository.create({
      productId: product._id,
      type: 'restock',
      quantity: data.quantity,
      previousStock,
      newStock,
      note: data.note,
      performedBy: adminId as any
    });

    return updated;
  },

  async adjustStock(
    productId: string,
    adminId: string,
    data: {quantity: number; reason: 'spoilage' | 'adjustment'; note?: string}
  ) {
    const product = await productRepository.findById(productId);
    if (!product) {
      throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    assertNotBundle(product);

    const updated = await productRepository.changeStock(productId, data.quantity);
    if (!updated) {
      throw new ApiError(
        400,
        'INSUFFICIENT_STOCK',
        `Cannot adjust by ${data.quantity}. Current stock is ${product.stock}`
      );
    }
    const newStock = updated.stock;
    const previousStock = newStock - data.quantity;

    await stockMovementRepository.create({
      productId: product._id,
      type: data.reason,
      quantity: data.quantity,
      previousStock,
      newStock,
      note: data.note,
      performedBy: adminId as any
    });

    if (newStock <= LOW_STOCK_THRESHOLD) {
      await notifyAdminsLowStock([
        {productId: String(product._id), name: product.name, stock: newStock}
      ]);
    }

    return updated;
  },

  async listMovements(productId?: string) {
    if (productId) {
      return stockMovementRepository.findByProductId(productId);
    }
    return stockMovementRepository.listAll();
  },

  async deductOrderStock(orderId: string) {
    const items = await orderItemRepository.listByOrderId(orderId);
    const movements: Array<{
      productId: string;
      quantity: number;
      previousStock: number;
      newStock: number;
    }> = [];
    const affectedProducts: Array<{productId: string; name: string; stock: number}> = [];
    const now = new Date();

    // Bundle lines: no stock of their own, so take each component's share
    // (never a pre-order, see bundle.service) straight from its product.
    const isBundleLine = (i: (typeof items)[number]) => (i.bundleItems?.length ?? 0) > 0;
    for (const line of toStockLines(items.filter(isBundleLine))) {
      const product = await productRepository.findById(line.productId);
      if (!product) {
        throw new ApiError(404, 'PRODUCT_NOT_FOUND', `Product ${line.productId} not found`);
      }
      const updated = await productRepository.changeStock(line.productId, -line.quantity);
      if (!updated) {
        throw new ApiError(
          400,
          'INSUFFICIENT_STOCK',
          `Insufficient stock for "${product.name}". Available: ${product.stock}, needed: ${line.quantity}`
        );
      }
      const newStock = updated.stock;
      movements.push({productId: line.productId, quantity: -line.quantity, previousStock: newStock + line.quantity, newStock});
      affectedProducts.push({productId: line.productId, name: product.name, stock: newStock});
    }

    for (const item of items.filter(i => !isBundleLine(i))) {
      const product = await productRepository.findById(
        String(item.productId)
      );
      if (!product) {
        throw new ApiError(
          404,
          'PRODUCT_NOT_FOUND',
          `Product ${item.productId} not found`
        );
      }

      // Take the stock first, in one database step (see changeStock).
      const updated = await productRepository.changeStock(String(product._id), -item.quantity);
      if (!updated) {
        throw new ApiError(
          400,
          'INSUFFICIENT_STOCK',
          `Insufficient stock for "${product.name}". Available: ${product.stock}, needed: ${item.quantity}`
        );
      }

      // Pre-order batches: the quantity comes out of one batch's pool, and
      // the item remembers which one so a cancel restores the right pool.
      let itemDirty = false;
      if (product.isPreOrder === true && (product.preOrderBatches ?? []).length > 0) {
        const batch = resolveBatchForItem(product, item.preOrderBatchStart, now);
        if (batch) {
          if (batch.stock - batch.sold >= item.quantity) {
            batch.sold += item.quantity;
          } else {
            // Partial coverage would push the pool negative — take what the
            // pool can give and leave the rest to the product-level total.
            batch.sold = batch.stock;
          }
          if (item.preOrderBatchStart !== batch.startTime) {
            item.preOrderBatchStart = batch.startTime;
            itemDirty = true;
          }
        } else {
          console.warn(
            `No pre-order batch could cover deduct for order item ${String(item._id)}`
          );
        }
      }

      const newStock = updated.stock;
      const previousStock = newStock + item.quantity;

      // Saves only the batch counts changed above; stock was never touched here.
      if (product.isModified()) {
        await product.save();
      }
      if (itemDirty) {
        await item.save();
      }

      movements.push({
        productId: String(product._id),
        quantity: -item.quantity,
        previousStock,
        newStock
      });

      affectedProducts.push({
        productId: String(product._id),
        name: product.name,
        stock: newStock
      });
    }

    await notifyAdminsLowStock(affectedProducts);

    return movements;
  },

  async restoreOrderStock(orderId: string, adminId: string) {
    const items = await orderItemRepository.listByOrderId(orderId);
    const movements: Array<{
      productId: string;
      quantity: number;
      previousStock: number;
      newStock: number;
    }> = [];
    const now = new Date();

    // Bundle lines: give each component its share back.
    const isBundleLine = (i: (typeof items)[number]) => (i.bundleItems?.length ?? 0) > 0;
    for (const line of toStockLines(items.filter(isBundleLine))) {
      const product = await productRepository.findById(line.productId);
      if (!product) continue;
      const updated = await productRepository.changeStock(line.productId, line.quantity);
      if (!updated) continue;
      movements.push({productId: line.productId, quantity: line.quantity, previousStock: updated.stock - line.quantity, newStock: updated.stock});
    }

    for (const item of items.filter(i => !isBundleLine(i))) {
      const product = await productRepository.findById(
        String(item.productId)
      );
      if (!product) continue;

      // Put the quantity back into the batch it was taken from, so the
      // pool reopens for the rest of the window.
      if (product.isPreOrder === true && (product.preOrderBatches ?? []).length > 0) {
        const batches = product.preOrderBatches ?? [];
        let batch = item.preOrderBatchStart
          ? batches.find(b => b.startTime === item.preOrderBatchStart)
          : undefined;
        if (!batch) {
          const state = getPreOrderState(
            {
              isPreOrder: true,
              preOrderDeadline: product.preOrderDeadline ?? null,
              preOrderBatches: batches
            },
            now
          );
          batch = state.liveBatch
            ? batches[state.liveBatch.index]
            : batches.find(b => b.sold > 0);
        }
        if (batch && batch.sold > 0) {
          batch.sold = Math.max(0, batch.sold - item.quantity);
        }
      }

      // Batch counts (changed above) save on their own; stock goes in one step.
      if (product.isModified()) {
        await product.save();
      }
      const updated = await productRepository.changeStock(String(product._id), item.quantity);
      if (!updated) continue;
      const newStock = updated.stock;
      const previousStock = newStock - item.quantity;

      movements.push({
        productId: String(product._id),
        quantity: item.quantity,
        previousStock,
        newStock
      });
    }

    // performedBy is an ObjectId. A guest cancel has no user id, so attribute
    // it to the order itself rather than failing the cast.
    const performedBy = mongoose.isValidObjectId(adminId) ? adminId : orderId;

    // The stock is already back on the products at this point. A failed audit
    // write must not bubble up: the caller would reset stockDeducted and a
    // retry would restore the same stock a second time.
    try {
      await Promise.all(
        movements.map(m =>
          stockMovementRepository.create({
            productId: m.productId as any,
            type: 'adjustment',
            quantity: m.quantity,
            previousStock: m.previousStock,
            newStock: m.newStock,
            note: 'Order cancelled — stock restored',
            performedBy: performedBy as any
          })
        )
      );
    } catch (error) {
      console.error(`Failed to log stock restore for order ${orderId}`, error);
    }

    return movements;
  }
};
