import Select from "@/components/ui/Select.jsx";
import { useState, useEffect, useCallback } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { formatDateTime } from "@/lib/format.js";
import { QuestionContributorManager } from "@/features/admin/components/QuestionContributorManager.jsx";
import { UserAccessManager } from "@/features/admin/components/UserAccessManager.jsx";
import { SyllabusAdminPanel } from "@/features/admin/components/SyllabusAdminPanel.jsx";
import { CurriculumCatalogueManager } from "@/features/admin/components/CurriculumCatalogueManager.jsx";

export function SettingsPage({
  mode = "settings",
  user,
  context,
  apiBase,
  adminApi,
  theme,
  onTheme,
  onLogout,
  onEditStudyProfile,
}) {
  const isAdminMode = mode === "admin";
  const [health, setHealth] = useState("Checking…");
  const [colleges, setColleges] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [universities, setUniversities] = useState([]);
  const [accessRequests, setAccessRequests] = useState([]);
  const [accessRequestStatus, setAccessRequestStatus] = useState("pending");
  const [betaRequests, setBetaRequests] = useState([]);
  const [betaRequestStatus, setBetaRequestStatus] = useState("pending");
  const [accessPolicy, setAccessPolicy] = useState({ registration_mode: "invite_only" });
  const [policyBusy, setPolicyBusy] = useState(false);
  const [betaDecisionToken, setBetaDecisionToken] = useState(null);
  const [adminSection, setAdminSection] = useState("requests");
  const [inviteToken, setInviteToken] = useState("");
  const [adminError, setAdminError] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteRole, setInviteRole] = useState("student");
  useEffect(() => {
    if (isAdminMode) return undefined;
    fetch(`${apiBase}/health`)
      .then((r) => {
        if (!r.ok) throw new Error("Health check failed");
        return r.json();
      })
      .then((d) =>
        setHealth(
          d.status === "ok" && d.database === "connected"
            ? "Connected"
            : "Unknown status",
        ),
      )
      .catch(() => setHealth("Unavailable"));
  }, [apiBase, isAdminMode]);
  const reloadAdmin = useCallback(async () => {
    const [c, h, s, i, u, a, br, policy] = await Promise.all([
      adminApi.listColleges(),
      adminApi.listCohorts(),
      adminApi.listSubjects(),
      adminApi.listInvitations(),
      adminApi.listUniversities(),
      adminApi.listAccessRequests(accessRequestStatus),
      adminApi.listBetaAccessRequests(betaRequestStatus),
      adminApi.getAccessPolicy(),
    ]);
    setColleges(c);
    setCohorts(h);
    setSubjects(s);
    setInvitations(i);
    setUniversities(u);
    setAccessRequests(a);
    setBetaRequests(br);
    setAccessPolicy(policy);
  }, [accessRequestStatus, betaRequestStatus, adminApi]);
  useEffect(() => {
    if (!isAdminMode || !context?.is_platform_admin) return undefined;
    let active = true;
    Promise.all([
      adminApi.listColleges(),
      adminApi.listCohorts(),
      adminApi.listSubjects(),
      adminApi.listInvitations(),
      adminApi.listUniversities(),
      adminApi.listAccessRequests(accessRequestStatus),
      adminApi.listBetaAccessRequests(betaRequestStatus),
      adminApi.getAccessPolicy(),
    ])
      .then(
        ([
          nextColleges,
          nextCohorts,
          nextSubjects,
          nextInvitations,
          nextUniversities,
          nextAccessRequests,
          nextBetaRequests,
          nextAccessPolicy,
        ]) => {
          if (!active) return;
          setColleges(nextColleges);
          setCohorts(nextCohorts);
          setSubjects(nextSubjects);
          setInvitations(nextInvitations);
          setUniversities(nextUniversities);
          setAccessRequests(nextAccessRequests);
          setBetaRequests(nextBetaRequests);
          setAccessPolicy(nextAccessPolicy);
        },
      )
      .catch((e) => {
        if (active) setAdminError(e.message);
      });
    return () => {
      active = false;
    };
  }, [accessRequestStatus, betaRequestStatus, context?.is_platform_admin, isAdminMode, adminApi]);
  async function decideAccessRequest(item, decision) {
    setAdminError("");
    try {
      await adminApi.decideAccessRequest(item.id, decision);
      await reloadAdmin();
    } catch (e) {
      setAdminError(e.message);
    }
  }
  async function saveAccessPolicy(event) {
    event.preventDefault();
    setPolicyBusy(true);
    setAdminError("");
    try {
      const form = new FormData(event.currentTarget);
      const updated = await adminApi.updateAccessPolicy({ registration_mode: form.get("registration_mode") });
      setAccessPolicy(updated);
    } catch (error) {
      setAdminError(error.message);
    } finally {
      setPolicyBusy(false);
    }
  }
  async function decideBetaRequest(item, decision) {
    setAdminError("");
    setBetaDecisionToken(null);
    try {
      const result = await adminApi.decideBetaAccessRequest(item.id, { decision });
      if (result.invitation_token) {
        setBetaDecisionToken({ token: result.invitation_token, email: result.email, expiresAt: result.expires_at });
        setInviteToken(result.invitation_token);
      }
      await reloadAdmin();
    } catch (error) {
      setAdminError(error.message);
    }
  }
  async function createUniversity(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setAdminError("");
    try {
      await adminApi.createUniversity({
        name: form.get("name"),
        slug: form.get("slug"),
        country: form.get("country") || null,
      });
      formEl.reset();
      await reloadAdmin();
    } catch (err) {
      setAdminError(err.message);
    }
  }
  async function createInvite(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setInviteBusy(true);
    setAdminError("");
    setInviteToken("");
    const form = new FormData(e.currentTarget);
    try {
      const created = await adminApi.createInvitation({
        email: form.get("email"),
        role: inviteRole,
        cohort_id: Number(form.get("cohort_id")),
        subject_id:
          inviteRole === "faculty" ? Number(form.get("subject_id")) : null,
        expires_in_days: Number(form.get("expires_in_days")),
      });
      setInviteToken(created.invitation_token);
      await reloadAdmin();
      formEl.reset();
      setInviteRole("student");
    } catch (e2) {
      setAdminError(e2.message);
    } finally {
      setInviteBusy(false);
    }
  }
  async function revokeInvite(invitation) {
    try {
      await adminApi.revokeInvitation(invitation.id);
      await reloadAdmin();
    } catch (e) {
      setAdminError(e.message);
    }
  }
  async function createCollege(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setAdminError("");
    try {
      await adminApi.createCollege({
        name: form.get("name"),
        slug: form.get("slug"),
        university_id: form.get("university_id")
          ? Number(form.get("university_id"))
          : null,
      });
      formEl.reset();
      await reloadAdmin();
    } catch (err) {
      setAdminError(err.message);
    }
  }
  async function createCohort(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setAdminError("");
    try {
      await adminApi.createCohort({
        college_id: Number(form.get("college_id")),
        branch: form.get("branch"),
        admission_year: Number(form.get("admission_year")),
        graduation_year: form.get("graduation_year")
          ? Number(form.get("graduation_year"))
          : null,
      });
      formEl.reset();
      await reloadAdmin();
    } catch (err) {
      setAdminError(err.message);
    }
  }
  async function createOffering(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setAdminError("");
    try {
      await adminApi.createSemesterOffering({
        cohort_id: Number(form.get("cohort_id")),
        semester: Number(form.get("semester")),
        academic_year: form.get("academic_year"),
        is_active: true,
      });
      formEl.reset();
    } catch (err) {
      setAdminError(err.message);
    }
  }
  return (
    <div className={`page-stack nook-page-rebuild${isAdminMode ? " platform-admin-page" : " settings-page"}`} data-workspace={isAdminMode ? "administration" : "account-settings"}>
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">{isAdminMode ? "WORKSPACE ADMINISTRATION" : "PREFERENCES"}</span>
          <h2>{isAdminMode ? "Admin workspace" : "Make AcadBud yours."}</h2>
          <p>{isAdminMode ? "Manage institutions, syllabus publishing, access and invitations." : "Your account, study context and app preferences."}</p>
        </div>
      </div>
      {!isAdminMode && <>
      <section className="panel settings-card">
        <h2>Account</h2>
        <div className="settings-row">
          <span>Email</span>
          <b>{user.email}</b>
        </div>
        <div className="settings-row">
          <span>College</span>
          <b>
            {context?.college?.name ||
              context?.student_selection?.college_name ||
              "Not selected yet"}
          </b>
        </div>
        <div className="settings-row">
          <span>Class membership</span>
          <b>
            {context?.classes?.length
              ? context.classes
                  .map((c) => `${c.branch} · ${c.admission_year}`)
                  .join(", ")
              : "Not assigned yet"}
          </b>
        </div>
        <div className="settings-row">
          <span>Faculty assignments</span>
          <b>{context?.faculty_assignments?.length || 0}</b>
        </div>
      </section>
      {!context?.is_platform_admin && (
        <section className="panel settings-card">
          <h2>Study context</h2>
          <p className="muted">
            Choose which published college syllabus to explore. This selection
            does not grant class-only access.
          </p>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={onEditStudyProfile}
          >
            Choose college and cohort
          </button>
          {context?.student_selection?.access_request_status === "pending" && (
            <p className="form-hint">
              Your request for class access is pending review.
            </p>
          )}
          {context?.student_selection?.access_request_status === "rejected" && (
            <p className="form-hint">
              Your last class access request was declined. You can still use the
              public catalogue.
            </p>
          )}
        </section>
      )}
      </>}
      {isAdminMode && context?.is_platform_admin && (
        <>
        <div className="admin-overview-grid">
          <article><span>Universities</span><b>{universities.length}</b></article>
          <article><span>Colleges</span><b>{colleges.length}</b></article>
          <article><span>Cohorts</span><b>{cohorts.length}</b></article>
          <article><span>Requests in view</span><b>{accessRequests.length + betaRequests.length}</b></article>
        </div>
        <nav className="admin-section-nav" role="group" aria-label="Admin sections">
          {[
            ["beta-requests", "Beta requests"],
            ["access-policy", "Registration policy"],
            ["requests", "Class access"],
            ["institutions", "Institutions"],
            ["syllabus", "Curriculum Manager"],
            ["users", "Users & access"],
            ["contributors", "Contributors"],
            ["invitations", "Invitations"],
          ].map(([id, label]) => (
            <button
              type="button"
              aria-pressed={adminSection === id}
              className={adminSection === id ? "active" : ""}
              key={id}
              onClick={() => setAdminSection(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        {adminError && <div className="alert alert-error" role="alert">{adminError}</div>}
        {adminSection === "access-policy" && <section className="panel settings-card admin-section-panel">
          <h2>Registration policy</h2>
          <p className="muted">This setting changes how new accounts may be created. It does not change existing accounts, memberships or academic records. The backend enforces this policy even when a request bypasses the frontend.</p>
          <form className="admin-invite-form" onSubmit={saveAccessPolicy}>
            <label className="field-label">Registration mode
              <Select name="registration_mode" value={accessPolicy.registration_mode} onChange={(event) => setAccessPolicy((current) => ({ ...current, registration_mode: event.target.value }))}>
                <option value="invite_only">Invite-only beta</option>
                <option value="approval_required">Approval-required beta</option>
                <option value="open">Open registration</option>
              </Select>
            </label>
            <p className="form-hint">Invite-only: admins may issue invitations directly and review requests. Approval-required: invitations can only be issued by approving a beta request. Open: students can create accounts directly. Privileged roles always require explicit authorization.</p>
            <button className="btn btn-primary" disabled={policyBusy}>{policyBusy ? "Saving…" : "Save registration policy"}</button>
          </form>
        </section>}
        {adminSection === "beta-requests" && <section className="panel settings-card admin-section-panel">
          <h2>Beta access requests</h2>
          <p className="muted">Review students who requested access before creating an account. Approving a request creates a single-use, seven-day student invitation. The token is shown once; send it only to the exact email address on the request, not an alternate address.</p>
          <label className="field-label">Request status
            <Select value={betaRequestStatus} onChange={(event) => setBetaRequestStatus(event.target.value)}>
              <option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Declined</option><option value="all">All requests</option>
            </Select>
          </label>
          {betaDecisionToken && <div className="invite-token">
            <b>Invitation created for {betaDecisionToken.email}</b>
            <code>{betaDecisionToken.token}</code>
            <button className="btn btn-quiet" type="button" onClick={() => navigator.clipboard?.writeText(betaDecisionToken.token)}>Copy invitation token</button>
            <p className="form-hint">Expires {formatDateTime(betaDecisionToken.expiresAt)}. The raw token is not stored and cannot be displayed again.</p>
          </div>}
          {betaRequests.length ? <div className="invite-list">{betaRequests.map((item) => {
            const cohort = cohorts.find((row) => row.id === item.cohort_id);
            const collegeName = colleges.find((row) => row.id === cohort?.college_id)?.name;
            return <div className="settings-row" key={item.id}>
              <span><b>{item.full_name} · {item.email}</b><small>{collegeName || "College"} · {cohort ? `${cohort.branch} · intake ${cohort.admission_year}` : `Cohort ${item.cohort_id}`} · {item.status}{item.note ? ` · ${item.note}` : ""}</small></span>
              {item.status === "pending" && <span className="settings-actions"><button className="btn btn-quiet" type="button" onClick={() => decideBetaRequest(item, "approved")}>Approve & invite</button><button className="btn btn-quiet" type="button" onClick={() => decideBetaRequest(item, "rejected")}>Decline</button></span>}
            </div>;
          })}</div> : <p className="form-hint">No beta requests with this status.</p>}
        </section>}
        {adminSection === "requests" && <section className="panel settings-card admin-section-panel">
          <h2 id="admin-requests">Student class access requests</h2>
          <p className="muted">
            Students can explore published learning resources while requests are
            reviewed. Approval adds a real cohort membership and unlocks
            class-only features.
          </p>
          <label className="field-label">
            Request status
            <Select
              value={accessRequestStatus}
              onChange={(event) => setAccessRequestStatus(event.target.value)}
            >
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Declined</option>
              <option value="withdrawn">Withdrawn</option>
              <option value="all">All requests</option>
            </Select>
          </label>
          {accessRequests.length ? (
            <div className="invite-list">
              {accessRequests.map((item) => (
                <div className="settings-row" key={item.id}>
                  <span>
                    <b>{item.email}</b>
                    <small>
                      {item.college_name} · {item.branch} · intake{" "}
                      {item.admission_year} · {item.status}
                    </small>
                  </span>
                  {item.status === "pending" && (
                    <span className="settings-actions">
                      <button
                        className="btn btn-quiet"
                        onClick={() => decideAccessRequest(item, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        className="btn btn-quiet"
                        onClick={() => decideAccessRequest(item, "rejected")}
                      >
                        Decline
                      </button>
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="form-hint">No requests with this status.</p>
          )}
        </section>}
        {adminSection === "institutions" && <section className="panel settings-card admin-section-panel">
          <h2 id="admin-institutions">Institution setup</h2>
          <p className="muted">
            Create a single-use invitation for a specific cohort. Tokens are
            stored hashed and shown once here; deliver the token securely to the
            invited person.
          </p>
          <div className="admin-setup-grid">
            <form className="admin-invite-form" onSubmit={createUniversity}>
              <h3>Add a university</h3>
              <label className="field-label">
                University name
                <input
                  name="name"
                  minLength="2"
                  maxLength="180"
                  required
                  placeholder="University name"
                />
              </label>
              <label className="field-label">
                URL slug
                <input
                  name="slug"
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  minLength="2"
                  maxLength="100"
                  required
                  placeholder="university-name"
                />
              </label>
              <label className="field-label">
                Country <span className="optional-label">Optional</span>
                <input name="country" maxLength="80" placeholder="Country" />
              </label>
              <button className="btn btn-quiet">Create university</button>
            </form>
            <form className="admin-invite-form" onSubmit={createCollege}>
              <h3>Create a college</h3>
              <label className="field-label">
                College name
                <input
                  name="name"
                  minLength="2"
                  maxLength="160"
                  required
                  placeholder="Example Institute of Technology"
                />
              </label>
              <label className="field-label">
                URL slug
                <input
                  name="slug"
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  minLength="2"
                  maxLength="80"
                  required
                  placeholder="example-institute"
                />
              </label>
              <label className="field-label">
                University <span className="optional-label">Optional</span>
                <Select name="university_id" defaultValue="">
                  <option value="">Not linked</option>
                  {universities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              </label>
              <button className="btn btn-quiet">Create college</button>
            </form>
            <form className="admin-invite-form" onSubmit={createCohort}>
              <h3>Create a cohort</h3>
              <label className="field-label">
                College
                <Select name="college_id" required defaultValue="">
                  <option value="" disabled>
                    Select college
                  </option>
                  {colleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field-label">
                Branch
                <input
                  name="branch"
                  minLength="2"
                  maxLength="50"
                  required
                  placeholder="CSE"
                />
              </label>
              <div className="form-grid">
                <label className="field-label">
                  Admission year
                  <input
                    type="number"
                    name="admission_year"
                    min="2000"
                    max="2100"
                    defaultValue={new Date().getFullYear()}
                    required
                  />
                </label>
                <label className="field-label">
                  Graduation year
                  <input
                    type="number"
                    name="graduation_year"
                    min="2000"
                    max="2110"
                  />
                </label>
              </div>
              <button className="btn btn-quiet" disabled={!colleges.length}>
                Create cohort
              </button>
            </form>
            <form className="admin-invite-form" onSubmit={createOffering}>
              <h3>Activate a semester</h3>
              <label className="field-label">
                Cohort
                <Select name="cohort_id" required defaultValue="">
                  <option value="" disabled>
                    Select cohort
                  </option>
                  {cohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {colleges.find((x) => x.id === c.college_id)?.name ||
                        `College ${c.college_id}`}{" "}
                      · {c.branch} · {c.admission_year}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="form-grid">
                <label className="field-label">
                  Semester
                  <input
                    type="number"
                    name="semester"
                    min="1"
                    max="12"
                    defaultValue="1"
                    required
                  />
                </label>
                <label className="field-label">
                  Academic year
                  <input
                    name="academic_year"
                    pattern="[0-9]{4}-[0-9]{4}"
                    placeholder="2026-2027"
                    required
                  />
                </label>
              </div>
              <button className="btn btn-quiet" disabled={!cohorts.length}>
                Activate semester
              </button>
            </form>
          </div>
        </section>}
        {adminSection === "syllabus" && <section className="panel settings-card admin-section-panel" id="admin-syllabus">
          <CurriculumCatalogueManager adminApi={adminApi} initialSubjects={subjects} onCatalogueChanged={setSubjects} />
          <div className="curriculum-version-divider"><span /> <b>Publishing & cohort assignment</b> <span /></div>
          <SyllabusAdminPanel
          adminApi={adminApi}
          subjects={subjects}
          cohorts={cohorts}
          colleges={colleges}
          />
        </section>}
        {adminSection === "users" && <UserAccessManager
            adminApi={adminApi}
            colleges={colleges}
            cohorts={cohorts}
            subjects={subjects}
            currentUserId={user.id}
          />
        }
        {adminSection === "contributors" && <QuestionContributorManager adminApi={adminApi} />}
        {adminSection === "invitations" && <section className="panel settings-card admin-section-panel">
          <form id="admin-invitations" className="admin-invite-form admin-invitations-form" onSubmit={createInvite}>
            <label className="field-label">
              Invitee email
              <input
                type="email"
                name="email"
                placeholder="person@college.edu"
                required
              />
            </label>
            <div className="form-grid">
              <label className="field-label">
                Role
                <Select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                >
                  <option value="student">Student</option>
                  <option value="cr">Class representative</option>
                  <option value="faculty">Faculty</option>
                </Select>
              </label>
              <label className="field-label">
                Cohort
                <Select name="cohort_id" required defaultValue="">
                  <option value="" disabled>
                    Select cohort
                  </option>
                  {cohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {colleges.find((x) => x.id === c.college_id)?.name ||
                        `College ${c.college_id}`}{" "}
                      · {c.branch} · intake {c.admission_year}
                    </option>
                  ))}
                </Select>
              </label>
              {inviteRole === "faculty" && (
                <label className="field-label">
                  Subject
                  <Select name="subject_id" required defaultValue="">
                    <option value="" disabled>
                      Select subject
                    </option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              <label className="field-label">
                Expires in days
                <Select name="expires_in_days" defaultValue="7">
                  <option value="1">1 day</option>
                  <option value="3">3 days</option>
                  <option value="7">7 days</option>
                  <option value="14">14 days</option>
                  <option value="30">30 days</option>
                </Select>
              </label>
            </div>
            <button
              className="btn btn-primary"
              disabled={inviteBusy || !cohorts.length}
            >
              {inviteBusy ? "Creating…" : "Create invitation"}
            </button>
          </form>
          {inviteToken && (
            <div className="invite-token">
              <b>Copy this invitation token now</b>
              <code>{inviteToken}</code>
              <button
                className="btn btn-quiet"
                onClick={() => navigator.clipboard?.writeText(inviteToken)}
              >
                Copy token
              </button>
              <p className="form-hint">
                It will not be shown again after leaving this screen. The
                recipient must register with the invited email address.
              </p>
            </div>
          )}
          <div className="invite-list">
            <h3>Recent invitations</h3>
            {invitations.length ? (
              invitations.map((i) => (
                <div className="settings-row" key={i.id}>
                  <span>
                    <b>{i.email}</b>
                    <small>
                      {i.role} · cohort {i.cohort_id} · expires{" "}
                      {formatDateTime(i.expires_at)}
                    </small>
                  </span>
                  <span>
                    {i.used_at ? (
                      "Redeemed"
                    ) : i.revoked_at ? (
                      "Revoked"
                    ) : (
                      <button
                        className="text-button"
                        onClick={() => revokeInvite(i)}
                      >
                        Revoke
                      </button>
                    )}
                  </span>
                </div>
              ))
            ) : (
              <p className="muted">No invitations created yet.</p>
            )}
          </div>
        </section>}
      </>
      )}
      {!isAdminMode && <>
      <section className="panel settings-card">
        <h2>Appearance</h2>
        <p className="muted">The theme is saved in this browser.</p>
        <div className="theme-choice" role="group" aria-label="Color theme">
          <button
            type="button"
            aria-pressed={theme === "system"}
            className={theme === "system" ? "theme-option active" : "theme-option"}
            onClick={() => onTheme("system")}
          >
            <Monitor size={15} aria-hidden="true" /> System
          </button>
          <button
            type="button"
            aria-pressed={theme === "light"}
            className={theme === "light" ? "theme-option active" : "theme-option"}
            onClick={() => onTheme("light")}
          >
            <Sun size={15} aria-hidden="true" /> Light
          </button>
          <button
            type="button"
            aria-pressed={theme === "dark"}
            className={theme === "dark" ? "theme-option active" : "theme-option"}
            onClick={() => onTheme("dark")}
          >
            <Moon size={15} aria-hidden="true" /> Dark
          </button>
        </div>
      </section>
      
      <section className="panel settings-card">
        <h2>Connection</h2>
        <div className="settings-row">
          <span>API health</span>
          <b>
            <span
              className={`health-dot ${health === "Connected" ? "online" : ""}`}
            />
            {health}
          </b>
        </div>
        <div className="settings-row">
          <span>API base URL</span>
          <code>{apiBase}</code>
        </div>
        <p className="form-hint">
          The frontend uses <code>VITE_API_URL</code>. Never put the Gemini or
          Supabase service-role key in a VITE_ variable.
        </p>
        <button className="btn btn-quiet" onClick={onLogout}>
          Sign out
        </button>
      </section>
      </>}
    </div>
  );
}
