import { Check, Pencil, Trash2 } from "lucide-react";
import { Action, Tag } from "./WorkspacePageUI.jsx";
import { dueMeta } from "@/features/planning/planningDates.js";

export default function DeadlineLine({
  item,
  subjects,
  onToggle,
  onEdit,
  onDelete,
  canEdit = false,
}) {
  const meta = dueMeta(item);
  const subject = subjects.find(
    (s) => String(s.id) === String(item.subject_id),
  );
  return (
    <article className={`fresh-deadline-line urgency-${meta.tone}`}>
      <div className="fresh-date-block">
        <small>
          {item.due_date
            ? new Date(`${item.due_date}T12:00:00`).toLocaleDateString(
                "en-IN",
                { month: "short" },
              )
            : "DATE"}
        </small>
        <strong>
          {item.due_date
            ? new Date(`${item.due_date}T12:00:00`).getDate()
            : "—"}
        </strong>
      </div>
      <div className="fresh-deadline-copy">
        <b>{item.title}</b>
        <span>
          {subject?.name || item.type || "Personal reminder"} ·{" "}
          {item.source === "class" || item.cohort_id
            ? "Class deadline"
            : "Personal"}
        </span>
        {canEdit && (
          <div className="fresh-deadline-actions">
            <Action
              variant="quiet"
              onClick={() => onEdit(item)}
              ariaLabel={`Edit personal reminder: ${item.title}`}
            >
              <Pencil size={12} /> Edit
            </Action>
            <Action
              variant="danger"
              onClick={() => onDelete(item)}
              ariaLabel={`Delete personal reminder: ${item.title}`}
            >
              <Trash2 size={12} /> Delete
            </Action>
          </div>
        )}
      </div>
      <Tag tone={meta.tone}>{meta.label}</Tag>
      <button
        className={`fresh-round-check${item.done ? " is-checked" : ""}`}
        onClick={() => onToggle(item)}
        title={item.done ? "Mark incomplete" : "Mark complete"}
        aria-label={`${item.done ? "Mark incomplete" : "Mark complete"}: ${item.title}`}
      >
        {item.done ? <Check size={14} /> : null}
      </button>
    </article>
  );
}
