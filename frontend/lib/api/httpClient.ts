import axios, {
  AxiosError,
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig
} from 'axios';
import type {ApiErrorPayload, NormalizedApiError} from './types';
import {guestOrderProofHeaders} from '@/lib/orders/guestOrderProof';

// Hard-coded to the same-origin proxy path. The browser must NEVER call the
// backend directly: cross-origin requests drop auth cookies on iOS/Safari ITP.
// The Next.js rewrite (next.config.ts) forwards /api/* to the real backend.
const API_BASE_URL = '/api';
const resolvedBaseUrl = API_BASE_URL;

let refreshPromise: Promise<void> | null = null;

const refreshClient = axios.create({
  baseURL: resolvedBaseUrl,
  timeout: 20000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

export async function normalizeAxiosError(error: unknown): Promise<NormalizedApiError> {
  const fallback: NormalizedApiError = {
    status: null,
    code: 'NETWORK_ERROR',
    message: 'Network error',
    details: undefined
  };

  if (!axios.isAxiosError(error)) return fallback;

  const axiosError = error as AxiosError<ApiErrorPayload>;
  const status = axiosError.response?.status ?? null;

  const payload = axiosError.response?.data;

  // Binary endpoints (e.g. the report PDF) receive their error body as a Blob.
  // Without this, `payload.message` is undefined and the owner would only ever
  // see a generic network message for a genuine 400/403/500.
  if (typeof Blob !== 'undefined' && payload instanceof Blob) {
    try {
      const parsed = JSON.parse(await payload.text()) as ApiErrorPayload;
      return {
        status,
        code: parsed.code ?? 'BLOB_REQUEST_FAILED',
        message: parsed.message ?? axiosError.message ?? fallback.message,
        details: parsed.details
      };
    } catch {
      return {
        status,
        code: 'BLOB_REQUEST_FAILED',
        message:
          status && status >= 500
            ? 'The server could not generate this file. Please try again.'
            : 'The file could not be generated for this range.',
        details: undefined
      };
    }
  }

  if (payload && typeof payload === 'object') {
    const message = payload.message ?? axiosError.message ?? fallback.message;
    const code = payload.code ?? fallback.code;
    return {
      status,
      code,
      message,
      details: payload.details
    };
  }

  // The server answered, just not with JSON (e.g. a proxy or rate limiter):
  // not a network problem, so don't say "check your connection".
  if (status === 429) {
    return {
      status,
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many attempts. Please wait a few minutes and try again.',
      details: undefined
    };
  }
  if (status) {
    return {
      status,
      code: `HTTP_${status}`,
      message: status >= 500 ? 'Something went wrong on our side. Please try again.' : axiosError.message,
      details: undefined
    };
  }

  return {
    ...fallback,
    status,
    message: axiosError.message || fallback.message
  };
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = refreshClient
    .post('/auth/refresh', {})
    .then(() => undefined)
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

export const httpClient = (() => {
  const client = axios.create({
    baseURL: resolvedBaseUrl,
    timeout: 20000,
    withCredentials: true,
    headers: {
      'Content-Type': 'application/json'
    }
  });

  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    // Guest orders: prove ownership with the saved tracking token / phone.
    for (const [name, value] of Object.entries(guestOrderProofHeaders(config.url))) {
      config.headers.set(name, value);
    }
    return config;
  });

  client.interceptors.response.use(
    (response: AxiosResponse) => response,
    async (error: unknown) => {
      if (!axios.isAxiosError(error)) {
        return Promise.reject(await normalizeAxiosError(error));
      }

      const axiosError: AxiosError<ApiErrorPayload> = error;
      const originalConfig = axiosError.config as
        | (AxiosRequestConfig & {_retry?: boolean})
        | undefined;
      const status = axiosError.response?.status;

      const url = originalConfig?.url ?? '';
      const isRefreshOrLoginEndpoint =
        url === '/auth/refresh' ||
        url === '/auth/login' ||
        url === '/auth/logout' ||
        url === '/auth/register' ||
        url === '/auth/verify' ||
        url === '/auth/resend-verification';

      if (
        status === 401 &&
        originalConfig &&
        !originalConfig._retry &&
        !isRefreshOrLoginEndpoint
      ) {
        originalConfig._retry = true;
        try {
          await refreshAccessToken();
          return client(originalConfig);
        } catch (refreshError) {
          // Reject here so your SignInPage catch runs
          return Promise.reject(await normalizeAxiosError(refreshError));
        }
      }

      return Promise.reject(await normalizeAxiosError(axiosError));
    }
  );

  return client;
})();
