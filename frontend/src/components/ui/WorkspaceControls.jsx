import {
  Children,
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Search,
  X,
} from "lucide-react";

function collectOptions(children, disabled = false) {
  return Children.toArray(children).flatMap((child) => {
    if (!child || typeof child !== "object") return [];
    if (child.type === Fragment)
      return collectOptions(child.props.children, disabled);
    if (child.type === "optgroup")
      return collectOptions(
        child.props.children,
        disabled || child.props.disabled,
      );
    if (child.type !== "option") return [];
    const label = Children.toArray(child.props.children).join("");
    return [
      {
        value: String(child.props.value ?? label),
        label,
        disabled: disabled || child.props.disabled,
      },
    ];
  });
}

// Native modal dialogs make the rest of the document inert. Keep their custom
// controls in that top layer so the options remain visible and focusable.
function getControlPortalTarget(trigger) {
  return trigger?.closest("dialog[open]") || trigger?.ownerDocument?.body || document.body;
}

function useControlPopover(open, setOpen, anchor, panel) {
  const [{ portalTarget, ...position }, setPosition] = useState({ top: 0, left: 0, width: 280, portalTarget: null });
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(Math.max(rect.width, 290), window.innerWidth - 24);
      const height = Math.min(
        panel.current?.offsetHeight || 350,
        window.innerHeight - 32,
      );
      const below = window.innerHeight - rect.bottom - 12;
      setPosition({
        portalTarget: getControlPortalTarget(anchor.current),
        width,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        top: Math.max(
          12,
          below >= height ? rect.bottom + 7 : rect.top - height - 7,
        ),
        maxHeight: window.innerHeight - 24,
      });
    };
    place();
    const resize = new ResizeObserver(place);
    if (panel.current) resize.observe(panel.current);
    const outside = (event) => {
      if (
        !anchor.current?.contains(event.target) &&
        !panel.current?.contains(event.target)
      )
        setOpen(false);
    };
    const keyboard = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        anchor.current?.focus();
      }
    };
    const scroll = (event) => {
      if (!panel.current?.contains(event.target)) setOpen(false);
    };
    const dialogClosed = () => setOpen(false);
    const dialog = portalTarget?.tagName === "DIALOG" ? portalTarget : null;
    dialog?.addEventListener("close", dialogClosed);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", scroll, true);
    return () => {
      resize.disconnect();
      dialog?.removeEventListener("close", dialogClosed);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [open, setOpen, anchor, panel, portalTarget]);
  return { position, portalTarget };
}

