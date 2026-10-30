/**
 * Defensive access to per-tab browser storage.
 * Some privacy modes and embedded contexts throw even when the storage getter
 * itself is accessed. Storage is a convenience for session restoration, never
 * a reason to suppress an in-memory authentication transition or logout.
 */
function resolveSessionStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    if (typeof window !== "undefined") return window.sessionStorage;
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function readSessionValue(key, fallback = null, storage) {
  try {
    return resolveSessionStorage(storage)?.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeSessionValue(key, value, storage) {
  try {
    const target = resolveSessionStorage(storage);
    if (!target) return false;
    target.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

export function removeSessionValue(key, storage) {
  try {
    const target = resolveSessionStorage(storage);
    if (!target) return false;
    target.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
