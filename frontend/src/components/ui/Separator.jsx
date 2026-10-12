import { cn } from "../../lib/utils.js";
export default function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}) {
  const isHorizontal = orientation === "horizontal";
  return (
    <div
      role={decorative ? "none" : "separator"}
      aria-orientation={decorative ? undefined : orientation}
      className={cn(
        "ui-separator",
        isHorizontal ? "ui-separator-horizontal" : "ui-separator-vertical",
        className,
      )}
      {...props}
    />
  );
}
