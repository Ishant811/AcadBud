export function retryQuery(failureCount, error) {
  // Repeating an invalid, denied or conflicting request cannot repair it.
  if (error?.name === "AbortError") return false;
  if (error?.status >= 400 && error.status < 500) return false;
  return failureCount < 1;
}
