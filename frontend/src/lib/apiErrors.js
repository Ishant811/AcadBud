export function explainError(body, fallback) {
  if (typeof body?.detail === "string") return body.detail;
  if (Array.isArray(body?.detail))
    return body.detail.map((item) => item.msg).join("; ");
  return fallback;
}
