import rateLimit from 'express-rate-limit';
import {getClientIp} from '../utils/clientIp';
import {CUSTOMER_ORDER_GUARD} from '../config/customerOrderGuard';

// Every limiter counts per customer IP (getClientIp): behind the /api proxy,
// req.ip may be the proxy itself, which would share one counter for everyone.

// JSON like every other API error, so the app shows this text instead of
// "Network error" (the library's default reply is plain text).
const tooManyRequests = (message: string) => ({
  success: false,
  code: 'TOO_MANY_REQUESTS',
  message
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 15,                  
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: tooManyRequests('Too many sign-in attempts. Please wait 15 minutes and try again.')
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: tooManyRequests('Too many attempts. Please wait 15 minutes and try again.')
});

export const sessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: tooManyRequests('Too many requests. Please wait a few minutes and try again.')
});

export const guestOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: tooManyRequests('Too many code requests. Please wait 15 minutes and try again.')
});

// Keyed by IP like the other limiters, so the ceiling is generous enough for
// several walk-in customers sharing one network. It only exists to stop a
// single source from spamming submissions.
export const reviewLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: tooManyRequests('Too many reviews in a short time. Please wait a few minutes.')
});

// Guests sending follow-up messages on their order page (no login). Enough for
// a real conversation, low enough to stop spam.
export const guestMessageLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: tooManyRequests('You are sending messages too quickly. Please wait a few minutes.')
});

// Burst limit on guest checkout itself (POST /orders/guest). Counts failed
// attempts too, so a script hammering the endpoint is cut off quickly. The
// real per-IP / per-phone order caps live in guestOrderGuard.service.ts.
export const guestOrderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: {
    success: false,
    code: 'GUEST_ORDER_RATE_LIMIT',
    message: 'Too many checkout attempts. Please wait a few minutes and try again.'
  }
});

// Burst limit on account checkout (POST /orders/me), keyed by the signed-in
// customer rather than IP so incognito / a new network does not reset it.
// Must run after requireAuth. The real per-account caps live in
// customerOrderGuard.service.ts.
export const customerOrderLimiter = rateLimit({
  windowMs: CUSTOMER_ORDER_GUARD.burstWindowMinutes * 60 * 1000,
  max: CUSTOMER_ORDER_GUARD.burstMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req =>
    req.auth?.userId ? `customer:${req.auth.userId}` : getClientIp(req),
  message: {
    success: false,
    code: 'CUSTOMER_ORDER_RATE_LIMIT',
    message: 'Too many checkout attempts. Please wait a few minutes and try again.'
  }
});

// Support chat messages (guests and customers). Stops one source from flooding
// the inquiry queue while leaving room for a normal back-and-forth.
export const supportMessageLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: {
    success: false,
    code: 'SUPPORT_RATE_LIMIT',
    message: 'You are sending messages too quickly. Please wait a moment.'
  }
});

// Starting / re-opening a support chat (guest identity form). Low ceiling: a
// real person submits this once or twice.
export const supportStartLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => getClientIp(req),
  message: {
    success: false,
    code: 'SUPPORT_RATE_LIMIT',
    message: 'Too many attempts to start a chat. Please wait a few minutes.'
  }
});
