import { WorkspacePanel, WorkspaceField } from "@/components/ui/WorkspacePrimitives.jsx";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";

export const Panel = ({ children, ...props }) => (
  <WorkspacePanel className="ab-settings-card" {...props}>
    {children}
  </WorkspacePanel>
);
export const Field = ({ title, hint, children }) => (
  <WorkspaceField label={title} hint={hint}>
    {children}
  </WorkspaceField>
);
export const Toggle = ({ name, title, detail, checked }) => (
  <label className="ab-setting-toggle">
    <span>
      <b>{title}</b>
      <small>{detail}</small>
    </span>
    <input type="checkbox" name={name} defaultChecked={checked} />
  </label>
);
export function Select({ label, name, value, options, ...props }) {
  return (
    <WorkspaceSelect
      {...props}
      aria-label={label}
      name={name}
      defaultValue={value}
    >
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </WorkspaceSelect>
  );
}
