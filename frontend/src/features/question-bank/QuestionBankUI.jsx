import { WorkspaceField, WorkspaceButton } from "@/components/ui/WorkspacePrimitives.jsx";

export function QBField({ label, children, hint, className = "" }) { return <WorkspaceField label={label} hint={hint} className={className}>{children}</WorkspaceField>; }
export function QBButton({ children, ...props }) { return <WorkspaceButton type="submit" variant="outline" {...props}>{children}</WorkspaceButton>; }
export function QBTag({ children, tone = "default" }) { return <span className={`fresh-tag tag-${tone}`}>{children}</span>; }
