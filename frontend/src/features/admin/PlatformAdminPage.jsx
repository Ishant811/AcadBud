import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";

import { ArrowRight, CheckCircle2, RefreshCw, ShieldCheck, X } from "lucide-react";

import { AdminCard, AdminButton } from "@/features/admin/platform/PlatformAdminUI.jsx";
import { tabs } from "@/features/admin/platform/platformAdminData.js";
import RequestsSection from "@/features/admin/platform/RequestsSection.jsx";
import InstitutionsSection from "@/features/admin/platform/InstitutionsSection.jsx";
import CurriculumSection from "@/features/admin/platform/CurriculumSection.jsx";
import InvitationsSection from "@/features/admin/platform/InvitationsSection.jsx";
import UsersSection from "@/features/admin/platform/UsersSection.jsx";
import ContributorsSection from "@/features/admin/platform/ContributorsSection.jsx";
import AuditSection from "@/features/admin/platform/AuditSection.jsx";
import { usePlatformAdmin } from "./usePlatformAdmin.jsx";
export default function PlatformAdminPage({workspace:w}) {
const {
  adminApi,
  context,
  user,
  tab,
  selectTab,
  busy,
  error,
  setError,
  notice,
  setNotice,
  users,
  setUsers,
  userQuery,
  setUserQuery,
  userSearchPerformed,
  setUserSearchPerformed,
  userSearchLoading,
  userSearchError,
  setUserSearchError,
  betaStatus,
  setBetaStatus,
  accessStatus,
  setAccessStatus,
  policyMode,
  setPolicyMode,
  inviteRole,
  setInviteRole,
  inviteToken,
  selectedSubject,
  setSelectedSubject,
  syllabus,
  csvFile,
  setCsvFile,
  csvPreview,
  setCsvPreview,
  csvRowCount,
  setCsvRowCount,
  csvResult,
  selectedDraft,
  setSelectedDraft,
  selectedCanonicalSubject,
  setSelectedCanonicalSubject,
  selectedSemester,
  setSelectedSemester,
  selectedCredits,
  setSelectedCredits,
  selectedChoiceGroup,
  setSelectedChoiceGroup,
  selectedChoiceOption,
  setSelectedChoiceOption,
  selectedProgram,
  setSelectedProgram,
  accessToken,
  contributorEmail,
  setContributorEmail,
  loading,
  resourceErrors,
  colleges,
  cohorts,
  subjects,
  programs,
  universities,
  invitations,
  betaRequests,
  accessRequests,
  accessPolicy,
  versions,
  contributors,
  reload,
  perform,
  createPolicy,
  decideRequest,
  createInstitution,
  createSubjectAction,
  createUnitAction,
  createTopicAction,
  createVersion,
  addCanonicalSubject,
  publishVersion,
  toggleVisibility,
  assignVersion,
  createInvitation,
  runUserSearch,
  searchUsers,
  saveMembership,
  platformAdminToggle,
  changeMemberStatus,
  addFaculty,
  removeFaculty,
  grantContributor,
  removeContributor,
  previewCsv,
  importCsv,
  selectedVersion,
} = usePlatformAdmin(w);
if (!context?.is_platform_admin) return <div className="fresh-workspace"><header className="fresh-page-head"><span className="fresh-overline">RESTRICTED WORKSPACE</span><h1>Platform control room</h1><p>This console is available only to authorized platform administrators.</p></header><AdminCard><div className="fresh-admin-denied"><ShieldCheck size={26} /><h2>Access required</h2><p>Platform-admin UI visibility is not an access grant. Your current account does not have platform-superadmin capability.</p></div></AdminCard></div>;
return <div className="fresh-workspace" data-workspace="platform-control-room"><header className="fresh-page-head fresh-admin-page-head"><div className="fresh-heading-copy"><span className="fresh-overline">PLATFORM OPERATIONS / PRIVATE CONTROL PLANE</span><h1>Control room<span className="fresh-heading-period">.</span></h1><p>Manage access, institutional structure, versioned curriculum and content authorship.</p></div><AdminButton variant="outline" onClick={reload} disabled={loading}><RefreshCw size={15} /> Refresh data</AdminButton></header>
    <div className="fresh-admin-kpis"><div><span>Universities</span><strong>{loading || resourceErrors.universities ? "—" : universities.length}</strong><small>{resourceErrors.universities ? "Unavailable" : loading ? "Refreshing…" : "Catalog entities"}</small></div><div><span>Colleges</span><strong>{loading || resourceErrors.colleges ? "—" : colleges.length}</strong><small>{resourceErrors.colleges ? "Unavailable" : loading ? "Refreshing…" : "Institutions"}</small></div><div><span>Cohorts</span><strong>{loading || resourceErrors.cohorts ? "—" : cohorts.length}</strong><small>{resourceErrors.cohorts ? "Unavailable" : loading ? "Refreshing…" : "Academic groups"}</small></div><div><span>Pending decisions</span><strong>{loading || resourceErrors.betaRequests || resourceErrors.accessRequests ? "—" : betaRequests.filter((r) => r.status === "pending").length + accessRequests.filter((r) => r.status === "pending").length}</strong><small>{resourceErrors.betaRequests || resourceErrors.accessRequests ? "Request queues incomplete" : loading ? "Refreshing…" : "Requests in current view"}</small></div></div>
    {error && <div className="fresh-message is-error" role="alert"><X size={16} />{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button></div>}{notice && <div className="fresh-message is-success" role="status"><CheckCircle2 size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={14} /></button></div>}
    <div className="fresh-admin-layout"><nav className="fresh-admin-rail" aria-label="Platform console sections"><span className="fresh-overline">WORK AREAS</span>{tabs.map(([id, label], i) => <button key={id} className={tab === id ? "active" : ""} onClick={() => selectTab(id)} aria-current={tab === id ? "page" : undefined}><span>{String(i + 1).padStart(2, "0")}</span>{label}<ArrowRight size={14} /></button>)}<div className="fresh-admin-rail-note"><ShieldCheck size={17} /><b>Privileged actions</b><small>Only authorised accounts can change access or publish curriculum.</small></div></nav>
      <div key={tab} className={`fresh-admin-main${loading && !colleges.length ? " is-loading" : resourceErrors.colleges && !colleges.length ? " is-unavailable" : ""}`}>{loading && !colleges.length ? <AdminCard><WorkspaceLoading variant="dashboard" label="Loading platform data" /></AdminCard> : resourceErrors.colleges && !colleges.length ? <AdminCard><div className="fresh-empty" role="alert"><span className="fresh-empty-mark"><ShieldCheck size={20} /></span><div><h3>Platform institutions unavailable</h3><p>{resourceErrors.colleges} Existing institution data has not been replaced with an empty result.</p><AdminButton variant="outline" onClick={reload} disabled={loading}><RefreshCw size={14} /> Try again</AdminButton></div></div></AdminCard> : null}
      {tab === "requests" && <RequestsSection busy={busy} betaStatus={betaStatus} setBetaStatus={setBetaStatus} accessStatus={accessStatus} setAccessStatus={setAccessStatus} policyMode={policyMode} setPolicyMode={setPolicyMode} accessToken={accessToken} loading={loading} resourceErrors={resourceErrors} betaRequests={betaRequests} accessRequests={accessRequests} accessPolicy={accessPolicy} reload={reload} createPolicy={createPolicy} decideRequest={decideRequest} />}
      {tab === "institutions" && <InstitutionsSection busy={busy} loading={loading} resourceErrors={resourceErrors} colleges={colleges} cohorts={cohorts} universities={universities} reload={reload} createInstitution={createInstitution} />}
      {tab === "curriculum" && <CurriculumSection adminApi={adminApi} busy={busy} selectedSubject={selectedSubject} setSelectedSubject={setSelectedSubject} syllabus={syllabus} csvFile={csvFile} setCsvFile={setCsvFile} csvPreview={csvPreview} setCsvPreview={setCsvPreview} csvRowCount={csvRowCount} setCsvRowCount={setCsvRowCount} csvResult={csvResult} selectedDraft={selectedDraft} setSelectedDraft={setSelectedDraft} selectedCanonicalSubject={selectedCanonicalSubject} setSelectedCanonicalSubject={setSelectedCanonicalSubject} selectedSemester={selectedSemester} setSelectedSemester={setSelectedSemester} selectedCredits={selectedCredits} setSelectedCredits={setSelectedCredits} selectedChoiceGroup={selectedChoiceGroup} setSelectedChoiceGroup={setSelectedChoiceGroup} selectedChoiceOption={selectedChoiceOption} setSelectedChoiceOption={setSelectedChoiceOption} selectedProgram={selectedProgram} setSelectedProgram={setSelectedProgram} loading={loading} resourceErrors={resourceErrors} colleges={colleges} cohorts={cohorts} subjects={subjects} programs={programs} versions={versions} reload={reload} perform={perform} createSubjectAction={createSubjectAction} createUnitAction={createUnitAction} createTopicAction={createTopicAction} createVersion={createVersion} addCanonicalSubject={addCanonicalSubject} publishVersion={publishVersion} toggleVisibility={toggleVisibility} assignVersion={assignVersion} previewCsv={previewCsv} importCsv={importCsv} selectedVersion={selectedVersion} />}
      {tab === "invitations" && <InvitationsSection adminApi={adminApi} busy={busy} inviteRole={inviteRole} setInviteRole={setInviteRole} inviteToken={inviteToken} loading={loading} resourceErrors={resourceErrors} colleges={colleges} cohorts={cohorts} subjects={subjects} invitations={invitations} reload={reload} perform={perform} createInvitation={createInvitation} />}
      {tab === "users" && <UsersSection user={user} busy={busy} users={users} setUsers={setUsers} userQuery={userQuery} setUserQuery={setUserQuery} userSearchPerformed={userSearchPerformed} setUserSearchPerformed={setUserSearchPerformed} userSearchLoading={userSearchLoading} userSearchError={userSearchError} setUserSearchError={setUserSearchError} loading={loading} resourceErrors={resourceErrors} colleges={colleges} cohorts={cohorts} subjects={subjects} runUserSearch={runUserSearch} searchUsers={searchUsers} saveMembership={saveMembership} platformAdminToggle={platformAdminToggle} changeMemberStatus={changeMemberStatus} addFaculty={addFaculty} removeFaculty={removeFaculty} />}
      {tab === "contributors" && <ContributorsSection busy={busy} contributorEmail={contributorEmail} setContributorEmail={setContributorEmail} loading={loading} resourceErrors={resourceErrors} contributors={contributors} reload={reload} grantContributor={grantContributor} removeContributor={removeContributor} />}
      {tab === "audit" && <AuditSection adminApi={adminApi} colleges={colleges} />}
      </div></div><footer className="fresh-admin-foot"><span><ShieldCheck size={15} /> Platform-superadmin workspace</span><span>Actions are authorized by the backend, not by this interface.</span></footer>
  </div>;
}
