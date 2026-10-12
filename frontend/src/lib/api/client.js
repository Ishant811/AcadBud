import { API } from "@/lib/config.js";
import { explainError } from "@/lib/apiErrors.js";

export function createApiClient({ token, getToken, onUnauthorized }) {
  return async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    const requestToken = getToken ? await getToken() : token;
    if (requestToken) headers.set("Authorization", `Bearer ${requestToken}`);
    if (
      options.body &&
      !(options.body instanceof FormData) &&
      !headers.has("Content-Type")
    ) {
      headers.set("Content-Type", "application/json");
    }

    const response = await fetch(`${API}${path}`, {
      ...options,
      headers,
    });
    if (response.status === 204) return null;

    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && token) onUnauthorized?.();
      throw new Error(
        explainError(body, `Request failed (${response.status})`),
      );
    }
    return body;
  };
}
