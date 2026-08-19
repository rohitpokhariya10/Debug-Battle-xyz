import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';

import { OpenAPI } from './api/generated/core/OpenAPI';
import { UsersService } from './api/generated/services/UsersService';
import { store } from './state/store';
import { clearCredentials, updateTokens } from './state/slices/auth.slice';
import { clearCart } from './state/slices/cart.slice';

/**
 * Generated API client configuration
 *
 * VITE_API_BASE_URL is optional: local development uses Vite's /api proxy and
 * production uses the current origin when the server hosts the built client.
 */
OpenAPI.BASE =
  import.meta.env.VITE_API_BASE_URL || window.location.origin;
OpenAPI.WITH_CREDENTIALS = true;

/**
 * Generated OpenAPI client automatically reads the latest token.
 *
 * Important:
 * Ye code generated folder ke bahar hai,
 * isliye API client regenerate hone par overwrite nahi hoga.
 */
OpenAPI.TOKEN = async () => {
  return localStorage.getItem('accessToken') || '';
};

/**
 * The generated client uses the default Axios instance,
 * so these interceptors also work with generated services.
 */
axios.defaults.baseURL = OpenAPI.BASE;
axios.defaults.withCredentials = true;

/* -------------------------------------------------------
   TYPES
------------------------------------------------------- */

interface RetryAxiosRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface FailedQueueItem {
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}

/* -------------------------------------------------------
   REFRESH QUEUE
------------------------------------------------------- */

let isRefreshing = false;
let failedQueue: FailedQueueItem[] = [];

const processQueue = (
  error: unknown,
  token: string | null = null
) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else if (token) {
      resolve(token);
    }
  });

  failedQueue = [];
};

/* -------------------------------------------------------
   CLEAR AUTH DATA
------------------------------------------------------- */

const clearAuthState = () => {
  store.dispatch(clearCredentials());
  store.dispatch(clearCart());
};

/* -------------------------------------------------------
   REQUEST INTERCEPTOR
------------------------------------------------------- */

/**
 * Automatically attach access token to every Axios request.
 */
axios.interceptors.request.use(
  (config) => {
    const accessToken = localStorage.getItem('accessToken');

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

/* -------------------------------------------------------
   RESPONSE INTERCEPTOR
------------------------------------------------------- */

/**
 * Flow:
 *
 * Request
 *    ↓
 * API returns 401
 *    ↓
 * Call refresh-token endpoint
 *    ↓
 * Receive new access + refresh token
 *    ↓
 * Store both tokens
 *    ↓
 * Retry original request
 *
 * Multiple simultaneous 401 requests are queued so that
 * only ONE refresh request is made.
 */
axios.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest =
      error.config as RetryAxiosRequestConfig | undefined;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    const requestUrl = originalRequest.url || '';

    /**
     * Never try token refresh for:
     * - login
     * - register
     * - refresh-token itself
     *
     * Otherwise refresh-token returning 401 could cause
     * an infinite refresh loop.
     */
    const isAuthRequest =
      requestUrl.includes('/api/users/login') ||
      requestUrl.includes('/api/users/register') ||
      requestUrl.includes('/api/users/refresh-token') ||
      requestUrl.includes('/api/users/logout');

    if (
      error.response?.status !== 401 ||
      originalRequest._retry ||
      isAuthRequest
    ) {
      return Promise.reject(error);
    }

    /* ---------------------------------------------------
       CASE 1:
       Another refresh request is already running
    --------------------------------------------------- */

    if (isRefreshing) {
      try {
        const newAccessToken = await new Promise<string>(
          (resolve, reject) => {
            failedQueue.push({
              resolve,
              reject,
            });
          }
        );

        originalRequest._retry = true;
        originalRequest.headers.Authorization =
          `Bearer ${newAccessToken}`;

        return axios(originalRequest);
      } catch (queueError) {
        return Promise.reject(queueError);
      }
    }

    /* ---------------------------------------------------
       CASE 2:
       Start refresh process
    --------------------------------------------------- */

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshToken =
        localStorage.getItem('refreshToken');

      /**
       * No refresh token means user cannot be refreshed.
       */
      if (!refreshToken) {
        throw new Error('Refresh token not found');
      }

      /**
       * Using AUTO-GENERATED OpenAPI client.
       */
      const response = await UsersService.refreshToken({
        refreshToken,
      });

      const newAccessToken =
        response.data?.accessToken;

      const newRefreshToken =
        response.data?.refreshToken;

      if (!newAccessToken || !newRefreshToken) {
        throw new Error(
          'Invalid refresh token response'
        );
      }

      /* Store rotated tokens */

      store.dispatch(updateTokens({
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      }));

      /**
       * Update authorization header of original failed request.
       */
      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      /**
       * Release all requests waiting for the token refresh.
       */
      processQueue(null, newAccessToken);

      /**
       * Retry original request.
       */
      return axios(originalRequest);
    } catch (refreshError) {
      /**
       * Reject all waiting requests.
       */
      processQueue(refreshError, null);

      /**
       * Refresh token expired / invalid.
       * Remove stale authentication information.
       */
      clearAuthState();

      /**
       * Optional:
       * You can enable this if you want automatic redirect.
       *
       * window.location.href = '/';
       */

      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);
