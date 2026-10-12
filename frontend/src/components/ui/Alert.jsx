import { cn } from "../../lib/utils.js";
export function Alert({ variant = "default", className, ...props }) {
  return (
    <div
      role="status"
      className={cn("ui-alert", `ui-alert-${variant}`, className)}
      {...props}
    />
  );
}
export function AlertTitle({ className, ...props }) {
  return <h3 className={cn("ui-alert-title", className)} {...props} />;
}
export function AlertDescription({ className, ...props }) {
  return <div className={cn("ui-alert-description", className)} {...props} />;
}
