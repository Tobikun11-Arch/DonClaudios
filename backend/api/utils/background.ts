/**
 * Run work after the response without failing the request. On Vercel the
 * function can freeze once the response is sent; waitUntil keeps it alive
 * until the work finishes (what @vercel/functions does, no extra dependency).
 * Locally there is no request context and the promise just runs.
 */
export function inBackground(label: string, work: () => Promise<unknown>) {
  const task = work().catch(error => console.error(`Background task (${label}) failed`, error));
  const vercel = (globalThis as Record<symbol, unknown>)[Symbol.for('@vercel/request-context')] as
    | {get?: () => {waitUntil?: (p: Promise<unknown>) => void} | undefined}
    | undefined;
  vercel?.get?.()?.waitUntil?.(task);
}
