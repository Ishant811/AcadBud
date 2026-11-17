import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { confirmAction } from "@/lib/confirmAction.js";
import { WorkspaceSelect, WorkspaceDateField } from "@/components/ui/WorkspaceControls.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowUpRight, Building2, CheckCircle2, ChevronRight, GraduationCap, RefreshCw, ShieldCheck, Users } from "lucide-react";
import AuditLogPage from "@/features/admin/AuditLogPage.jsx";
import { formatDate, localDateKey } from "@/lib/format.js";

const EMPTY_GRANTS = [];

function FieldTag({ children, tone = "neutral" }) { return <span className={`fresh-tag tag-${tone}`}>{children}</span>; }
function ScopedButton({ children, onClick, disabled = false }) { return <button className="fresh-action fresh-action-outline" type="button" onClick={onClick} disabled={disabled}>{children}</button>; }

function CollegeSyllabusAssignmentPanel({ cohort, adminApi, onClose }) {
  const [versions, setVersions] = useState([]);
  const [selection, setSelection] = useState(null);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(() => localDateKey());
  const [loading, setLoading] = useState(true);
  const [versionsError, setVersionsError] = useState("");
  const [selectionError, setSelectionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requestVersion = useRef(0);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const version = ++requestVersion.current;
    if (!quiet) setLoading(true);
    setVersionsError("");
    setSelectionError("");
    setError("");
    const results = await Promise.allSettled([
      adminApi.listCollegePublishedSyllabusVersions(cohort.college_id),
      adminApi.getCollegeCohortSyllabusSelection(cohort.id),
    ]);
    if (requestVersion.current !== version) return;
    if (results[0].status === "fulfilled") {
      const available = results[0].value || [];
      setVersions(available);
      if (!available.length) setSelectedVersionId("");
    } else {
      setVersionsError(results[0].reason?.message || "Published syllabus versions could not be loaded.");
      setVersions([]);
      setSelectedVersionId("");
    }
    if (results[1].status === "fulfilled") {
      const current = results[1].value || { selection: null, version: null };
      setSelection(current.selection ? { ...current.selection, version: current.version } : null);
      setSelectedVersionId((previous) => previous || String(current.version?.id || ""));
    } else {
      setSelectionError(results[1].reason?.message || "The current syllabus assignment could not be loaded.");
      setSelection(null);
    }
    setLoading(false);
  }, [adminApi, cohort.college_id, cohort.id]);

  useEffect(() => {
    void load();
    return () => { requestVersion.current += 1; };
  }, [load]);

  async function assignVersion(event) {
    event.preventDefault();
    const target = versions.find((version) => String(version.id) === String(selectedVersionId));
    if (!target || busy || versionsError || selectionError) return;
    if (String(selection?.version?.id || "") === String(target.id)) {
      setNotice("This syllabus version is already assigned to the cohort.");
      return;
    }
    const currentLabel = selection?.version?.title || "no active syllabus";
    const message = `Assign “${target.title}” (${target.academic_year}) to ${cohort.branch}, admission ${cohort.admission_year}?\n\nCurrent assignment: ${currentLabel}. This changes the syllabus version available to students in this cohort and is recorded in the audit log.`;
    if (!await confirmAction(message)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await adminApi.assignSyllabusVersion(cohort.id, {
        syllabus_version_id: Number(target.id),
        effective_from: effectiveFrom || null,
      });
      await load({ quiet: true });
      setNotice(`Assigned “${target.title}” to this cohort.`);
    } catch (cause) {
      setError(cause?.message || "The syllabus assignment could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  const alreadySelected = String(selection?.version?.id || "") === String(selectedVersionId || "");
  return <section className="fresh-surface fresh-syllabus-assignment-panel" aria-labelledby="fresh-syllabus-assignment-heading">
    <div className="fresh-section-title">
      <div><span className="fresh-overline">COHORT CONFIGURATION / #{cohort.id}</span><h2 id="fresh-syllabus-assignment-heading">Syllabus assignment</h2><p>{cohort.branch} · admission {cohort.admission_year} · {cohort.graduation_year || "graduation year not set"}</p></div>
      <ScopedButton onClick={onClose}>Close</ScopedButton>
    </div>
    <div className="fresh-syllabus-assignment-current">
      <div><span>Current assignment</span><b>{selection?.version?.title || (loading ? "Checking assignment…" : selectionError ? "Assignment unavailable" : "No syllabus assigned")}</b><small>{selection?.version ? `${selection.version.code} · ${selection.version.academic_year}${selection.effective_from ? ` · effective ${formatDate(selection.effective_from)}` : ""}` : selectionError ? "The assignment could not be verified. Retry before making changes." : loading ? "Checking the current cohort assignment." : "No active published syllabus version is assigned to this cohort."}</small></div>
      <FieldTag tone={selection?.version ? "sage" : selectionError ? "clay" : "neutral"}>{selection?.version ? "Assigned" : selectionError ? "Unverified" : loading ? "Checking" : "Not assigned"}</FieldTag>
    </div>
    {loading && <WorkspaceLoading variant="list" label="Loading published versions and current assignment" />}
    {!loading && versionsError && <div className="fresh-message is-error" role="alert">Published versions unavailable: {versionsError} <ScopedButton onClick={() => load()} disabled={busy}>Retry</ScopedButton></div>}
    {!loading && selectionError && <div className="fresh-message is-error" role="alert">Current assignment unavailable: {selectionError} <ScopedButton onClick={() => load()} disabled={busy}>Retry</ScopedButton></div>}
    {error && <div className="fresh-message is-error" role="alert">{error}</div>}
    {notice && <div className="fresh-message is-success" role="status">{notice}</div>}
    {!loading && !versionsError && !selectionError && <form className="fresh-syllabus-assignment-form" onSubmit={assignVersion}>
      <label className="fresh-field"><span>Published syllabus version</span><WorkspaceSelect aria-label="Published syllabus version" value={selectedVersionId} onChange={(event) => { setSelectedVersionId(event.target.value); setNotice(""); }} required><option value="" disabled>Select a published version</option>{versions.map((version) => <option value={version.id} key={version.id}>{version.title} · {version.academic_year} ({version.code})</option>)}</WorkspaceSelect><small>Draft versions are not listed. Creating or publishing a version remains a platform-admin responsibility.</small></label>
      <label className="fresh-field"><span>Effective from <small>Optional</small></span><WorkspaceDateField aria-label="Effective from" type="date" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label>
      {!versions.length && <p className="fresh-data-note">No published syllabus versions are available for assignment. Ask a platform admin to publish a version first.</p>}
      {alreadySelected && selection?.version && <p className="fresh-data-note">This version is already active. Choose a different published version to change the cohort assignment.</p>}
      <div className="fresh-form-actions"><button className="fresh-action fresh-action-primary" type="submit" disabled={busy || !versions.length || !selectedVersionId || alreadySelected}><ShieldCheck size={14} /> {busy ? "Saving assignment…" : "Assign syllabus version"}</button><button className="fresh-action fresh-action-quiet" type="button" onClick={onClose} disabled={busy}>Cancel</button></div>
    </form>}
  </section>;
}

export default function CollegeAdminPage({ workspace }) {
  const { context, adminApi, setPage, setSelectedCohortId } = workspace;
  const grants = context?.college_admin_grants ?? EMPTY_GRANTS;
  const grantKey = grants.map((grant) => String(grant.college_id)).join(",");
  const requestVersion = useRef(0);
  const [cohortsByCollege, setCohortsByCollege] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [grantErrors, setGrantErrors] = useState({});
  const [selectedCollege, setSelectedCollege] = useState(String(grants[0]?.college_id || ""));
  const [managingCohort, setManagingCohort] = useState(null);
  const activeGrant = grants.find((item) => String(item.college_id) === String(selectedCollege)) || grants[0];
  const activeCohorts = cohortsByCollege[String(activeGrant?.college_id)] || [];
  const activeGrantError = grantErrors[String(activeGrant?.college_id)];

  const loadAll = useCallback(async ({ quiet = false } = {}) => {
    const version = ++requestVersion.current;
    if (quiet) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const results = await Promise.allSettled(grants.map(async (grant) => {
        const cohorts = await adminApi.listCollegeAdminCohorts(grant.college_id);
        return [String(grant.college_id), cohorts || []];
      }));
      if (requestVersion.current === version) {
        const loaded = {};
        const failures = {};
        results.forEach((result, index) => {
          const collegeId = String(grants[index].college_id);
          if (result.status === "fulfilled") loaded[collegeId] = result.value[1];
          else failures[collegeId] = result.reason?.message || "Cohorts could not be refreshed for this college.";
        });
        setCohortsByCollege((current) => ({ ...Object.fromEntries(Object.entries(current).filter(([collegeId]) => grants.some((grant) => String(grant.college_id) === collegeId))), ...loaded }));
        setGrantErrors(failures);
        const failedCount = Object.keys(failures).length;
        if (failedCount) setError(`${failedCount} college ${failedCount === 1 ? "scope could" : "scopes could"} not be refreshed. Successful grants remain available; choose a failed grant to retry it.`);
      }
    } catch (e) {
      if (requestVersion.current === version) setError(e?.message || "Could not load the colleges available to this account.");
    } finally {
      if (requestVersion.current === version) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [adminApi, grantKey, grants]);
  useEffect(() => {
    void loadAll();
    return () => { requestVersion.current += 1; };
  }, [loadAll]);
  useEffect(() => { setManagingCohort(null); }, [selectedCollege]);
  const totalCohorts = useMemo(() => grants.reduce((sum, grant) => sum + (cohortsByCollege[String(grant.college_id)]?.length || 0), 0), [grants, cohortsByCollege]);
  const cohortCountNeedsAttention = loading || Object.keys(grantErrors).length > 0;
  if (!grants.length) return <div className="fresh-workspace" data-workspace="college-admin"><header className="fresh-page-head"><span className="fresh-overline">COLLEGE OPERATIONS / ACCESS SCOPE</span><h1>College control room<span className="fresh-heading-period">.</span></h1><p>No college administration grants are attached to this account.</p></header><section className="fresh-surface fresh-empty"><ShieldCheck size={24} /><div><h2>Access scope unavailable</h2><p>A platform administrator must grant this account access to a college before college-scoped administration is available.</p></div></section></div>;

  return <div className="fresh-workspace" data-workspace="college-admin">
    <header className="fresh-page-head fresh-admin-page-head"><div className="fresh-heading-copy"><span className="fresh-overline">COLLEGE OPERATIONS / SCOPED CONTROL</span><h1>College control room<span className="fresh-heading-period">.</span></h1><p>Manage the academic workspace only within the colleges explicitly granted to your account.</p></div><div className="fresh-admin-head-actions"><a className="fresh-action fresh-action-outline" href="#college-audit-activity"><Activity size={15} /> Audit & activity</a><button className="fresh-action fresh-action-outline" onClick={() => loadAll({ quiet: true })} disabled={refreshing}><RefreshCw size={15} /> {refreshing ? "Refreshing…" : "Refresh scope"}</button></div></header>
    <div className="fresh-metric-grid four"><article className="fresh-metric tone-sage"><div className="fresh-metric-top"><span>Granted colleges</span><Building2 size={17} /></div><strong>{grants.length}</strong><small>Explicit admin grants</small></article><article className="fresh-metric tone-tertiary"><div className="fresh-metric-top"><span>Academic cohorts</span><GraduationCap size={17} /></div><strong>{cohortCountNeedsAttention ? "—" : totalCohorts}</strong><small>{cohortCountNeedsAttention ? "Latest count incomplete" : "Across granted colleges"}</small></article><article className="fresh-metric tone-clay"><div className="fresh-metric-top"><span>Class memberships</span><Users size={17} /></div><strong>Scoped</strong><small>Access remains server-checked</small></article><article className="fresh-metric tone-quaternary"><div className="fresh-metric-top"><span>Auditability</span><ShieldCheck size={17} /></div><strong>On</strong><small>Use authorized controls only</small></article></div>
    {error && <div className="fresh-message is-error" role="alert">{error}</div>}
    <div className="fresh-college-admin-layout">
      <aside className="fresh-surface fresh-college-rail"><span className="fresh-overline">YOUR GRANTS</span><h2>Institutions</h2><p>Choose a college to review its academic cohorts.</p>{grants.map((grant) => { const count = cohortsByCollege[String(grant.college_id)]?.length; return <button key={grant.college_id} className={`fresh-college-pick${String(activeGrant?.college_id) === String(grant.college_id) ? " active" : ""}`} onClick={() => setSelectedCollege(String(grant.college_id))}><span className="fresh-college-pick-mark"><Building2 size={18} /></span><span><b>{grant.college_name}</b><small>College ID {grant.college_id}{count != null ? ` · ${count} cohorts` : grantErrors[String(grant.college_id)] ? " · refresh failed" : ""}</small></span><ChevronRight size={16} /></button>; })}<p className="fresh-data-note">A grant for one college does not grant access to another college or to platform-wide controls.</p></aside>
      <div className="fresh-college-admin-main" key={activeGrant?.college_id}><section className="fresh-surface"><div className="fresh-section-title"><div><span className="fresh-overline">ACTIVE INSTITUTION / #{activeGrant?.college_id}</span><h2>{activeGrant?.college_name || "Select a college"}</h2><p>Cohort listings are loaded using the scoped college-admin endpoint.</p></div><FieldTag tone="sage">Authorized scope</FieldTag></div>{loading ? <WorkspaceLoading variant="table" label="Loading cohorts for this grant" /> : activeGrantError && !activeCohorts.length ? <div className="fresh-empty" role="alert"><span className="fresh-empty-mark"><ShieldCheck size={20} /></span><div><h3>Could not load cohorts</h3><p>{activeGrantError}</p><ScopedButton onClick={() => loadAll()} disabled={refreshing}>Try again <RefreshCw size={14} /></ScopedButton></div></div> : activeCohorts.length ? <>{activeGrantError && <div className="fresh-message is-error" role="status"><span>Showing the last confirmed cohort list. Latest refresh failed: {activeGrantError}</span><ScopedButton onClick={() => loadAll({ quiet: true })} disabled={refreshing}>Retry <RefreshCw size={14} /></ScopedButton></div>}<div className="fresh-cohort-table-wrap"><table className="fresh-cohort-table"><thead><tr><th>Branch / program</th><th>Admission year</th><th>Graduation year</th><th>Academic context</th><th /></tr></thead><tbody>{activeCohorts.map((cohort) => <tr key={cohort.id}><td data-label="Branch / program"><b>{cohort.branch}</b><small>Cohort #{cohort.id}</small></td><td data-label="Admission year">{cohort.admission_year}</td><td data-label="Graduation year">{cohort.graduation_year || "—"}</td><td data-label="Academic context"><FieldTag>{cohort.is_active === false ? "Inactive" : "Cohort"}</FieldTag></td><td data-label="Actions"><div className="fresh-cohort-row-actions"><ScopedButton onClick={() => setManagingCohort(cohort)}>Manage syllabus <ShieldCheck size={14} /></ScopedButton><ScopedButton onClick={() => { setSelectedCohortId(String(cohort.id)); setPage("subjects"); }}>Open syllabus <ArrowUpRight size={14} /></ScopedButton></div></td></tr>)}</tbody></table></div></> : <div className="fresh-empty"><span className="fresh-empty-mark"><GraduationCap size={20} /></span><div><h3>No cohorts available</h3><p>This college has no cohorts returned by the scoped API yet.</p></div></div>}</section>
      {managingCohort && String(managingCohort.college_id) === String(activeGrant?.college_id) && <CollegeSyllabusAssignmentPanel key={managingCohort.id} cohort={managingCohort} adminApi={adminApi} onClose={() => setManagingCohort(null)} />}
    <section className="fresh-surface fresh-college-scope-note"><div className="fresh-scope-note-icon"><CheckCircle2 size={18} /></div><div><b>Academic changes stay in their authorized scope.</b><p>This workspace can assign an already-published syllabus version within the selected college grant. Creating or publishing versions, changing access, resetting student progress, and other high-impact actions remain unavailable unless a matching scoped contract and review flow are implemented.</p></div></section>
      <section className="fresh-surface"><div className="fresh-section-title"><div><span className="fresh-overline">CURRENT CAPABILITY BOUNDARIES</span><h2>What this console manages</h2></div></div><div className="fresh-capability-list"><div><span>01</span><div><b>Review scoped cohorts</b><small>Listed from the college-admin endpoint for the selected grant.</small></div><FieldTag tone="sage">Available</FieldTag></div><div><span>02</span><div><b>Open the academic workspace</b><small>Switches the selected cohort before opening the syllabus.</small></div><FieldTag tone="sage">Available</FieldTag></div><div><span>03</span><div><b>Assign a published syllabus version</b><small>Changes the selected cohort’s active version and records the assignment in the audit log.</small></div><FieldTag tone="sage">Available</FieldTag></div><div><span>04</span><div><b>Global account, curriculum and platform policy</b><small>Reserved for platform superadmins; not exposed from this role view.</small></div><FieldTag>Restricted</FieldTag></div></div></section><section id="college-audit-activity" className="fresh-college-audit-anchor"><AuditLogPage adminApi={adminApi} collegeId={activeGrant?.college_id} collegeName={activeGrant?.college_name} scoped /></section></div>
    </div>
  </div>;
}
