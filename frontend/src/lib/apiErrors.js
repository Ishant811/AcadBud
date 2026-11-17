export function explainError(body, fallback) {
  if (typeof body?.detail === "string") return body.detail;
  if (typeof body?.detail?.message === "string") return body.detail.message;
  if (Array.isArray(body?.detail))
    return (
      body.detail
        .map((item) => item?.msg)
        .filter((message) => typeof message === "string" && message)
        .join("; ") || fallback
    );
  return fallback;
}

export function extractFieldErrors(body) {
  const fields = {};
  if (!Array.isArray(body?.detail)) return fields;
  for (const issue of body.detail) {
    if (
      !issue ||
      !Array.isArray(issue.loc) ||
      issue.loc[0] !== "body" ||
      issue.loc.length < 2 ||
      typeof issue.msg !== "string"
    )
      continue;
    const path = issue.loc.slice(1).map(String);
    if (
      path.some((part) =>
        ["__proto__", "prototype", "constructor"].includes(part),
      )
    )
      continue;
    const key = path.join(".");
    if (!Object.hasOwn(fields, key)) fields[key] = issue.msg;
  }
  return fields;
}
export class ApiError extends Error {
  constructor(body, status) {
    super(explainError(body, `Request failed (${status})`));
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = extractFieldErrors(body);
  }
}
