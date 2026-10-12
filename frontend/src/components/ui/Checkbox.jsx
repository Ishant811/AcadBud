import { forwardRef } from "react";
import { Check } from "lucide-react";
import { cn } from "../../lib/utils.js";

const Checkbox = forwardRef(function Checkbox(
  { className, checked, defaultChecked, disabled, onChange, ...props },
  ref,
) {
  return (
    <span
      className={cn(
        "ui-checkbox-wrap",
        disabled && "ui-checkbox-disabled",
        className,
      )}
    >
      <input
        ref={ref}
        className="ui-checkbox-native"
        type="checkbox"
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        onChange={onChange}
        {...props}
      />
      <span className="ui-checkbox-indicator" aria-hidden="true">
        {(checked ?? defaultChecked) ? (
          <Check size={13} strokeWidth={2.5} />
        ) : null}
      </span>
    </span>
  );
});
export default Checkbox;
