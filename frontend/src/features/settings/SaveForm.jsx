import { useEffect, useState } from "react";

import { Check, RefreshCw } from "lucide-react";
import { FormFeedbackProvider } from "@/components/ui/WorkspacePrimitives.jsx";

export default function SaveForm({
  onSave,
  onDirty,
  notify,
  children,
  label = "Save preferences",
  onPendingChange,
}) {
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  useEffect(() => {
    if (!dirty) return;
    const leave = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
  return (
    <form
      onChange={(event) => {
        const name = event.target.name;
        if (name)
          setFieldErrors((errors) => ({ ...errors, [name]: undefined }));
        setDirty(true);
        onDirty(true);
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        setFieldErrors({});
        setSaving(true);
        onPendingChange?.(true);
        try {
          await onSave(data);
          setDirty(false);
          onDirty(false);
          notify("Changes saved.");
        } catch (error) {
          setFieldErrors(error.fieldErrors || {});
          const firstInvalid = Object.keys(error.fieldErrors || {})[0];
          if (firstInvalid)
            window.setTimeout(
              () => form.elements.namedItem(firstInvalid)?.focus?.(),
              0,
            );
          notify(
            error.message ||
              "Changes could not be saved. Your entries are still here.",
            true,
          );
        } finally {
          setSaving(false);
          onPendingChange?.(false);
        }
      }}
    >
      <FormFeedbackProvider errors={fieldErrors}>
        <fieldset className="ab-settings-fields" disabled={saving}>
          {children}
          <div className="ab-settings-save">
            <span>
              {saving
                ? "Saving changes…"
                : dirty
                  ? "You have unsaved changes"
                  : "Up to date"}
            </span>
            <button
              className="fresh-action fresh-action-solid"
              disabled={saving || !dirty}
              type="submit"
            >
              {saving ? (
                <RefreshCw size={14} className="ab-busy-spin" />
              ) : (
                <Check size={14} />
              )}
              {saving ? "Saving…" : label}
            </button>
          </div>
        </fieldset>
      </FormFeedbackProvider>
    </form>
  );
}
