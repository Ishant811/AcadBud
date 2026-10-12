import { cn } from "../../lib/utils.js";
import { badgeVariants } from "./variants.js";

export default function Badge({ className, variant, ...props }) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
