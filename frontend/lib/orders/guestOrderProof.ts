/**
 * What proves a guest order is yours, kept in this browser: the tracking
 * token from the order link (new orders) or the phone number typed to
 * unlock an older order. Sent as headers on every /orders/:id call.
 */
type Proof = {token?: string; phone?: string};

const KEY = 'donclaudios_guest_order_proof';

function readAll(): Record<string, Proof> {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveGuestOrderProof(orderId: string, proof: Proof) {
  if (typeof window === 'undefined' || !orderId) return;
  try {
    const all = readAll();
    all[orderId] = {...all[orderId], ...proof};
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Blocked storage: the guest can still type their phone number each time.
  }
}

/** Headers for a request URL, if it targets a guest order this browser can prove. */
export function guestOrderProofHeaders(url: string | undefined): Record<string, string> {
  const match = url?.match(/\/orders\/(?:customer\/track\/)?([a-f0-9]{24})(?:[/?]|$)/i);
  if (!match) return {};
  const proof = readAll()[match[1].toLowerCase()];
  const headers: Record<string, string> = {};
  if (proof?.token) headers['x-order-token'] = proof.token;
  if (proof?.phone) headers['x-order-phone'] = proof.phone;
  return headers;
}
