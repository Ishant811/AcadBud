import { CheckCircle2, CircleAlert } from "lucide-react";
export function StatusTag({ children, tone = "default" }) {
  return <span className={`fresh-tag tag-${tone}`}>{children}</span>;
}
export function ClassroomAction({ children, onClick, type = "button", variant = "solid", disabled = false }) {
  return <button type={type} className={`fresh-action fresh-action-${variant}`} onClick={onClick} disabled={disabled}>{children}</button>;
}
export function FormField({ label, hint, children, className = "" }) {
  return <label className={`fresh-field ${className}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function PageHeading({ eyebrow, title, description, actions }) {
  return <header className="fresh-page-head"><div className="fresh-heading-copy"><span className="fresh-overline">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{actions && <div className="fresh-page-actions">{actions}</div>}</header>;
}
export function Message({ kind = "info", children, onRetry }) {
  return <div className={`fresh-classroom-message is-${kind}`} role={kind === "error" ? "alert" : "status"}><span>{kind === "error" ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}</span><div>{children}</div>{onRetry && <button type="button" onClick={onRetry}>Retry</button>}</div>;
}
