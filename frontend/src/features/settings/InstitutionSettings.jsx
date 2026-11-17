import { useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { WorkspaceLoading, StatusNotice } from "@/components/ui/WorkspacePrimitives.jsx";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";

import { confirmAction } from "@/lib/confirmAction.js";

import { Panel, Field, Toggle } from "./SettingsUI.jsx";

import SaveForm from "./SaveForm.jsx";

export default function InstitutionSettings({
  w,
  onDirty,
  notify,
  dirty,
  setPending,
  pending,
}) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState("");
  const collegesQuery = useQuery({
    queryKey: ["settings-colleges", w.user?.id],
    queryFn: () => w.adminApi.listColleges(),
    enabled: Boolean(w.context?.is_platform_admin),
    staleTime: 60_000,
  });
  const colleges = w.context?.is_platform_admin
    ? collegesQuery.data || []
    : (w.context?.college_admin_grants || []).map((grant) => ({
        id: grant.college_id,
        name: grant.college_name,
      }));
  const collegeId = chosen || String(colleges[0]?.id || "");
  const query = useQuery({
    queryKey: ["institution-settings", w.user?.id, collegeId],
    queryFn: () => w.accountApi.getCollegeSettings(collegeId),
    enabled: Boolean(collegeId),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  if (collegesQuery.isLoading || (collegeId && query.isPending))
    return (
      <WorkspaceLoading
        variant="form"
        label="Loading institution settings"
        compact
      />
    );
  if (collegesQuery.error || query.error)
    return (
      <StatusNotice
        title="Institution settings unavailable"
        tone="error"
        action={
          <button
            type="button"
            className="fresh-action fresh-action-outline"
            onClick={() => {
              void collegesQuery.refetch();
              void query.refetch();
            }}
          >
            Retry
          </button>
        }
      >
        {(collegesQuery.error || query.error).message}
      </StatusNotice>
    );
  return (
    <>
      <Panel>
        <h3>Your institution</h3>
        <p className="fresh-body-copy">
          Changes apply to the selected institution and are recorded in its
          audit history.
        </p>
        <Field title="Institution">
          <WorkspaceSelect
            aria-label="Institution"
            value={collegeId}
            disabled={pending}
            onChange={async (event) => {
              const next = event.target.value;
              if (
                dirty &&
                !(await confirmAction(
                  "Unsaved institution changes will be discarded.",
                  {
                    title: "Switch institution?",
                    confirmLabel: "Discard changes",
                  },
                ))
              )
                return;
              setChosen(next);
              onDirty(false);
            }}
          >
            {colleges.map((college) => (
              <option key={college.id} value={college.id}>
                {college.name}
              </option>
            ))}
          </WorkspaceSelect>
        </Field>
      </Panel>
      {query.data && (
        <Panel>
          <SaveForm
            onPendingChange={setPending}
            key={`${collegeId}:${JSON.stringify(query.data)}`}
            onDirty={onDirty}
            notify={notify}
            label="Save institution settings"
            onSave={async (form) => {
              const proposed = {
                welcome_note: String(form.get("welcome_note") || ""),
                support_email:
                  String(form.get("support_email") || "").trim() || null,
                support_url:
                  String(form.get("support_url") || "").trim() || null,
                access_requests_enabled:
                  form.get("access_requests_enabled") === "on",
              };
              const patch = Object.fromEntries(
                Object.entries(proposed).filter(
                  ([key, value]) => query.data[key] !== value,
                ),
              );
              const saved = await w.accountApi.saveCollegeSettings(
                collegeId,
                patch,
              );
              queryClient.setQueryData(
                ["institution-settings", w.user?.id, collegeId],
                saved,
              );
              await queryClient.invalidateQueries({
                queryKey: ["onboarding", "support", collegeId],
              });
            }}
          >
            <h3>Student onboarding & support</h3>
            <p className="fresh-body-copy">
              These details appear when students select this institution during
              setup. Keep them suitable for public display.
            </p>
            <Field
              title="Welcome and access guidance"
              hint="Explain who reviews requests and how students can get help."
            >
              <textarea
                name="welcome_note"
                rows={4}
                maxLength={400}
                defaultValue={query.data.welcome_note}
              />
            </Field>
            <div className="fresh-form-grid">
              <Field title="Support email">
                <input
                  type="email"
                  name="support_email"
                  autoComplete="off"
                  defaultValue={query.data.support_email || ""}
                />
              </Field>
              <Field title="Support page" hint="Use an HTTPS address.">
                <input
                  type="url"
                  name="support_url"
                  placeholder="https://"
                  defaultValue={query.data.support_url || ""}
                />
              </Field>
            </div>
            <Toggle
              name="access_requests_enabled"
              title="Accept new class-access requests"
              detail="Students can request review of their selected cohort. Existing memberships and pending requests remain intact."
              checked={query.data.access_requests_enabled}
            />
          </SaveForm>
        </Panel>
      )}
      {!colleges.length && (
        <Panel>
          <p>No institution is available within your administrator scope.</p>
        </Panel>
      )}
    </>
  );
}
