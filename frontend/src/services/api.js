/**
 * API Client - Phase 11 Compliant
 *
 * Features:
 * - Bearer token authentication (canonical)
 * - Response envelope handling
 * - Idempotency key support
 * - 401 redirect to admin login
 * - 403 permission denied handling
 * - 429 rate limit handling with Retry-After
 *
 * NOTE: X-Admin-ID header REMOVED as of Phase 3
 */
import axios from "axios";
import { toast } from "sonner";

// Use CRA proxy in development (setupProxy.js forwards /api to backend)
const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
export const API_BASE = `${BACKEND_URL}/api`;

// Rate limit tracking for UI feedback
const rateLimitState = {
  retryAfter: {}, // { [endpointGroup]: timestamp }
  listeners: new Set(),
};

// Subscribe to rate limit changes
export const subscribeToRateLimits = (callback) => {
  rateLimitState.listeners.add(callback);
  return () => rateLimitState.listeners.delete(callback);
};

// Check if an endpoint is rate limited
export const isRateLimited = (endpointGroup) => {
  const until = rateLimitState.retryAfter[endpointGroup];
  if (!until) return false;
  if (Date.now() >= until) {
    delete rateLimitState.retryAfter[endpointGroup];
    return false;
  }
  return true;
};

// Get remaining rate limit time
export const getRateLimitRemaining = (endpointGroup) => {
  const until = rateLimitState.retryAfter[endpointGroup];
  if (!until) return 0;
  const remaining = Math.ceil((until - Date.now()) / 1000);
  return remaining > 0 ? remaining : 0;
};

// Create wrapper to handle both axios responses and ensure data extraction
const createApiClient = () => {
  const instance = axios.create({
    baseURL: API_BASE,
    timeout: 30000,
    headers: {
      "Content-Type": "application/json",
    },
  });

  // Request interceptor for Bearer auth token
  instance.interceptors.request.use(
    (config) => {
      // Check for admin session first, then regular session
      const adminSession = localStorage.getItem("adminSessionId");
      const sessionId = localStorage.getItem("sessionId");
      const token = adminSession || sessionId;

      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      // NOTE: X-Admin-ID header REMOVED - using Bearer token only (Phase 3)

      return config;
    },
    (error) => Promise.reject(error)
  );

  // Response interceptor to extract data and handle errors
  instance.interceptors.response.use(
    (response) => response.data,
    (error) => {
      // Handle contract-compliant error envelope
      const errorData = error.response?.data;
      const status = error.response?.status;

      // Handle 401 Unauthorized
      if (status === 401) {
        // Clear tokens and redirect on 401
        if (
          window.location.pathname.startsWith("/admin") &&
          window.location.pathname !== "/admin/login"
        ) {
          localStorage.removeItem("adminSessionId");
          localStorage.removeItem("adminUser");
          localStorage.removeItem("adminId");
          window.location.href = "/admin/login";
        }
      }

      // Handle 403 Forbidden (permission denied)
      if (status === 403) {
        const message = errorData?.message || "Permission denied";
        const details = errorData?.details;

        // Show toast with permission info
        if (details?.required_permission) {
          toast.error(
            `Permission denied: ${
              details.permission_name || details.required_permission
            }`,
            {
              description: "You do not have permission to perform this action.",
              duration: 5000,
            }
          );
        } else {
          toast.error(message, { duration: 5000 });
        }

        error.isPermissionDenied = true;
        error.requiredPermission = details?.required_permission;
      }

      // Handle 429 Rate Limited
      if (status === 429) {
        const retryAfter = parseInt(
          error.response?.headers?.["retry-after"] ||
            errorData?.details?.retry_after ||
            "60"
        );
        const endpointGroup = errorData?.details?.endpoint_group || "default";

        // Store rate limit info
        rateLimitState.retryAfter[endpointGroup] =
          Date.now() + retryAfter * 1000;

        // Notify listeners
        rateLimitState.listeners.forEach((cb) => cb(endpointGroup, retryAfter));

        // Show toast
        toast.error(`Rate limit exceeded`, {
          description: `Please wait ${retryAfter} seconds before trying again.`,
          duration: retryAfter * 1000,
        });

        error.isRateLimited = true;
        error.retryAfter = retryAfter;
        error.endpointGroup = endpointGroup;
      }

      // Enhance error with contract envelope fields
      if (errorData && errorData.ok === false) {
        error.code = errorData.code;
        error.serverMessage = errorData.message;
        error.details = errorData.details;
      }

      return Promise.reject(error);
    }
  );

  return instance;
};

const api = createApiClient();

// Add upload method for file uploads (with Bearer auth)
api.upload = async (url, formData, options = {}) => {
  const config = {
    headers: {
      "Content-Type": "multipart/form-data",
    },
    ...options,
  };
  // Get auth token (Bearer only)
  const adminSession = localStorage.getItem("adminSessionId");
  const sessionId = localStorage.getItem("sessionId");
  const token = adminSession || sessionId;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const response = await axios.post(`${API_BASE}${url}`, formData, config);
  return response.data;
};

// Generate idempotency key for write operations
export const generateIdempotencyKey = () => {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Add idempotency key to request headers for write operations
 * Use this for all POST/PUT/DELETE operations to prevent duplicate processing
 */
export const withIdempotency = (config = {}) => {
  return {
    ...config,
    headers: {
      ...config.headers,
      "X-Idempotency-Key": generateIdempotencyKey(),
    },
  };
};

/**
 * Extract items from response envelope
 * Handles both new format {items: [...]} and legacy formats {users: [...], games: [...], etc}
 */
export const extractItems = (response, fallbackKey = null) => {
  if (!response) return [];
  // New contract format
  if (Array.isArray(response.items)) return response.items;
  // Legacy formats
  if (fallbackKey && Array.isArray(response[fallbackKey]))
    return response[fallbackKey];
  // Direct array
  if (Array.isArray(response)) return response;
  // Try common legacy keys
  for (const key of [
    "users",
    "games",
    "transactions",
    "logs",
    "providers",
    "promotions",
    "achievements",
    "methods",
  ]) {
    if (Array.isArray(response[key])) return response[key];
  }
  return [];
};

/**
 * Extract pagination info from response
 */
export const extractPagination = (response) => {
  if (!response) return { total: 0, hasMore: false, nextCursor: null };
  return {
    total: response.total ?? null,
    hasMore: response.has_more ?? false,
    nextCursor: response.next_cursor ?? null,
  };
};

/**
 * Check if mutation was successful
 */
export const isMutationOk = (response) => {
  return response && response.ok === true;
};

/**
 * Get error message from error object or response
 */
export const getErrorMessage = (error) => {
  if (error.serverMessage) return error.serverMessage;
  if (error.response?.data?.message) return error.response.data.message;
  if (error.response?.data?.detail) return error.response.data.detail;
  if (error.message) return error.message;
  return "An error occurred";
};

// Wrapper for safe API calls with envelope handling
export const safeApiCall = async (
  apiFunction,
  fallbackMessage = "Not available in contract"
) => {
  try {
    const result = await apiFunction();
    return { success: true, data: result };
  } catch (error) {
    if (error.response?.status === 404) {
      return { success: false, notAvailable: true, message: fallbackMessage };
    }
    // Extract error message from contract envelope
    const message = getErrorMessage(error);
    return {
      success: false,
      error: message,
      code: error.code || error.response?.data?.code,
      details: error.details || error.response?.data?.details,
    };
  }
};

export default api;
