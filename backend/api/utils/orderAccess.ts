import crypto from 'crypto';
import type {Request} from 'express';
import type {OrderDocument} from '../models/Order.model';
import {ApiError} from './error';
import {phoneVariants} from './phone';

/** Secret for a new guest order's tracking link. */
export function newTrackingToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

function readString(req: Request, header: string, field: string): string {
  const fromHeader = req.get(header);
  if (typeof fromHeader === 'string' && fromHeader.trim()) return fromHeader.trim();
  const fromQuery = req.query[field];
  if (typeof fromQuery === 'string' && fromQuery.trim()) return fromQuery.trim();
  const fromBody = req.body?.[field];
  return typeof fromBody === 'string' ? fromBody.trim() : '';
}

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/**
 * Whether a signed-out caller proved this guest order is theirs: the tracking
 * token from the order link, or the phone number used at checkout. The order
 * id alone is not proof (ids are guessable).
 */
export function hasGuestProof(order: OrderDocument, req: Request): boolean {
  if (!order.isGuest || !order.guestInfo) return false;
  const token = readString(req, 'x-order-token', 'token');
  if (token && order.trackingToken && sameSecret(token, order.trackingToken)) {
    return true;
  }
  const phone = readString(req, 'x-order-phone', 'phoneNumber');
  const stored = order.guestInfo.phoneNumber;
  if (phone && stored) {
    const wanted = new Set(phoneVariants(stored));
    return phoneVariants(phone).some(v => wanted.has(v));
  }
  return false;
}

/**
 * Customer-side access rule shared by tracking, cancelling, paying and order
 * messages. An account customer must own the order; staff tokens are rejected.
 * A guest needs proof (see hasGuestProof). With `allowIdOnly`, a guest order
 * opened by id alone is still let through, as 'limited': the caller must then
 * hide personal details. Old tracking emails carry only the id.
 */
export function assertOrderCustomerAccess(
  order: OrderDocument,
  req: Request,
  options: {allowIdOnly?: boolean} = {}
): 'full' | 'limited' {
  if (!req.auth) {
    if (!order.isGuest || !order.guestInfo) {
      throw new ApiError(403, 'FORBIDDEN', 'Order not found');
    }
    if (hasGuestProof(order, req)) return 'full';
    if (options.allowIdOnly) return 'limited';
    throw new ApiError(
      403,
      'ORDER_PROOF_REQUIRED',
      'Please enter the phone number you used for this order to continue.'
    );
  }
  if (req.auth.type === 'customer') {
    if (
      order.isGuest ||
      !order.customerId ||
      String(order.customerId) !== req.auth.userId
    ) {
      throw new ApiError(403, 'FORBIDDEN', 'Order not found');
    }
    return 'full';
  }
  throw new ApiError(403, 'FORBIDDEN', 'Order not found');
}

function maskName(first?: string, last?: string): string {
  const initial = last?.trim() ? ` ${last.trim()[0]}.` : '';
  return `${first?.trim() || 'Guest'}${initial}`;
}

function maskPhone(phone?: string): string | undefined {
  const digits = phone?.replace(/\D/g, '') ?? '';
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : undefined;
}

/**
 * Tracking view for a guest who opened the order by id only: status, items
 * and totals stay; who and where (name, phone, email, address, notes,
 * rider details) is hidden.
 */
export function limitedOrderView(order: Record<string, any>): Record<string, any> {
  const guest = order.guestInfo ?? {};
  const {
    trackingToken: _token,
    deliveryLocation: _location,
    riderNotes: _notes,
    changeFor: _change,
    courierBooking,
    acquisition: _acquisition,
    ...rest
  } = order;
  return {
    ...rest,
    guestInfo: {
      firstName: maskName(guest.firstName, guest.lastName),
      lastName: '',
      phoneNumber: maskPhone(guest.phoneNumber)
    },
    courierBooking: courierBooking ? {bookedAt: courierBooking.bookedAt} : courierBooking,
    limited: true
  };
}
