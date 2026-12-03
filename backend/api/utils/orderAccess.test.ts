// Run: npx tsx --test api/utils/orderAccess.test.ts
import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Request} from 'express';
import {assertOrderCustomerAccess, hasGuestProof, limitedOrderView} from './orderAccess';

const guestOrder = {
  isGuest: true,
  customerId: null,
  trackingToken: 'a'.repeat(32),
  guestInfo: {firstName: 'Juan', lastName: 'Dela Cruz', phoneNumber: '639171234567', address: 'Tanza'}
} as any;

function req(opts: {headers?: Record<string, string>; query?: any; body?: any; auth?: any} = {}) {
  const headers = opts.headers ?? {};
  return {
    get: (name: string) => headers[name.toLowerCase()],
    query: opts.query ?? {},
    body: opts.body ?? {},
    auth: opts.auth
  } as unknown as Request;
}

test('order id alone is not proof', () => {
  assert.equal(hasGuestProof(guestOrder, req()), false);
  assert.throws(() => assertOrderCustomerAccess(guestOrder, req()), /phone number/);
  assert.equal(assertOrderCustomerAccess(guestOrder, req(), {allowIdOnly: true}), 'limited');
});

test('tracking token or matching phone (any format) is proof', () => {
  assert.equal(hasGuestProof(guestOrder, req({headers: {'x-order-token': 'a'.repeat(32)}})), true);
  assert.equal(hasGuestProof(guestOrder, req({headers: {'x-order-token': 'b'.repeat(32)}})), false);
  assert.equal(hasGuestProof(guestOrder, req({headers: {'x-order-phone': '0917 123 4567'}})), true);
  assert.equal(hasGuestProof(guestOrder, req({query: {phoneNumber: '+639171234567'}})), true);
  assert.equal(hasGuestProof(guestOrder, req({headers: {'x-order-phone': '09170000000'}})), false);
});

test('old orders without a token still unlock by phone', () => {
  const old = {...guestOrder, trackingToken: null};
  assert.equal(hasGuestProof(old, req({headers: {'x-order-token': 'anything'}})), false);
  assert.equal(assertOrderCustomerAccess(old, req({body: {phoneNumber: '09171234567'}})), 'full');
});

test('customers only reach their own orders; staff never here', () => {
  const own = {isGuest: false, customerId: 'c1'} as any;
  assert.equal(assertOrderCustomerAccess(own, req({auth: {type: 'customer', userId: 'c1'}})), 'full');
  assert.throws(() => assertOrderCustomerAccess(own, req({auth: {type: 'customer', userId: 'c2'}})));
  assert.throws(() => assertOrderCustomerAccess(guestOrder, req({auth: {type: 'customer', userId: 'c1'}})));
  assert.throws(() => assertOrderCustomerAccess(own, req()));
});

test('limited view hides who and where', () => {
  const view = limitedOrderView({
    ...guestOrder,
    riderNotes: 'gate code 1234',
    deliveryLocation: {lat: 1, lng: 2},
    courierBooking: {bookedAt: 'x', riderName: 'Rider', plateNumber: 'ABC'},
    orderStatus: 'pending',
    totalAmount: 500
  });
  assert.equal(view.limited, true);
  assert.equal(view.trackingToken, undefined);
  assert.equal(view.riderNotes, undefined);
  assert.equal(view.deliveryLocation, undefined);
  assert.deepEqual(view.courierBooking, {bookedAt: 'x'});
  assert.deepEqual(view.guestInfo, {firstName: 'Juan D.', lastName: '', phoneNumber: '•••• 4567'});
  assert.equal(view.orderStatus, 'pending');
  assert.equal(view.totalAmount, 500);
});
