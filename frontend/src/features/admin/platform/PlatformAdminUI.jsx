import { WorkspaceField, WorkspacePanel, WorkspaceButton } from "@/components/ui/WorkspacePrimitives.jsx";

export function AdminCard({ children, className = "" }) { return <WorkspacePanel className={className}>{children}</WorkspacePanel>; }
export function AdminField({ label, children, hint, className = "" }) { return <WorkspaceField label={label} hint={hint} className={className}>{children}</WorkspaceField>; }
export function AdminButton({ children, variant = "solid", ...props }) { return <WorkspaceButton type="submit" variant={variant} {...props}>{children}</WorkspaceButton>; }
export function AdminTag({ children, tone = "default" }) { return <span className={`fresh-tag tag-${tone}`}>{children}</span>; }
