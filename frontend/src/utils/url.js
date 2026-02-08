// frontend/src/utils/url.js

export function getOrigin() {
  // Works both on localhost and production
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  // Fallback for SSR/build-time (rare in CRA)
  const api = process.env.REACT_APP_API_URL || "";
  return api.replace(/\/api\/?$/, "");
}

export function toAbsoluteUrl(u) {
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u; // already absolute

  const origin = getOrigin();

  // ensure single slash join
  if (u.startsWith("/")) return `${origin}${u}`;
  return `${origin}/${u}`;
}

/**
 * Some backends return /api/... and your API base already has /api.
 * This function normalizes it by turning it into an absolute URL.
 */
export function normalizeAssetUrl(u) {
  return toAbsoluteUrl(u);
}