/** Keeps native form submission and validation while rendering an AcadBud listbox. */
export function WorkspaceSelect({
  children,
  className = "",
  id,
  onChange,
  value,
  defaultValue,
  disabled,
  ...props
}) {
  const generatedId = useId();
  const controlId = id || `ab-select-${generatedId}`;
  const native = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const search = useRef(null);
  const options = collectOptions(children);
  const [internal, setInternal] = useState(() =>
    String(defaultValue ?? options[0]?.value ?? ""),
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const selected = String(value ?? internal);
  const displayed =
    options.find((option) => option.value === selected) || options[0];
  const filtered = options.filter((option) =>
    option.label.toLowerCase().includes(query.toLowerCase()),
  );
  const enabled = filtered.filter((option) => !option.disabled);
  const current = Math.min(active, Math.max(0, enabled.length - 1));
  const { position, portalTarget } = useControlPopover(open, setOpen, trigger, panel);
  useEffect(() => {
    const form = native.current?.form;
    const reset = () => {
      setInternal(String(defaultValue ?? options[0]?.value ?? ""));
      setInvalid(false);
      setOpen(false);
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  });
  useEffect(() => {
    if (open) search.current?.focus();
  }, [open, portalTarget]);
  useEffect(() => {
    if (!open) return;
    panel.current
      ?.querySelector(".ab-option.is-focused")
      ?.scrollIntoView({ block: "nearest" });
  }, [open, active, query, portalTarget]);
  function choose(option) {
    if (!option || option.disabled) return;
    setInternal(option.value);
    setInvalid(false);
    const element = native.current;
    if (element) {
      element.value = option.value;
      element.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setOpen(false);
    trigger.current?.focus();
  }
  function show() {
    setQuery("");
    setActive(
      Math.max(
        0,
        options
          .filter((option) => !option.disabled)
          .findIndex((option) => option.value === selected),
      ),
    );
    setOpen(true);
  }
  function onKeyDown(event) {
    if (event.key === "Tab") {
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) =>
        Math.max(
          0,
          Math.min(
            enabled.length - 1,
            index + (event.key === "ArrowDown" ? 1 : -1),
          ),
        ),
      );
    }
    if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    }
    if (event.key === "End") {
      event.preventDefault();
      setActive(Math.max(0, enabled.length - 1));
    }
    if (event.key === "Enter") {
      event.preventDefault();
      choose(enabled[current]);
    }
  }
  return (
    <span className={`ab-control ab-select ${className}`}>
      <select
        {...props}
        ref={native}
        className="ab-native-control"
        value={value !== undefined ? value : internal}
        disabled={disabled}
        onChange={onChange || (() => {})}
        tabIndex={-1}
        aria-hidden="true"
        onInvalid={(event) => {
          event.preventDefault();
          setInvalid(true);
          props.onInvalid?.(event);
          trigger.current?.focus();
        }}
      >
        {children}
      </select>
      <button
        ref={trigger}
        id={controlId}
        type="button"
        className="ab-control-trigger"
        disabled={disabled}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? `${controlId}-list` : undefined}
        aria-label={props["aria-label"]}
        aria-labelledby={props["aria-labelledby"]}
        aria-required={props.required || undefined}
        aria-invalid={invalid || props["aria-invalid"] || undefined}
        aria-describedby={
          [props["aria-describedby"], invalid ? `${controlId}-error` : null].filter(Boolean).join(" ") || undefined
        }
        onClick={(event) => {
          event.preventDefault();
          if (open) setOpen(false);
          else show();
        }}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", " "].includes(event.key)) {
            event.preventDefault();
            show();
          }
        }}
      >
        <span>{displayed?.label || "Choose an option"}</span>
        <ChevronDown size={15} />
      </button>
      {invalid && (
        <span
          className="ab-control-validation"
          id={`${controlId}-error`}
          role="alert"
        >
          Choose an option to continue.
        </span>
      )}
      {open && portalTarget &&
        createPortal(
          <div
            ref={panel}
            className="ab-popover ab-select-menu"
            style={position}
            onKeyDown={onKeyDown}
          >
            <div className="ab-option-search">
              <Search size={15} />
              <input
                ref={search}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                placeholder="Find an option"
                aria-label="Filter options"
                role="combobox"
                aria-expanded="true"
                aria-controls={`${controlId}-list`}
                aria-activedescendant={
                  enabled[current]
                    ? `${controlId}-option-${options.indexOf(enabled[current])}`
                    : undefined
                }
              />
            </div>
            <div
              className="ab-option-list"
              id={`${controlId}-list`}
              role="listbox"
              aria-label={props["aria-label"] || displayed?.label || "Options"}
            >
              {filtered.map((option) => (
                <button
                  key={`${options.indexOf(option)}-${option.value}`}
                  id={`${controlId}-option-${options.indexOf(option)}`}
                  type="button"
                  tabIndex={-1}
                  role="option"
                  disabled={option.disabled}
                  aria-selected={option.value === selected}
                  className={`ab-option${enabled[current] === option ? " is-focused" : ""}`}
                  onPointerMove={() => {
                    if (!option.disabled) setActive(enabled.indexOf(option));
                  }}
                  onClick={(event) => {
                    event.preventDefault();
                    choose(option);
                  }}
                >
                  <span>{option.label}</span>
                  {option.value === selected && <Check size={14} />}
                </button>
              ))}
              {!filtered.length && (
                <p className="ab-control-empty">No matching options.</p>
              )}
            </div>
          </div>,
          portalTarget,
        )}
    </span>
  );
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function parseDate(value) {
  const date = new Date(`${String(value || "").slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/** Branded calendar, manual ISO entry and 24-hour time controls. */
export function WorkspaceDateField({
  type = "date",
  value,
  defaultValue = "",
  onChange,
  id,
  className = "",
  required,
  disabled,
  min,
  max,
  ...props
}) {
  const generatedId = useId();
  const controlId = id || `ab-date-${generatedId}`;
  const native = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const [internal, setInternal] = useState(defaultValue);
  const selected = String(value ?? internal ?? "");
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => parseDate(selected));
  const [draft, setDraft] = useState(selected);
  const [dateError, setDateError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const withTime = type === "datetime-local";
  const timeOnly = type === "time";
  const { position, portalTarget } = useControlPopover(open, setOpen, trigger, panel);
  useEffect(() => {
    const form = native.current?.form;
    const reset = () => {
      setInternal(defaultValue);
      setInvalid(false);
      setOpen(false);
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);
  useEffect(() => {
    if (open)
      panel.current
        ?.querySelector("[data-date-selected], [data-calendar-day], input")
        ?.focus();
  }, [open, portalTarget]);
  function commit(next) {
    if (next && ((min && next < min) || (max && next > max))) {
      setDateError(
        `Choose a value${min ? ` from ${min}` : ""}${max ? ` through ${max}` : ""}.`,
      );
      return;
    }
    setInternal(next);
    setInvalid(false);
    if (native.current) {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set;
      setter.call(native.current, next);
      native.current.dispatchEvent(new Event("input", { bubbles: true }));
    }
    setDateError("");
    setOpen(false);
    trigger.current?.focus();
  }
  function openCalendar() {
    setDraft(selected);
    setMonth(parseDate(selected));
    setDateError("");
    setOpen(true);
  }
  const year = month.getFullYear();
  const monthNumber = month.getMonth();
  const offset = (new Date(year, monthNumber, 1).getDay() + 6) % 7;
  const days = new Date(year, monthNumber + 1, 0).getDate();
  const today = dateKey(new Date());
  const hour = (withTime ? draft.split("T")[1] : draft)?.split(":")[0] || "09";
  const minute =
    (withTime ? draft.split("T")[1] : draft)?.split(":")[1] || "00";
  function chooseDate(key) {
    if (withTime) setDraft(`${key}T${hour}:${minute}`);
    else commit(key);
  }
  function keyboardDay(event, date) {
    const shifts = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -((date.getDay() + 6) % 7),
      End: 6 - ((date.getDay() + 6) % 7),
    };
    if (!(event.key in shifts)) return;
    event.preventDefault();
    const next = new Date(date);
    next.setDate(next.getDate() + shifts[event.key]);
    setMonth(next);
    requestAnimationFrame(() =>
      panel.current
        ?.querySelector(`[data-calendar-day="${dateKey(next)}"]`)
        ?.focus(),
    );
  }
  const displayed = !selected
    ? timeOnly
      ? "Choose time"
      : withTime
        ? "Choose date and time"
        : "Choose date"
    : timeOnly
      ? selected
      : `${parseDate(selected).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}${withTime ? ` · ${selected.split("T")[1] || ""}` : ""}`;
  return (
    <span className={`ab-control ab-date-field ${className}`}>
      <input
        {...props}
        ref={native}
        type="text"
        className="ab-native-control"
        value={value !== undefined ? value : internal}
        onChange={onChange || (() => {})}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onInvalid={(event) => {
          event.preventDefault();
          setInvalid(true);
          props.onInvalid?.(event);
          trigger.current?.focus();
        }}
      />
      <button
        ref={trigger}
        id={controlId}
        type="button"
        className="ab-control-trigger"
        disabled={disabled}
        aria-label={props["aria-label"]}
        aria-labelledby={props["aria-labelledby"]}
        aria-required={required || undefined}
        aria-invalid={invalid || props["aria-invalid"] || undefined}
        aria-describedby={
          [props["aria-describedby"], invalid ? `${controlId}-error` : null].filter(Boolean).join(" ") || undefined
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${controlId}-calendar` : undefined}
        onClick={(event) => {
          event.preventDefault();
          if (open) setOpen(false);
          else openCalendar();
        }}
      >
        {timeOnly ? <Clock3 size={15} /> : <CalendarDays size={15} />}
        <span>{displayed}</span>
        <ChevronDown size={14} />
      </button>
      {invalid && (
        <span
          className="ab-control-validation"
          id={`${controlId}-error`}
          role="alert"
        >
          Choose a {timeOnly ? "time" : "date"} to continue.
        </span>
      )}
      {open && portalTarget &&
        createPortal(
          <div
            ref={panel}
            id={`${controlId}-calendar`}
            role="dialog"
            aria-label={timeOnly ? "Choose study time" : "Choose academic date"}
            className="ab-popover ab-calendar"
            style={position}
            onKeyDown={(event) => {
              if (event.key === "Tab") {
                const controls = [
                  ...panel.current.querySelectorAll(
                    'button:not(:disabled), input, [tabindex="0"]',
                  ),
                ];
                const first = controls[0];
                const last = controls.at(-1);
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first?.focus();
                }
              }
            }}
          >
            <div className="ab-calendar-heading">
              <b>
                {timeOnly
                  ? "Study time"
                  : month.toLocaleDateString("en-IN", {
                      month: "long",
                      year: "numeric",
                    })}
              </b>
              {!timeOnly && (
                <>
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => setMonth(new Date(year, monthNumber - 1, 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => setMonth(new Date(year, monthNumber + 1, 1))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label="Close calendar"
                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                <X size={15} />
              </button>
            </div>
            {!timeOnly && (
              <>
                <div className="ab-calendar-week" aria-hidden="true">
                  {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
                    <span key={day}>{day}</span>
                  ))}
                </div>
                <div
                  className="ab-calendar-days"
                  key={`${year}-${monthNumber}`}
                >
                  {Array.from({ length: offset }, (_, i) => (
                    <span key={`space-${i}`} />
                  ))}
                  {Array.from({ length: days }, (_, i) => {
                    const date = new Date(year, monthNumber, i + 1);
                    const key = dateKey(date);
                    const chosen =
                      (withTime ? draft : selected).slice(0, 10) === key;
                    return (
                      <button
                        type="button"
                        key={key}
                        data-calendar-day={key}
                        data-date-selected={chosen || undefined}
                        aria-label={date.toLocaleDateString("en-IN", {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                        aria-pressed={chosen}
                        aria-current={key === today ? "date" : undefined}
                        disabled={Boolean(
                          (min && key < min.slice(0, 10)) ||
                          (max && key > max.slice(0, 10)),
                        )}
                        onClick={() => chooseDate(key)}
                        onKeyDown={(event) => keyboardDay(event, date)}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {(withTime || timeOnly) && (
              <div className="ab-time-fields">
                <label>
                  Hour
                  <input
                    aria-label="Hour"
                    inputMode="numeric"
                    maxLength={2}
                    value={hour}
                    onChange={(event) => {
                      const next = event.target.value
                        .replace(/\D/g, "")
                        .slice(0, 2);
                      setDraft(
                        `${withTime ? `${draft.slice(0, 10) || today}T` : ""}${next}:${minute}`,
                      );
                    }}
                  />
                </label>
                <span>:</span>
                <label>
                  Minute
                  <input
                    aria-label="Minute"
                    inputMode="numeric"
                    maxLength={2}
                    value={minute}
                    onChange={(event) => {
                      const next = event.target.value
                        .replace(/\D/g, "")
                        .slice(0, 2);
                      setDraft(
                        `${withTime ? `${draft.slice(0, 10) || today}T` : ""}${hour}:${next}`,
                      );
                    }}
                  />
                </label>
              </div>
            )}

            <form
              className="ab-date-entry"
              onSubmit={(event) => {
                event.preventDefault();
                event.stopPropagation();
                const candidate = draft.trim();
                const valid = timeOnly
                  ? /^([01]\d|2[0-3]):[0-5]\d$/.test(candidate)
                  : (withTime
                      ? /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(
                          candidate,
                        )
                      : /^\d{4}-\d{2}-\d{2}$/.test(candidate)) &&
                    dateKey(parseDate(candidate)) === candidate.slice(0, 10);
                if (!valid) {
                  setDateError(
                    `Use ${timeOnly ? "HH:MM" : withTime ? "YYYY-MM-DDTHH:MM" : "YYYY-MM-DD"}.`,
                  );
                  return;
                }
                commit(candidate);
              }}
            >
              <label>
                {timeOnly ? "24-hour time" : "Enter date"}
                <input
                  aria-label="Enter date or time manually"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={
                    timeOnly
                      ? "HH:MM"
                      : withTime
                        ? "YYYY-MM-DDTHH:MM"
                        : "YYYY-MM-DD"
                  }
                />
              </label>
              <button type="submit">Apply</button>
            </form>
            {dateError && (
              <p className="ab-date-error" role="alert">
                {dateError}
              </p>
            )}
            <div className="ab-calendar-footer">
              {!timeOnly && (
                <button type="button" onClick={() => chooseDate(today)}>
                  Today
                </button>
              )}
              {!required && (
                <button type="button" onClick={() => commit("")}>
                  Clear
                </button>
              )}
              <span>AcadBud planner</span>
            </div>
          </div>,
          portalTarget,
        )}
    </span>
  );
}
