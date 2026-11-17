import { LegalLinks } from "@/features/legal/LegalPages.jsx";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { ArrowRight, Check, ChevronRight, Download, LogOut } from "lucide-react";
import { WorkspaceHeading, StatusNotice, WorkspaceToast } from "@/components/ui/WorkspacePrimitives.jsx";

import { DEFAULT_PREFERENCES } from "@/app/useAccountPreferences.js";
import { confirmAction } from "@/lib/confirmAction.js";

import AccountSecurityPanel from "@/features/settings/AccountSecurityPanel.jsx";
import { Panel, Field, Toggle, Select } from "./SettingsUI.jsx";
import { SECTIONS } from "./settingsData.js";
import SaveForm from "./SaveForm.jsx";
import InstitutionSettings from "./InstitutionSettings.jsx";
import ConnectionPanel from "./ConnectionPanel.jsx";
export default function SettingsPage({ workspace: w }) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const [notice, setNotice] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [exporting, setExporting] = useState(false);
  const staff = Boolean(
    w.context?.is_platform_admin || w.context?.faculty_assignments?.length,
  );
  const institutionAdmin = Boolean(
    w.context?.is_platform_admin || w.context?.is_college_admin,
  );
  const sections = SECTIONS.filter(
    ([key]) =>
      (key !== "teaching" || staff) &&
      (key !== "institution" || institutionAdmin),
  );
  const section = sections.some(([key]) => key === params.get("section"))
    ? params.get("section")
    : "account";
  const prefs = { ...DEFAULT_PREFERENCES, ...w.preferences };
  const selection = w.context?.student_selection || {};
  const notify = (message, error = false) => {
    if (!error && w.setNotice) {
      setNotice(null);
      w.setNotice(message);
    } else setNotice({ message, error });
  };
  async function navigateSection(key) {
    if (pending || key === section) return;
    if (
      dirty &&
      !(await confirmAction("Your unsaved settings will be discarded.", {
        title: "Leave without saving?",
        confirmLabel: "Discard changes",
      }))
    )
      return;
    setDirty(false);
    setNotice(null);
    navigate(
      { pathname: "/settings", search: `?section=${encodeURIComponent(key)}` },
      { preventScrollReset: true },
    );
  }
  const save = (keys) => async (form) => {
    if (w.preferencesError)
      throw new Error("Reload your saved preferences before making changes.");
    const patch = Object.fromEntries(
      keys.map(([name, type]) => [
        name,
        type === "number"
          ? Number(form.get(name))
          : type === "boolean"
            ? form.get(name) === "on"
            : String(form.get(name)),
      ]),
    );
    await w.savePreferences(
      Object.fromEntries(
        Object.entries(patch).filter(([key, value]) => prefs[key] !== value),
      ),
    );
    if (section === "notifications") await w.loadNotifications?.();
  };
  const formKey = `${section}:${JSON.stringify(prefs)}`;
  async function downloadBackup() {
    setExporting(true);
    try {
      const backup = await w.accountApi.studyBackup();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "acadbud-study-backup.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(
        backup.truncated?.length
          ? `Backup downloaded. These collections reached the 10,000-record limit: ${backup.truncated.join(", ")}.`
          : "Your study backup was downloaded.",
      );
    } catch (error) {
      notify(error.message || "Your backup could not be downloaded.", true);
    } finally {
      setExporting(false);
    }
  }
  return (
    <div className="fresh-workspace ab-settings" data-workspace="preferences">
      <WorkspaceHeading
        eyebrow="YOUR WORKSPACE"
        title="Settings"
        description="Make AcadBud work around your study routine, accessibility needs and responsibilities."
      />
      {notice?.error && (
        <StatusNotice
          title="Changes need attention"
          tone="error"
          onDismiss={() => setNotice(null)}
        >
          {notice.message}
        </StatusNotice>
      )}
      {notice && !notice.error && (
        <div className="ab-toast-region">
          <WorkspaceToast
            key={notice.message}
            message={notice.message}
            onDismiss={() => setNotice(null)}
          />
        </div>
      )}
      {w.preferencesError && (
        <StatusNotice
          title="Saved preferences could not be loaded"
          tone="error"
          action={
            <button
              className="fresh-action fresh-action-outline"
              type="button"
              onClick={() => w.retryPreferences?.()}
            >
              Retry preferences
            </button>
          }
        >
          {w.preferencesError} Defaults are in use. Retry before changing saved
          preferences.
        </StatusNotice>
      )}
      <div className="ab-settings-layout">
        <nav className="ab-settings-navigation" aria-label="Settings sections">
          {sections.map(([key, label, Icon]) => (
            <Link
              key={key}
              to={`/settings?section=${key}`}
              className={section === key ? "is-active" : ""}
              aria-current={section === key ? "page" : undefined}
              aria-disabled={pending || undefined}
              aria-controls="settings-panel"
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                void navigateSection(key);
              }}
            >
              <Icon size={16} />
              <span>{label}</span>
              <ChevronRight size={14} />
            </Link>
          ))}
        </nav>
        <div className="ab-settings-panel" id="settings-panel" key={section}>
          <header className="ab-settings-section-heading">
            <span className="fresh-overline">
              {section === "institution"
                ? "INSTITUTION CONTROLS"
                : "ACCOUNT PREFERENCES"}
            </span>
            <h2>{sections.find(([key]) => key === section)?.[1]}</h2>
          </header>
          {section === "account" && (
            <>
              <Panel>
                <div className="ab-account-identity">
                  <span>
                    {String(w.user?.full_name || w.user?.email || "A")
                      .slice(0, 1)
                      .toUpperCase()}
                  </span>
                  <div>
                    <h3>{w.user?.full_name || "Your account"}</h3>
                    <p>{w.user?.email}</p>
                  </div>
                </div>
                <SaveForm
                  onPendingChange={setPending}
                  onDirty={setDirty}
                  notify={notify}
                  label="Save account details"
                  onSave={async (form) => {
                    await w.accountApi.updateProfile({
                      full_name: String(form.get("full_name")),
                    });
                    await w.refreshContext();
                  }}
                >
                  <Field
                    title="Display name"
                    hint="Used in your account and recorded administrative actions."
                  >
                    <input
                      name="full_name"
                      autoComplete="name"
                      minLength={2}
                      maxLength={120}
                      required
                      defaultValue={w.user?.full_name || ""}
                    />
                  </Field>
                  <div className="ab-detail-rows">
                    <div>
                      <span>Email address</span>
                      <b>{w.user?.email}</b>
                    </div>
                    <div>
                      <span>Workspace role</span>
                      <b>
                        {w.context?.is_platform_admin
                          ? "Platform administrator"
                          : w.context?.is_college_admin
                            ? "College administrator"
                            : staff
                              ? "Faculty"
                              : "Student"}
                      </b>
                    </div>
                  </div>
                  <p className="fresh-muted-note">
                    Email and authentication changes are managed by your sign-in
                    provider. Editing your name does not change your
                    permissions.
                  </p>
                </SaveForm>
              </Panel>
              <Panel>
                <div className="ab-signout-row">
                  <div>
                    <h3>Sign out on this device</h3>
                    <p>Your saved study records stay with your account.</p>
                  </div>
                  <button
                    type="button"
                    className="fresh-action fresh-action-danger"
                    onClick={w.logout}
                    disabled={pending}
                  >
                    <LogOut size={14} /> Sign out
                  </button>
                </div>
              </Panel>
            </>
          )}
          {section === "study" && (
            <Panel>
              <SaveForm
                onPendingChange={setPending}
                key={formKey}
                onDirty={setDirty}
                notify={notify}
                onSave={save([
                  ["study_items_per_day", "number"],
                  ["quiz_question_count", "number"],
                  ["quiz_duration_minutes", "number"],
                ])}
              >
                <h3>A realistic study routine</h3>
                <p className="fresh-body-copy">
                  Used as defaults for new plans and quizzes. Existing sessions
                  and attempts are unchanged.
                </p>
                <Field
                  title="Topics per study day"
                  hint="The weekly plan uses this capacity; exam plans can override it."
                >
                  <Select
                    label="Topics per study day"
                    name="study_items_per_day"
                    value={prefs.study_items_per_day}
                    options={[1, 2, 3, 4, 5, 6].map((value) => [
                      value,
                      `${value} ${value === 1 ? "topic" : "topics"}`,
                    ])}
                  />
                </Field>
                <div className="fresh-form-grid">
                  <Field title="Questions per new quiz">
                    <input
                      type="number"
                      name="quiz_question_count"
                      min={1}
                      max={40}
                      required
                      defaultValue={prefs.quiz_question_count}
                    />
                  </Field>
                  <Field
                    title="Quiz timer (minutes)"
                    hint="0 creates an untimed default."
                  >
                    <input
                      type="number"
                      name="quiz_duration_minutes"
                      min={0}
                      max={180}
                      required
                      defaultValue={prefs.quiz_duration_minutes}
                    />
                  </Field>
                </div>
              </SaveForm>
            </Panel>
          )}
          {section === "notifications" && (
            <Panel>
              <SaveForm
                onPendingChange={setPending}
                key={formKey}
                onDirty={setDirty}
                notify={notify}
                onSave={save([
                  ["inbox_default", "string"],
                  ["show_announcement_alerts", "boolean"],
                  ["show_deadline_alerts", "boolean"],
                ])}
              >
                <h3>Choose what appears in your inbox</h3>
                <p className="fresh-body-copy">
                  Hidden categories are retained and return if you enable them
                  again. Account and access messages remain visible. These
                  controls do not enable email or browser push notifications.
                </p>
                <Field title="Default inbox view">
                  <Select
                    label="Default inbox view"
                    name="inbox_default"
                    value={prefs.inbox_default}
                    options={[
                      ["unread", "Unread messages"],
                      ["all", "All messages"],
                    ]}
                  />
                </Field>
                <Toggle
                  name="show_announcement_alerts"
                  title="Announcement alerts"
                  detail="Class and institution updates."
                  checked={prefs.show_announcement_alerts}
                />
                <Toggle
                  name="show_deadline_alerts"
                  title="Deadline alerts"
                  detail="Official deadlines and review updates."
                  checked={prefs.show_deadline_alerts}
                />
              </SaveForm>
            </Panel>
          )}
          {section === "appearance" && (
            <>
              <Panel>
                <h3>Display mode</h3>
                <p className="fresh-body-copy">
                  Saved on this device, including the sign-in screen.
                </p>
                <div
                  className="ab-display-modes"
                  role="group"
                  aria-label="Display mode"
                >
                  {[
                    ["light", "Light", "Soft neutral surfaces"],
                    ["dark", "Dark", "Layered dark surfaces"],
                    ["system", "System", "Follow your device"],
                  ].map(([key, label, detail]) => (
                    <button
                      type="button"
                      aria-pressed={w.theme === key}
                      className={w.theme === key ? "is-active" : ""}
                      key={key}
                      onClick={() => w.setTheme(key)}
                    >
                      <span
                        className={`ab-mode-preview mode-${key}`}
                        aria-hidden="true"
                      >
                        <i />
                        <span>
                          <b />
                          <b />
                          <b />
                        </span>
                      </span>
                      <span>
                        <b>{label}</b>
                        <small>{detail}</small>
                      </span>
                      <span className="ab-choice-check">
                        {w.theme === key && <Check size={13} />}
                      </span>
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel>
                <SaveForm
                  onPendingChange={setPending}
                  key={formKey}
                  onDirty={setDirty}
                  notify={notify}
                  onSave={save([
                    ["reading_size", "string"],
                    ["motion", "string"],
                  ])}
                >
                  <h3>Read comfortably</h3>
                  <Field title="Study text size">
                    <Select
                      label="Study text size"
                      name="reading_size"
                      value={prefs.reading_size}
                      options={[
                        ["standard", "Standard · 16px"],
                        ["large", "Large · 18px"],
                        ["extra_large", "Extra large · 20px"],
                      ]}
                    />
                  </Field>
                  <Field title="Interface motion">
                    <Select
                      label="Interface motion"
                      name="motion"
                      value={prefs.motion}
                      options={[
                        ["system", "Follow device preference"],
                        ["reduced", "Reduce motion"],
                      ]}
                    />
                  </Field>
                  <p
                    className="ab-reading-preview"
                    style={{
                      fontSize:
                        prefs.reading_size === "extra_large"
                          ? 20
                          : prefs.reading_size === "large"
                            ? 18
                            : 16,
                    }}
                  >
                    A clear syllabus. A focused study session. Room to
                    understand the subject.
                  </p>
                </SaveForm>
              </Panel>
              <Panel>
                <div className="ab-setting-toggle">
                  <span>
                    <b>Desktop navigation</b>
                    <small>
                      Choose an icon rail or the expanded sidebar. Saved on this
                      device.
                    </small>
                  </span>
                  <b>{w.sidebarCollapsed ? "Compact" : "Expanded"}</b>
                </div>
                <button
                  type="button"
                  className="fresh-action fresh-action-outline"
                  onClick={() => w.setSidebarCollapsed(!w.sidebarCollapsed)}
                >
                  {w.sidebarCollapsed
                    ? "Expand navigation"
                    : "Use compact navigation"}
                </button>
              </Panel>
            </>
          )}
          {section === "academic" && (
            <>
              <Panel>
                <h3>Your current study context</h3>
                <div className="ab-detail-rows">
                  <div>
                    <span>Institution</span>
                    <b>
                      {w.context?.college?.name ||
                        selection.college_name ||
                        "Not selected"}
                    </b>
                  </div>
                  <div>
                    <span>Course / branch</span>
                    <b>
                      {selection.branch ||
                        w.context?.classes?.[0]?.branch ||
                        "Not selected"}
                    </b>
                  </div>
                  <div>
                    <span>Semester</span>
                    <b>{selection.semester || "Not selected"}</b>
                  </div>
                  <div>
                    <span>Class access</span>
                    <b>
                      {w.context?.classes?.length
                        ? "Approved membership"
                        : selection.access_request_status || "Public catalogue"}
                    </b>
                  </div>
                </div>
                {!staff && (
                  <button
                    type="button"
                    className="fresh-action fresh-action-solid"
                    onClick={() => w.setOnboardingOpen(true)}
                  >
                    Edit college and cohort <ArrowRight size={14} />
                  </button>
                )}
              </Panel>
              <Panel>
                <h3>Membership & assignments</h3>
                <p className="fresh-body-copy">
                  Selecting a course does not grant private class access.
                  Membership and teaching assignments are controlled by
                  authorised administrators.
                </p>
                {(w.context?.faculty_assignments || []).map((item) => (
                  <div
                    className="ab-settings-assignment"
                    key={
                      item.assignment_id ||
                      `${item.cohort_id}:${item.subject_id}`
                    }
                  >
                    <b>{item.subject_name}</b>
                    <span>
                      {item.college_name} · {item.branch}
                    </span>
                  </div>
                ))}
              </Panel>
            </>
          )}
          {section === "teaching" && (
            <Panel>
              <SaveForm
                onPendingChange={setPending}
                key={formKey}
                onDirty={setDirty}
                notify={notify}
                onSave={save([
                  ["assessment_duration_minutes", "number"],
                  ["assessment_attempt_limit", "number"],
                  ["assessment_publish_immediately", "boolean"],
                ])}
              >
                <h3>New assessment defaults</h3>
                <p className="fresh-body-copy">
                  Applies when you create an assessment. You can change each
                  value before saving or publishing.
                </p>
                <div className="fresh-form-grid">
                  <Field
                    title="Default time limit"
                    hint="Minutes; 0 means untimed."
                  >
                    <input
                      type="number"
                      name="assessment_duration_minutes"
                      min={0}
                      max={180}
                      required
                      defaultValue={prefs.assessment_duration_minutes}
                    />
                  </Field>
                  <Field title="Attempts allowed">
                    <Select
                      label="Attempts allowed"
                      name="assessment_attempt_limit"
                      value={prefs.assessment_attempt_limit}
                      options={[1, 2, 3, 4, 5].map((value) => [
                        value,
                        `${value} ${value === 1 ? "attempt" : "attempts"}`,
                      ])}
                    />
                  </Field>
                </div>
                <Toggle
                  name="assessment_publish_immediately"
                  title="Preselect publish immediately"
                  detail="Leave off to start with a draft. Publishing still requires your explicit form submission and teaching permissions."
                  checked={prefs.assessment_publish_immediately}
                />
              </SaveForm>
            </Panel>
          )}
          {section === "institution" && (
            <InstitutionSettings
              w={w}
              onDirty={setDirty}
              notify={notify}
              dirty={dirty}
              setPending={setPending}
              pending={pending}
            />
          )}
          {section === "privacy" && (
            <>
              <Panel>
                <h3>Download a study backup</h3>
                <p className="fresh-body-copy">
                  Includes your account name/email, preferences, topic progress,
                  saved-question references and study-plan entries, including
                  personal plan notes. Keep the downloaded file private.
                </p>
                <p className="fresh-muted-note">
                  This is a JSON study backup, not a complete account export. It
                  excludes quiz responses, flashcards, uploaded files and class
                  content. Each collection is limited to 10,000 records; any
                  truncation is identified in the file.
                </p>
                <button
                  type="button"
                  className="fresh-action fresh-action-outline"
                  disabled={exporting}
                  onClick={downloadBackup}
                >
                  <Download size={14} />
                  {exporting ? "Preparing backup…" : "Download study backup"}
                </button>
              </Panel>
              <Panel>
                <h3>Your access stays scoped</h3>
                <LegalLinks />
                <p className="fresh-body-copy">
                  Personal study data is accessed through your signed-in
                  account. Institution settings are available only within your
                  explicit administrator grants. Passwords and session
                  credentials are excluded from the backup.
                </p>
              </Panel>
            </>
          )}
          {section === "security" && <AccountSecurityPanel w={w} />}
          {section === "service" && <ConnectionPanel />}
        </div>
      </div>
    </div>
  );
}
