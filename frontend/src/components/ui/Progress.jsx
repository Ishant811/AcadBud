import { cn } from "../../lib/utils.js";
export default function Progress({
  value = 0,
  className,
  indicatorClassName,
  ...props
}) {
  const safeValue = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safeValue}
      className={cn("ui-progress", className)}
      {...props}
    >
      <span
        className={cn("ui-progress-indicator", indicatorClassName)}
        style={{ width: `${safeValue}%` }}
      />
    </div>
  );
}
