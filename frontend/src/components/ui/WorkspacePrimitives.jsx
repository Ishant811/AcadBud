import { Check, CircleAlert, Layers3, X } from "lucide-react";
import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { animateDismissal } from "@/lib/interfaceMotion.js";

function SkeletonLines({ count = 3 }) {
  return (
    <div className="ab-skeleton-lines">
      {Array.from({ length: count }, (_, index) => (
        <span className="ab-skeleton-bar" key={index} />
      ))}
    </div>
  );
}
export function WorkspaceLoading({
  label = "Loading your workspace",
  description = "",
  compact = false,
  variant = "inline",
}) {
  const shape = compact ? "inline" : variant;
  const rows = shape === "questions" ? 3 : shape === "syllabus" ? 5 : 4;
  return (
    <div
      className={`ab-loading ab-loading-${shape}${compact ? " is-compact" : ""}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-loading-variant={shape}
    >
      <div className="ab-loading-heading">
        <span className="ab-loading-indicator" aria-hidden="true" />
        <div>
          <strong>{label}</strong>
          {description && <span>{description}</span>}
        </div>
      </div>
      {shape !== "inline" && (
        <div className={`ab-skeleton ab-skeleton-${shape}`} aria-hidden="true">
          {shape === "dashboard" ? (
            <>
              <div className="ab-skeleton-metrics">
                {[0, 1, 2].map((key) => (
                  <div className="ab-skeleton-block" key={key}>
                    <SkeletonLines count={2} />
                  </div>
                ))}
              </div>
              <div className="ab-skeleton-dashboard-body">
                <div className="ab-skeleton-block">
                  <SkeletonLines count={5} />
                </div>
                <div className="ab-skeleton-block">
                  <SkeletonLines count={4} />
                </div>
              </div>
            </>
          ) : shape === "form" ? (
            <>
              {[0, 1, 2, 3].map((key) => (
                <div className="ab-skeleton-field" key={key}>
                  <span className="ab-skeleton-bar" />
                  <span className="ab-skeleton-input" />
                </div>
              ))}
              <span className="ab-skeleton-submit" />
            </>
          ) : shape === "cards" ? (
            [0, 1, 2].map((key) => (
              <div className="ab-skeleton-block" key={key}>
                <SkeletonLines count={3} />
              </div>
            ))
          ) : shape === "table" ? (
            <>
              {Array.from({ length: 5 }, (_, key) => (
                <div className="ab-skeleton-table-row" key={key}>
                  {[0, 1, 2, 3].map((column) => (
                    <span className="ab-skeleton-bar" key={column} />
                  ))}
                </div>
              ))}
            </>
          ) : shape === "reading" ? (
            <div className="ab-skeleton-block">
              <SkeletonLines count={7} />
            </div>
          ) : (
            Array.from({ length: rows }, (_, key) => (
              <div
                className={`ab-skeleton-row${shape === "questions" ? " is-question" : ""}`}
                key={key}
              >
                <span className="ab-skeleton-square" />
                <SkeletonLines count={shape === "questions" ? 4 : 2} />
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function WorkspacePanel({
  children,
  className = "",
  as: Element = "section",
  ...props
}) {
  return (
    <Element className={`fresh-surface ${className}`.trim()} {...props}>
      {children}
    </Element>
  );
}
export function WorkspaceButton({
  children,
  variant = "solid",
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      className={`fresh-action fresh-action-${variant} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}
const FieldFeedback = createContext({});
export function FormFeedbackProvider({ errors, children }) {
  return (
    <FieldFeedback.Provider value={errors || {}}>
      {children}
    </FieldFeedback.Provider>
  );
}
export function WorkspaceField({
  label,
  hint,
  error,
  name,
  children,
  className = "",
}) {
  const id = useId();
  const errors = useContext(FieldFeedback);
  const items = Children.toArray(children);
  const controls = items.filter(isValidElement);
  const fieldName =
    name || controls.find((child) => child.props.name)?.props.name;
  const message = error || errors[fieldName];
  const control = controls.find(
    (child) =>
      child.props.name || ["input", "textarea", "select"].includes(child.type),
  );
  const controlId = control?.props.id || `${id}-control`;
  const hints = [hint && `${id}-hint`, message && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return (
    <label
      className={`fresh-field ${className}`.trim()}
      htmlFor={control ? controlId : undefined}
    >
      <span>{label}</span>
      {items.map((child) =>
        child === control
          ? cloneElement(child, {
              id: child.props.id || controlId,
              "aria-invalid": message ? true : child.props["aria-invalid"],
              "aria-describedby":
                [child.props["aria-describedby"], hints]
                  .filter(Boolean)
                  .join(" ") || undefined,
            })
          : child,
      )}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      {message && (
        <small id={`${id}-error`} className="ab-field-error" role="alert">
          {message}
        </small>
      )}
    </label>
  );
}
export function WorkspaceToast({
  message,
  action,
  onDismiss,
  onError,
  duration = action ? 10000 : 6000,
}) {
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [failed, setFailed] = useState(false);
  const paused = hovered || focused || failed;
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (paused || pending || !dismissRef.current) return;
    const timer = window.setTimeout(() => dismissRef.current?.(), duration);
    return () => window.clearTimeout(timer);
  }, [paused, pending, duration, message]);
  return (
    <div
      className="ab-toast"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
    >
      <Check size={17} aria-hidden="true" />
      <span>{message}</span>
      {action && (
        <button
          type="button"
          className="ab-toast-action"
          disabled={pending}
          onClick={async () => {
            if (pending) return;
            setPending(true);
            try {
              await action.run();
            } catch (error) {
              setFailed(true);
              onError?.(
                error.message ||
                  "The action could not be completed. Please retry.",
              );
            } finally {
              setPending(false);
            }
          }}
        >
          {pending ? "Restoring..." : action.label}
        </button>
      )}
      <button
        type="button"
        className="ab-icon-button"
        disabled={pending}
        aria-label="Dismiss notification"
        onClick={onDismiss}
      >
        <X size={15} />
      </button>
    </div>
  );
}
export function StatusNotice({
  title,
  children,
  tone = "info",
  action,
  onDismiss,
}) {
  const Icon =
    tone === "error" ? CircleAlert : tone === "success" ? Check : Layers3;
  return (
    <div
      className={`ab-status-notice is-${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <span className="ab-status-icon">
        <Icon size={17} />
      </span>
      <div>
        {title && <strong>{title}</strong>}
        <div>{children}</div>
      </div>
      {action}
      {onDismiss && (
        <button
          type="button"
          className="ab-icon-button"
          aria-label="Dismiss message"
          onClick={onDismiss}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
export function WorkspaceHeading({
  eyebrow,
  title,
  description,
  actions,
  compact = false,
}) {
  return (
    <header className={`ab-page-heading${compact ? " is-compact" : ""}`}>
      <div>
        <span className="ab-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="ab-heading-actions">{actions}</div>}
    </header>
  );
}
export function EmptyState({ icon: Icon = Layers3, title, body, action }) {
  return (
    <div className="ab-empty-state">
      <div className="ab-empty-symbol">
        <Icon size={23} />
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action && <div className="ab-empty-action">{action}</div>}
    </div>
  );
}
export function PanelHeading({ number, title, description, action }) {
  return (
    <div className="ab-panel-heading">
      {number && <span className="ab-panel-number">{number}</span>}
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function WorkspaceDialog({
  open,
  title,
  description,
  icon: Icon = Layers3,
  onClose,
  busy = false,
  children,
}) {
  const id = useId();
  const dialogRef = useRef(null);
  const sessionRef = useRef(null);
  const release = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    session.dialog.close();
    document.body.style.overflow = session.overflow;
    if (session.focus?.isConnected)
      session.focus.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        sessionRef.current = {
          dialog,
          focus: document.activeElement,
          overflow: document.body.style.overflow,
        };
        document.body.style.overflow = "hidden";
        dialog.showModal();
      }
      return;
    }
    if (dialog.open) return animateDismissal(dialog, release);
  }, [open, release]);
  useLayoutEffect(() => release, [release]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <dialog
      ref={dialogRef}
      className="ab-dialog"
      inert={!open}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onCancel={(event) => {
        event.preventDefault();
        if (open && !busy) onClose();
      }}
      onClick={(event) => {
        if (event.target !== dialogRef.current || busy || !open) return;
        const rect = dialogRef.current.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          onClose();
      }}
    >
      <div className="ab-dialog-heading">
        <span className="ab-dialog-icon">
          <Icon size={21} />
        </span>
        <button
          type="button"
          className="ab-icon-button"
          aria-label="Close dialog"
          onClick={onClose}
          disabled={busy || !open}
        >
          <X size={18} />
        </button>
      </div>
      <h2 id={`${id}-title`}>{title}</h2>
      <p id={`${id}-description`}>{description}</p>
      <div className="ab-dialog-actions">{children}</div>
    </dialog>,
    document.body,
  );
}
