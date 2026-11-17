export function accountQueryKey(namespace, userId, ...parts) {
  return [namespace, userId ?? "anonymous", ...parts];
}
