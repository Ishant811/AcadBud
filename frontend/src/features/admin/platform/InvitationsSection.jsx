import { confirmAction } from "@/lib/confirmAction.js";
import { useState } from "react";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";

import { Clipboard, RefreshCw, UserRoundPlus } from "lucide-react";

import {
  AdminCard,
  AdminField,
  AdminButton,
  AdminTag,
} from "@/features/admin/platform/PlatformAdminUI.jsx";
import { stamp } from "@/features/admin/platform/platformAdminData.js";
export default function InvitationsSection({
  adminApi,
  busy,
  inviteRole,
  setInviteRole,
  inviteToken,
  loading,
  resourceErrors,
  colleges,
  cohorts,
  subjects,
  invitations,
  reload,
  perform,
  createInvitation,
}) {
  const [accountUpgrade, setAccountUpgrade] = useState(false);
  return (
    <>
      <AdminCard className="fresh-invitation-create">
        <div className="fresh-section-title">
          <div>
            <span className="fresh-overline">CONTROLLED REGISTRATION</span>
            <h2>Issue an invitation</h2>
            <p>
              Invitation tokens are shown at creation. The recipient must
              register using the invited email.
            </p>
          </div>
          <UserRoundPlus size={21} />
        </div>
        <form
          className="fresh-admin-form fresh-invitation-form"
          onSubmit={createInvitation}
          onReset={() => setAccountUpgrade(false)}
        >
          <AdminField label="Invitation type">
            <WorkspaceSelect
              aria-label="Invitation type"
              name="account_upgrade"
              value={String(accountUpgrade)}
              onChange={(event) =>
                setAccountUpgrade(event.target.value === "true")
              }
            >
              <option value="false">New account</option>
              <option value="true">Upgrade existing account sign-in</option>
            </WorkspaceSelect>
          </AdminField>
          {accountUpgrade && (
            <p>
              Your existing profile, roles and class access stay unchanged.
              Email verification and the previous AcadBud password are required
              to link the account.
            </p>
          )}
          <AdminField label="Email address">
            <input
              name="email"
              type="email"
              required
              placeholder="person@college.edu"
            />
          </AdminField>
          {accountUpgrade ? (
            <input type="hidden" name="role" value="student" />
          ) : (
            <AdminField label="Role">
              <WorkspaceSelect
                aria-label="Role"
                name="role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
              >
                <option value="student">Student</option>
                <option value="cr">Class representative</option>
                <option value="faculty">Faculty</option>
              </WorkspaceSelect>
            </AdminField>
          )}
          <AdminField label="Cohort">
            <WorkspaceSelect aria-label="Cohort" name="cohort_id" required>
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.branch} · {c.admission_year} ·{" "}
                  {colleges.find((x) => x.id === c.college_id)?.name ||
                    "College"}
                </option>
              ))}
            </WorkspaceSelect>
          </AdminField>
          {!accountUpgrade && inviteRole === "faculty" && (
            <AdminField label="Subject assignment">
              <WorkspaceSelect
                aria-label="Subject assignment"
                name="subject_id"
                required
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </WorkspaceSelect>
            </AdminField>
          )}
          <AdminField label="Expires in">
            <WorkspaceSelect
              aria-label="Expires in"
              name="expires_in_days"
              defaultValue="7"
            >
              <option value="1">1 day</option>
              <option value="3">3 days</option>
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
            </WorkspaceSelect>
          </AdminField>
          <AdminButton
            type="submit"
            disabled={
              busy ||
              loading ||
              !cohorts.length ||
              Boolean(
                resourceErrors.cohorts ||
                resourceErrors.colleges ||
                (!accountUpgrade &&
                  inviteRole === "faculty" &&
                  resourceErrors.subjects),
              ) ||
              (!accountUpgrade && inviteRole === "faculty" && !subjects.length)
            }
          >
            {accountUpgrade ? "Create upgrade invitation" : "Create invitation"}
          </AdminButton>
        </form>
        {inviteToken && (
          <div className="fresh-token-reveal">
            <b>Copy this token now</b>
            <code>{inviteToken}</code>
            <AdminButton
              variant="outline"
              onClick={() => navigator.clipboard?.writeText(inviteToken)}
            >
              <Clipboard size={14} /> Copy token
            </AdminButton>
            <small>It will not be shown again after leaving this screen.</small>
          </div>
        )}
      </AdminCard>
      <AdminCard className="fresh-invitation-history">
        <div className="fresh-section-title fresh-invitation-history-heading">
          <div>
            <span className="fresh-overline">INVITATION LEDGER</span>
            <h2>Recent invitations</h2>
            <p>
              {loading
                ? "Refreshing…"
                : resourceErrors.invitations
                  ? "Records unavailable"
                  : `${invitations.length} records`}
            </p>
          </div>
          <AdminTag>
            {resourceErrors.invitations
              ? "Unavailable"
              : loading
                ? "Refreshing"
                : `${invitations.length} total`}
          </AdminTag>
        </div>
        {resourceErrors.invitations && (
          <div className="fresh-admin-empty is-unavailable" role="alert">
            Could not load invitations: {resourceErrors.invitations}{" "}
            <AdminButton variant="outline" onClick={reload} disabled={loading}>
              <RefreshCw size={14} /> Retry
            </AdminButton>
          </div>
        )}
        {!resourceErrors.invitations && invitations.length ? (
          invitations.map((item) => (
            <div
              className="fresh-admin-record fresh-admin-record-compact"
              key={item.id}
            >
              <div className="fresh-admin-record-copy">
                <b>{item.email}</b>
                <span>
                  {item.role} · Cohort {item.cohort_id} · expires{" "}
                  {stamp(item.expires_at)}
                </span>
              </div>
              <AdminTag
                tone={
                  item.used_at ? "sage" : item.revoked_at ? "clay" : "default"
                }
              >
                {item.used_at
                  ? "Redeemed"
                  : item.revoked_at
                    ? "Revoked"
                    : "Unused"}
              </AdminTag>
              {!item.used_at && !item.revoked_at && (
                <AdminButton
                  variant="quiet"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await confirmAction(
                        `Revoke invitation for ${item.email}?`,
                      )
                    )
                      perform(
                        () => adminApi.revokeInvitation(item.id),
                        "Invitation revoked.",
                      );
                  }}
                >
                  Revoke
                </AdminButton>
              )}
            </div>
          ))
        ) : !resourceErrors.invitations ? (
          <div className="fresh-admin-empty">No invitations created yet.</div>
        ) : null}
      </AdminCard>
    </>
  );
}
