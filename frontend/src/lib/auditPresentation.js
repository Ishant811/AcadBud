export const AUDIT_CATEGORIES = [
  ["", "All activity"], ["access", "Access & permissions"],
  ["curriculum", "Institutions & syllabus"], ["content", "Content & publishing"], ["other", "Other administration"],
];

export function auditLabel(value) {
  const label = String(value ?? "").replace(/[._-]+/g, " ");
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : "Not recorded";
}

export function auditValue(value) {
  if (value === null || value === undefined || value === "") return "Not set";
  if (value === true) return "Yes";
  if (value === false) return "No";
  if (value === "[REDACTED]") return "Private value withheld";
  if (Array.isArray(value)) return value.length ? value.map(auditValue).join(", ") : "None";
  if (typeof value === "object") return Object.entries(value).map(([key, item]) => `${auditLabel(key)}: ${auditValue(item)}`).join("; ") || "None";
  return String(value).replace(/\p{Cc}/gu, " ");
}

// Historical SQLite timestamps were returned without an offset; they are UTC.
export function auditDate(value) {
  if (!value) return null;
  const text = String(value);
  const date = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(text) ? `${text}Z` : text);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function auditFacts(event) {
  const facts = [];
  function visit(value, path, depth) {
    if (facts.length >= 60) return;
    if (value && typeof value === "object" && !Array.isArray(value) && depth < 4) {
      for (const [key, item] of Object.entries(value)) {
        if (key === "_audit") continue;
        if (event.changes?.length && ["fields", "changed_fields"].includes(key)) continue;
        visit(item, [...path, auditLabel(key)], depth + 1);
      }
    } else {
      facts.push({ label: path.join(" / ") || "Details", value: auditValue(value) });
    }
  }
  if (event.event_data) visit(event.event_data, [], 0);
  if (event.resource_context && typeof event.resource_context === "object") visit(event.resource_context, ["Resource at time of action"], 0);
  return facts;
}

export function auditChanges(event) {
  return Array.isArray(event.changes) ? event.changes.filter((change) => change && typeof change.field === "string").slice(0, 100) : [];
}

export function auditTranscript(event) {
  const date = auditDate(event.created_at);
  const lines = [
    `Event #${event.id} | ${date ? date.toISOString() : "Time not recorded"}`,
    event.title || auditLabel(event.action),
    `Performed by: ${event.actor_label || event.actor_email || "Actor not recorded"}`,
    `Resource: ${event.target_label || auditLabel(event.resource_type)}${event.resource_id ? ` [${event.resource_type} #${event.resource_id}]` : ""}`,
    `Scope: ${event.college_name || (event.college_id ? `College #${event.college_id}` : "Platform / unscoped")}`,
  ];
  const changes = auditChanges(event);
  for (const change of changes) lines.push(change.values_recorded === true
    ? `${auditLabel(change.field)}: ${auditValue(change.before)} → ${auditValue(change.after)}`
    : `${auditLabel(change.field)}: changed; contents not retained`);
  if (!changes.length) lines.push("Field comparison: not recorded for this event.");
  for (const fact of auditFacts(event)) lines.push(`${fact.label}: ${fact.value}`);
  lines.push(`Reference: ${event.action}`, event.record_version ? "Uses recorded identity and resource context where available." : "Earlier record: names may reflect current records; missing details cannot be reconstructed.");
  return lines.join("\n");
}

export function auditPageTranscript(items, { scope, total, first, last, filters = {} }) {
  const applied = Object.entries(filters).map(([key, value]) => `${auditLabel(key)}: ${auditValue(value)}`).join("; ") || "None";
  return [`AcadBud administrative activity`, `Scope: ${scope}`, `Events ${first}–${last} of ${total}. This transcript contains the displayed page only.`, `Filters: ${applied}`, "Times below are UTC.", "", items.map(auditTranscript).join("\n\n--------------------\n\n")].join("\n");
}
