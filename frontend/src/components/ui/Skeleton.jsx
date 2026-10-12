import { cn } from "../../lib/utils.js";
export default function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn("ui-skeleton", className)}
      {...props}
    />
  );
}
