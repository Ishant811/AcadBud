import { confirmAction } from "@/lib/confirmAction.js";

import { useEffect, useState } from "react";
import { usePlatformResources } from "@/features/admin/usePlatformResources.js";
import { useSearchParams } from "react-router-dom";

import { parseCsvRows, validateCurriculumCsvRows } from "@/lib/csv.js";

import { tabs } from "@/features/admin/platform/platformAdminData.js";

export function usePlatformAdmin(w) {
const workspace = w;
const { adminApi, context, user } = workspace;
const [searchParams, setSearchParams] = useSearchParams();
const requestedSection = searchParams.get("section");
const [tab, setTab] = useState(() => tabs.some(([id]) => id === requestedSection) ? requestedSection : "requests");
useEffect(() => {
    setTab(tabs.some(([id]) => id === requestedSection) ? requestedSection : "requests");
  }, [requestedSection]);
const selectTab = (next) => {
    setTab(next);
    setSearchParams((current) => {
      const nextParams = new URLSearchParams(current);
      if (next === "requests") nextParams.delete("section");
      else nextParams.set("section", next);
      return nextParams;
    });
  };
const [busy, setBusy] = useState(false);
const [error, setError] = useState("");
const [notice, setNotice] = useState("");
const [users, setUsers] = useState([]);
const [userQuery, setUserQuery] = useState("");
const [userSearchPerformed, setUserSearchPerformed] = useState(false);
const [userSearchLoading, setUserSearchLoading] = useState(false);
const [userSearchError, setUserSearchError] = useState("");
const [betaStatus, setBetaStatus] = useState("pending");
const [accessStatus, setAccessStatus] = useState("pending");
const [policyMode, setPolicyMode] = useState("");
const [inviteRole, setInviteRole] = useState("student");
const [inviteToken, setInviteToken] = useState("");
const [selectedSubject, setSelectedSubject] = useState("");
const [syllabus, setSyllabus] = useState(null);
const [csvFile, setCsvFile] = useState(null);
const [csvPreview, setCsvPreview] = useState([]);
const [csvRowCount, setCsvRowCount] = useState(0);
const [csvResult, setCsvResult] = useState(null);
const [selectedDraft, setSelectedDraft] = useState("");
const [selectedCanonicalSubject, setSelectedCanonicalSubject] = useState("");
const [selectedSemester, setSelectedSemester] = useState("1");
const [selectedCredits, setSelectedCredits] = useState("0");
const [selectedChoiceGroup, setSelectedChoiceGroup] = useState("");
const [selectedChoiceOption, setSelectedChoiceOption] = useState("");
const [selectedProgram, setSelectedProgram] = useState("");
const [accessToken, setAccessToken] = useState(null);
const [contributorEmail, setContributorEmail] = useState("");
const { loading, resourceErrors, colleges, cohorts, subjects, programs, universities, invitations, betaRequests, accessRequests, accessPolicy, versions, contributors, reload } = usePlatformResources({ adminApi, accessStatus, betaStatus, setError, setPolicyMode });
useEffect(() => { if (!selectedSubject && subjects.length) setSelectedSubject(String(subjects[0].id)); }, [selectedSubject, subjects]);
useEffect(() => {
    setSyllabus(null);
    if (!selectedSubject) return undefined;
    let active = true;
    adminApi.getSubjectSyllabus(selectedSubject)
      .then((value) => { if (active) setSyllabus(value); })
      .catch((e) => { if (active) setError(`The selected syllabus could not be loaded: ${e.message || "Unknown error"}`); });
    return () => { active = false; };
  }, [adminApi, selectedSubject]);
async function perform(action, message, { refresh = true } = {}) {
    setBusy(true); setError(""); setNotice("");
    try { const value = await action(); if (refresh) await reload(); setNotice(typeof message === "function" ? message(value) : message); return value; }
    catch (e) { setError(e.message || "Action could not be completed."); return null; }
    finally { setBusy(false); }
  }
async function createPolicy(event) { event.preventDefault(); const form = new FormData(event.currentTarget); await perform(() => adminApi.updateAccessPolicy({ registration_mode: form.get("registration_mode") }), "Registration policy saved."); }
async function decideRequest(item, decision, beta = false) {
    const target = beta ? `Approve the beta request for ${item.email}? An approved request creates a single-use, seven-day student invitation.` : `${decision === "approved" ? "Approve" : "Decline"} class access for ${item.email}?`;
    if (!await confirmAction(target)) return;
    const result = await perform(() => beta ? adminApi.decideBetaAccessRequest(item.id, { decision }) : adminApi.decideAccessRequest(item.id, decision), beta && decision === "approved" ? (value) => `Invitation created for ${value.email}. ${value.delivery_note || "Copy the token now."}` : "Request decision saved.");
    if (beta && result?.invitation_token) { setAccessToken({ token: result.invitation_token, email: result.email, expires_at: result.expires_at }); setInviteToken(result.invitation_token); }
  }
async function createInstitution(event, type) {
    event.preventDefault(); const formElement = event.currentTarget; const f = new FormData(formElement);
    const actions = {
      university: () => adminApi.createUniversity({ name: f.get("name"), slug: f.get("slug"), country: f.get("country") || null }),
      college: () => adminApi.createCollege({ name: f.get("name"), slug: f.get("slug"), university_id: f.get("university_id") ? Number(f.get("university_id")) : null }),
      cohort: () => adminApi.createCohort({ college_id: Number(f.get("college_id")), branch: f.get("branch"), admission_year: Number(f.get("admission_year")), graduation_year: f.get("graduation_year") ? Number(f.get("graduation_year")) : null }),
      offering: () => adminApi.createSemesterOffering({ cohort_id: Number(f.get("cohort_id")), semester: Number(f.get("semester")), academic_year: f.get("academic_year"), is_active: true }),
    };
    const result = await perform(actions[type], `${type[0].toUpperCase()}${type.slice(1)} created.`);
    if (result !== null) formElement.reset();
  }
async function createSubjectAction(event) { event.preventDefault(); const formElement = event.currentTarget; const f = new FormData(formElement); const result = await perform(() => adminApi.createSubject({ program_id: Number(f.get("program_id")), code: String(f.get("code")).trim().toUpperCase(), name: String(f.get("name")).trim(), type: f.get("type") }), "Subject created."); if (result?.id) { setSelectedSubject(String(result.id)); formElement.reset(); } }
async function refreshSelectedSyllabusAfterSave() {
    try {
      const value = await adminApi.getSubjectSyllabus(selectedSubject);
      setSyllabus(value);
      return true;
    } catch (e) {
      // Preserve the last confirmed syllabus after a successful write. Clearing
      // it here would discard the user's working context after only a refresh failure.
      setError(`The change was saved, but the syllabus refresh failed: ${e.message || "Unknown error"}. Retry the selected subject before making another edit.`);
      return false;
    }
  }
async function createUnitAction(event) { event.preventDefault(); if (!selectedSubject) return; const formElement = event.currentTarget; const f = new FormData(formElement); const result = await perform(() => adminApi.createUnit(Number(selectedSubject), { number: Number(f.get("number")), title: String(f.get("title")).trim() }), "Unit added.", { refresh: false }); if (result !== null) { formElement.reset(); await refreshSelectedSyllabusAfterSave(); } }
async function createTopicAction(event) { event.preventDefault(); const formElement = event.currentTarget; const f = new FormData(formElement); const unitId = Number(f.get("unit_id")); const result = await perform(() => adminApi.createTopic(unitId, { code: String(f.get("code")).trim().toUpperCase(), name: String(f.get("name")).trim() }), "Topic added.", { refresh: false }); if (result !== null) { formElement.reset(); await refreshSelectedSyllabusAfterSave(); } }
async function createVersion(event) { event.preventDefault(); const formElement = event.currentTarget; const f = new FormData(formElement); const result = await perform(() => adminApi.createSyllabusVersion({ code: f.get("code"), title: f.get("title"), academic_year: f.get("academic_year"), source: f.get("source") || null }), "Draft version created."); if (result?.id) { setSelectedDraft(String(result.id)); formElement.reset(); } }
async function addCanonicalSubject(sync = false) { if (!selectedDraft || !selectedCanonicalSubject) return; const subjectId = Number(selectedCanonicalSubject); const semester = Number(selectedSemester); const action = sync ? () => adminApi.syncCanonicalSubject(selectedDraft, subjectId, semester) : () => adminApi.addCanonicalSubject(selectedDraft, { subject_id: subjectId, semester, credits: Number(selectedCredits), position: Math.max(1, subjects.findIndex((s) => Number(s.id) === subjectId) + 1), choice_group: selectedChoiceGroup.trim() || null, choice_option: selectedChoiceOption.trim() || null }); await perform(action, sync ? `Semester ${semester} draft synchronized.` : `Subject structure added to Semester ${semester} draft.`); }
async function publishVersion(versionId) { if (!await confirmAction("Publish this syllabus version? Published versions are immutable.")) return; await perform(() => adminApi.publishSyllabusVersion(versionId), "Syllabus version published."); }
async function toggleVisibility(version) { const next = !version.is_public; if (!await confirmAction(`${next ? "Make" : "Restrict"} ${version.title} ${next ? "publicly discoverable" : "from anonymous catalogue access"}? Only separately public questions are exposed anonymously.`)) return; await perform(() => adminApi.setSyllabusPublicVisibility(version.id, next), next ? "Version marked public." : "Version restricted."); }
async function assignVersion(event) { event.preventDefault(); const f = new FormData(event.currentTarget); await perform(() => adminApi.assignSyllabusVersion(Number(f.get("cohort_id")), { syllabus_version_id: Number(f.get("syllabus_version_id")), effective_from: f.get("effective_from") || null }), "Published syllabus assigned to cohort."); }
async function createInvitation(event) { event.preventDefault(); const formElement = event.currentTarget; const f = new FormData(formElement); const result = await perform(() => adminApi.createInvitation({ email: f.get("email"), role: f.get("role"), cohort_id: Number(f.get("cohort_id")), subject_id: f.get("subject_id") ? Number(f.get("subject_id")) : null, expires_in_days: Number(f.get("expires_in_days")), account_upgrade: f.get("account_upgrade") === "true" }), (value) => `${value.account_upgrade ? "Account upgrade invitation" : "Invitation"} created for ${value.email}. ${value.delivery_note || "Copy the token now."}`); if (result?.invitation_token) { setInviteToken(result.invitation_token); formElement.reset(); } }
async function runUserSearch() { const q = userQuery.trim(); if (q.length < 2 && !/^\d+$/.test(q)) { setUserSearchError("Enter at least two characters or a numeric user ID."); setUserSearchPerformed(false); return; } setUserSearchLoading(true); setUserSearchError(""); setUsers([]); setUserSearchPerformed(false); try { const response = await adminApi.listUsers(q, 25, 0); setUsers(response.items || []); setUserSearchPerformed(true); } catch (e) { setUserSearchError(e.message || "User search could not be completed."); } finally { setUserSearchLoading(false); } }
async function searchUsers(event) { event.preventDefault(); await runUserSearch(); }
async function saveMembership(event, target) { event.preventDefault(); const f = new FormData(event.currentTarget); const result = await perform(() => adminApi.saveUserMembership(target.id, { user_id: target.id, cohort_id: Number(f.get("cohort_id")), role: f.get("role") }), "Membership updated.", { refresh: false }); if (result !== null) await fetchUsersAgain(); }
async function platformAdminToggle(target) { const next = !target.is_platform_admin; if (target.id === user?.id && next === false) { setError("You cannot revoke your own platform-admin access."); return; } if (!await confirmAction(`${next ? "Grant" : "Revoke"} platform-superadmin access for ${target.email}? This is a privileged role change.`)) return; const result = await perform(() => adminApi.setPlatformAdmin(target.id, next), "Platform access updated.", { refresh: false }); if (result !== null) await fetchUsersAgain(); }
async function fetchUsersAgain() { if (userQuery.trim().length >= 2 || /^\d+$/.test(userQuery.trim())) { const response = await adminApi.listUsers(userQuery.trim(), 25, 0); setUsers(response.items || []); } }
async function changeMemberStatus(target, membership) { if (!await confirmAction(`Deactivate membership for ${target.email}?`)) return; const ok = await perform(() => adminApi.deleteMembership(membership.id), "Membership deactivated.", { refresh: false }); if (ok !== null) await fetchUsersAgain(); }
async function addFaculty(event, target) { event.preventDefault(); const f = new FormData(event.currentTarget); const ok = await perform(() => adminApi.createFacultyAssignment({ user_id: target.id, cohort_id: Number(f.get("cohort_id")), subject_id: Number(f.get("subject_id")) }), "Faculty assignment added.", { refresh: false }); if (ok !== null) await fetchUsersAgain(); }
async function removeFaculty(target, assignment) { if (!await confirmAction(`Remove ${assignment.subject_name || "this subject"} assignment from ${target.email}?`)) return; const ok = await perform(() => adminApi.deleteFacultyAssignment(assignment.id), "Faculty assignment removed.", { refresh: false }); if (ok !== null) await fetchUsersAgain(); }
async function grantContributor(event) { event.preventDefault(); const email = contributorEmail.trim(); const result = await perform(() => adminApi.addQuestionContributor(email), "Question-authoring access granted."); if (result !== null) setContributorEmail(""); }
async function removeContributor(row) { if (!await confirmAction(`Revoke question-authoring access for ${row.email}?`)) return; await perform(() => adminApi.removeQuestionContributor(row.user_id), "Authoring access revoked."); }
async function previewCsv(file) {
    setCsvFile(null); setCsvResult(null); setCsvPreview([]); setCsvRowCount(0); setError("");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) { setError("Choose a .csv file."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("Choose a CSV file smaller than 10 MB."); return; }
    try {
      const rows = parseCsvRows(await file.text());
      const { headers, dataRows } = validateCurriculumCsvRows(rows);
      const cleanRows = [headers, ...dataRows];
      setCsvFile(file); setCsvPreview(cleanRows.slice(0, 9)); setCsvRowCount(dataRows.length);
    } catch (e) {
      setError(e.message || "Could not read this CSV file.");
    }
  }
async function importCsv() { if (!csvFile) return; const result = await perform(() => adminApi.importCurriculumCsv(csvFile), (value) => `CSV import complete. ${JSON.stringify(value)}`, { refresh: true }); if (result) setCsvResult(result); }
const selectedVersion = versions.find((v) => String(v.id) === String(selectedDraft));
return {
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
};
}
