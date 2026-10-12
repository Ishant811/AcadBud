import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "../../lib/utils.js";

function textFromChildren(children) {
  return Children.toArray(children).map((child) => {
    if (typeof child === "string" || typeof child === "number") return String(child);
    if (isValidElement(child)) return textFromChildren(child.props.children);
    return "";
  }).join("");
}

function normalizeOptions(children) {
  const groups = [];
  Children.toArray(children).forEach((child, index) => {
    if (!isValidElement(child)) return;
    if (child.type === "optgroup") {
      const options = Children.toArray(child.props.children)
        .filter((option) => isValidElement(option) && option.type === "option")
        .map((option, optionIndex) => ({
          value: String(option.props.value ?? textFromChildren(option.props.children)),
          label: textFromChildren(option.props.children).trim(),
          disabled: Boolean(option.props.disabled),
          key: option.key ?? `${index}-${optionIndex}`,
        }));
      groups.push({ label: child.props.label, options });
    } else if (child.type === "option") {
      groups.push({
        label: null,
        options: [{
          value: String(child.props.value ?? textFromChildren(child.props.children)),
          label: textFromChildren(child.props.children).trim(),
          disabled: Boolean(child.props.disabled),
          key: child.key ?? index,
        }],
      });
    }
  });
  return groups;
}

export default function Select({
  className,
  children,
  value,
  defaultValue,
  onChange,
  disabled = false,
  required = false,
  name,
  id,
  ...buttonProps
}) {
  const generatedId = useId();
  const listboxId = `select-list-${generatedId.replaceAll(":", "")}`;
  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  const searchRef = useRef(null);
  const optionRefs = useRef([]);
  const [internalValue, setInternalValue] = useState(() => {
    if (defaultValue !== undefined) return String(defaultValue ?? "");
    return normalizeOptions(children).flatMap((group) => group.options).find((option) => !option.disabled)?.value || "";
  });
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [popupPosition, setPopupPosition] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const groups = useMemo(() => normalizeOptions(children), [children]);
  const options = useMemo(() => groups.flatMap((group) => group.options), [groups]);
  const initialValue = defaultValue !== undefined
    ? String(defaultValue ?? "")
    : options.find((option) => !option.disabled)?.value || "";
  const hasEmptyOption = options.some((option) => option.value === "");
  const selectedValue = value === undefined
    ? internalValue === "" && !hasEmptyOption ? initialValue : internalValue
    : String(value ?? "");
  const selectedOption = options.find((option) => option.value === selectedValue);
  const needsSearch = options.length > 8;
  const filteredGroups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return groups.map((group) => ({
      ...group,
      options: group.options.filter((option) => !query || option.label.toLocaleLowerCase().includes(query)),
    })).filter((group) => group.options.length);
  }, [groups, search]);
  const filteredOptions = useMemo(() => filteredGroups.flatMap((group) => group.options), [filteredGroups]);

  useEffect(() => {
    if (!open) return undefined;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const margin = 10;
      const below = window.innerHeight - rect.bottom - margin;
      const above = rect.top - margin;
      const opensAbove = below < 230 && above > below;
      const available = Math.max(120, Math.min(340, opensAbove ? above : below));
      const width = Math.min(rect.width, window.innerWidth - margin * 2);
      const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
      setPopupPosition({
        left,
        width,
        maxHeight: available,
        top: opensAbove ? Math.max(margin, rect.top - available - 7) : rect.bottom + 7,
      });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (triggerRef.current?.contains(event.target) || popupRef.current?.contains(event.target)) return;
      setOpen(false);
      setSearch("");
    };
    const onEscape = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        setSearch("");
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  useEffect(() => {
    const form = triggerRef.current?.closest("form");
    if (!form) return undefined;
    const reset = () => {
      setInvalid(false);
      const nextValue = initialValue;
      if (value === undefined) setInternalValue(nextValue);
      else if (String(value ?? "") !== nextValue) {
        onChange?.({
          target: { value: nextValue, name },
          currentTarget: { value: nextValue, name },
        });
      }
    };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [initialValue, name, onChange, value]);

  useEffect(() => {
    if (open && needsSearch) searchRef.current?.focus();
  }, [open, needsSearch]);

  function choose(option) {
    if (!option || option.disabled) return;
    if (value === undefined) setInternalValue(option.value);
    setInvalid(false);
    onChange?.({
      target: { value: option.value, name },
      currentTarget: { value: option.value, name },
    });
    setOpen(false);
    setSearch("");
    triggerRef.current?.focus();
  }

  function moveActive(direction) {
    const enabled = filteredOptions.map((option, index) => ({ option, index })).filter(({ option }) => !option.disabled);
    if (!enabled.length) return;
    const current = enabled.findIndex(({ index }) => index === activeIndex);
    const next = current < 0 ? 0 : (current + direction + enabled.length) % enabled.length;
    const index = enabled[next].index;
    setActiveIndex(index);
    optionRefs.current[index]?.focus();
  }

  function handleOptionKeyDown(event, index) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const enabled = filteredOptions.map((option, optionIndex) => ({ option, index: optionIndex })).filter(({ option }) => !option.disabled);
      const current = enabled.findIndex((item) => item.index === index);
      const next = enabled[(current + direction + enabled.length) % enabled.length]?.index;
      if (next !== undefined) {
        setActiveIndex(next);
        optionRefs.current[next]?.focus();
      }
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const enabled = filteredOptions.map((option, optionIndex) => ({ option, index: optionIndex })).filter(({ option }) => !option.disabled);
      const next = event.key === "Home" ? enabled[0]?.index : enabled.at(-1)?.index;
      if (next !== undefined) {
        setActiveIndex(next);
        optionRefs.current[next]?.focus();
      }
    }
  }

  function handleTriggerKeyDown(event) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      if (!open) {
        const selectedIndex = options.findIndex((option) => option.value === selectedValue);
        const initialIndex = selectedIndex >= 0 && !options[selectedIndex]?.disabled
          ? selectedIndex
          : options.findIndex((option) => !option.disabled);
        setActiveIndex(Math.max(0, initialIndex));
        setOpen(true);
      } else if (event.key === "ArrowDown") moveActive(1);
      else if (event.key === "ArrowUp") moveActive(-1);
      else if (event.key === "Enter" || event.key === " ") choose(filteredOptions[activeIndex]);
      return;
    }
    if (event.key === "Escape" && open) {
      setOpen(false);
      setSearch("");
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !needsSearch) {
      const matchIndex = options.findIndex((option) => !option.disabled && option.label.toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase()));
      if (matchIndex >= 0) {
        setActiveIndex(matchIndex);
        setOpen(true);
      }
    }
  }

  let flatIndex = 0;
  return (
    <span className={cn("ui-select-wrap", className)}>
      <button
        {...buttonProps}
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className={`ui-select-trigger${invalid ? " invalid" : ""}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        onClick={() => {
          setOpen((current) => !current);
          setSearch("");
          const selectedIndex = options.findIndex((option) => option.value === selectedValue);
          const initialIndex = selectedIndex >= 0 && !options[selectedIndex]?.disabled
            ? selectedIndex
            : options.findIndex((option) => !option.disabled);
          setActiveIndex(Math.max(0, initialIndex));
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className={`ui-select-value${selectedOption?.value ? "" : " placeholder"}`}>
          {selectedOption?.label || groups.flatMap((group) => group.options).find((option) => option.value === "")?.label || "Select an option"}
        </span>
        <ChevronDown size={16} aria-hidden="true" className={`ui-select-chevron${open ? " open" : ""}`} />
      </button>
      <select
        className="ui-select-native"
        name={name}
        value={selectedValue}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={() => {}}
        onInvalid={(event) => {
          event.preventDefault();
          setInvalid(true);
          triggerRef.current?.focus();
        }}
        style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0, opacity: 0, pointerEvents: "none" }}
      >
        {children}
      </select>
      {open && popupPosition && createPortal(
        <div
          ref={popupRef}
          id={listboxId}
          className="ui-select-popover"
          role="listbox"
          style={{ left: popupPosition.left, top: popupPosition.top, width: popupPosition.width, maxHeight: popupPosition.maxHeight }}
        >
          {needsSearch && (
            <label className="ui-select-search">
              <Search size={15} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setActiveIndex(0); }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" && filteredOptions.length) {
                    event.preventDefault();
                    const index = filteredOptions.findIndex((option) => !option.disabled);
                    if (index >= 0) { setActiveIndex(index); optionRefs.current[index]?.focus(); }
                  }
                }}
                placeholder="Filter options…"
                aria-label="Filter options"
              />
            </label>
          )}
          <div className="ui-select-options">
            {filteredGroups.length ? filteredGroups.map((group, groupIndex) => (
              <div className="ui-select-group" key={`${group.label || "options"}-${groupIndex}`}>
                {group.label && <div className="ui-select-group-label">{group.label}</div>}
                {group.options.map((option) => {
                  const index = flatIndex++;
                  const active = option.value === selectedValue;
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      disabled={option.disabled}
                      className={`ui-select-option${active ? " selected" : ""}${index === activeIndex ? " active" : ""}`}
                      key={option.key}
                      ref={(element) => { optionRefs.current[index] = element; }}
                      onKeyDown={(event) => handleOptionKeyDown(event, index)}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(option)}
                    >
                      <span>{option.label}</span>
                      {active && <Check size={15} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )) : <div className="ui-select-empty">No matching options</div>}
          </div>
        </div>,
        document.body,
      )}
    </span>
  );
}
