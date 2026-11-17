import { LegalLinks } from "@/features/legal/LegalPages.jsx";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Landmark,
  Layers3,
  ShieldCheck,
} from "lucide-react";

/** A new first-run workspace; data access and permission semantics remain API-owned. */
export default function StudentOnboarding({ onboardingApi, context, onComplete, signupJourney = false, newSignup = false, preferences = {}, savePreferences, preferencesError = "", retryPreferences, onSignOut }) {
  const [universityId, setUniversityId] = useState("");
  const [collegeId, setCollegeId] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [semester, setSemester] = useState("");
  const [syllabus, setSyllabus] = useState(null);
  const [step, setStep] = useState("choose");
  const [requestAccess, setRequestAccess] = useState(false);
  const [accessRequestSubmitted, setAccessRequestSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [studyDraft, setStudyDraft] = useState({ study_items_per_day: preferences.study_items_per_day || 2, quiz_question_count: preferences.quiz_question_count || 10, reading_size: preferences.reading_size || "standard" });
  const stageRef = useRef(null);
  useEffect(() => { const heading = stageRef.current?.querySelector("h1"); heading?.focus(); }, [step]);

  const universitiesQuery = useQuery({ queryKey: ["onboarding", "universities"], queryFn: onboardingApi.listUniversities, staleTime: 5 * 60_000 });
  const collegesQuery = useQuery({ queryKey: ["onboarding", "colleges"], queryFn: onboardingApi.listColleges, staleTime: 5 * 60_000 });
  const cohortsQuery = useQuery({ queryKey: ["onboarding", "cohorts", collegeId], queryFn: () => onboardingApi.listCohorts(collegeId), enabled: Boolean(collegeId), staleTime: 60_000 });
  const supportQuery = useQuery({ queryKey: ["onboarding", "support", collegeId], queryFn: () => onboardingApi.collegeSupport(collegeId), enabled: Boolean(collegeId && onboardingApi.collegeSupport), staleTime: 60_000 });
  const support = supportQuery.data;
  const universities = universitiesQuery.data ?? [];
  const colleges = collegesQuery.data ?? [];
  const cohorts = cohortsQuery.data ?? [];
  const lookupError = universitiesQuery.error || collegesQuery.error || cohortsQuery.error;
  const visibleError = lookupError?.message || error;
  const formBusy = busy || universitiesQuery.isLoading || collegesQuery.isLoading || cohortsQuery.isLoading;

  useEffect(() => {
    const selected = context?.classes?.[0] || context?.student_selection;
    setUniversityId(selected?.university_id ? String(selected.university_id) : "");
    setCollegeId(selected?.college_id ? String(selected.college_id) : "");
    setCohortId(selected?.cohort_id ? String(selected.cohort_id) : "");
    setSemester(selected?.semester ? String(selected.semester) : "");
  }, [context?.student_selection, context?.classes]);

  const visibleColleges = colleges.filter((college) => !universityId || !college.university_id || String(college.university_id) === universityId);
  const selectedCohort = cohorts.find((item) => String(item.id) === cohortId);
  const semesters = selectedCohort?.active_semesters || [];
  const lockedToMembership = (context?.classes || []).some((item) => String(item.cohort_id) === cohortId);

  async function saveProfile(setupComplete) {
    return onboardingApi.saveStudyProfile({
      university_id: universityId ? Number(universityId) : null,
      college_id: collegeId ? Number(collegeId) : null,
      cohort_id: cohortId ? Number(cohortId) : null,
      semester: semester ? Number(semester) : null,
      setup_complete: setupComplete,
    });
  }
  async function preview() {
    setBusy(true); setError("");
    try {
      await saveProfile(false);
      if (!collegeId || !cohortId) {
        setSyllabus(null);
        setStep("preferences");
        return;
      }
      try { setSyllabus(await onboardingApi.previewSyllabus(cohortId)); }
      catch (cause) {
        if (/No syllabus version is selected|Syllabus not found/i.test(cause.message)) setSyllabus(null);
        else throw cause;
      }
      setStep("preferences");
    } catch (cause) { setError(cause?.message || "Could not load your syllabus preview."); }
    finally { setBusy(false); }
  }
  async function finish() {
    setBusy(true); setError("");
    try {
      // The review step has already persisted the selected cohort with
      // setup_complete=false. Submit the idempotent access request first so a
      // failed request cannot leave setup marked complete and strand the user
      // outside onboarding. A retry safely reuses an existing pending request.
      if (requestAccess && cohortId && !lockedToMembership) {
        await onboardingApi.requestCohortAccess();
      }
      await saveProfile(true);
      if (requestAccess && cohortId && !lockedToMembership) setAccessRequestSubmitted(true);
      setStep("complete");
    }
    catch (cause) { setError(cause?.message || "Could not save your study setup."); }
    finally { setBusy(false); }
  }
  async function skip() {
    setBusy(true); setError("");
    try {
      await onboardingApi.saveStudyProfile({ university_id: null, college_id: null, cohort_id: null, semester: null, setup_complete: false });
      setUniversityId(""); setCollegeId(""); setCohortId(""); setSemester("");
      setSyllabus(null);
      setRequestAccess(false);
      setStep("preferences");
    }
    catch (cause) { setError(cause?.message || "Could not save your study setup."); }
    finally { setBusy(false); }
  }
  async function enterStudySpace() {
    setBusy(true); setError("");
    try { await onComplete(); }
    catch (cause) { setError(cause?.message || "Your setup is saved, but AcadBud could not open the workspace yet. Please retry."); }
    finally { setBusy(false); }
  }

  const journeyTotal = signupJourney ? 5 : newSignup ? 4 : 3;
  const journeyOffset = signupJourney ? 3 : newSignup ? 2 : 1;
  const stages = [["choose", "Your course", "College, cohort and semester"], ["preferences", "Study preferences", "A routine that fits your time"], ["review", "Review & access", "Check your course and class access"]];
  const stageIndex = step === "complete" ? 3 : stages.findIndex(([key]) => key === step);
  const selectedCollegeName = colleges.find((item) => String(item.id) === collegeId)?.name;
  const existingPending = context?.student_selection?.access_request_status === "pending" && String(context?.student_selection?.cohort_id) === cohortId;
  const canRequest = Boolean(support && support.access_requests_enabled && !supportQuery.error && !supportQuery.isPending);
  async function reloadPreferences() {
    setBusy(true); setError("");
    try {
      const result = await retryPreferences?.();
      if (!result?.data) throw new Error(result?.error?.message || "Saved preferences are still unavailable. Please retry.");
      setStudyDraft({ study_items_per_day: result.data.study_items_per_day, quiz_question_count: result.data.quiz_question_count, reading_size: result.data.reading_size });
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  async function saveStudyPreferences(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (preferencesError) throw new Error("Reload your saved preferences below before continuing.");
      await savePreferences?.(studyDraft);
      setStep("review");
    } catch (cause) { setError(cause.message || "Your study preferences could not be saved."); }
    finally { setBusy(false); }
  }
  function resetCourse(nextCollege = "") { setCollegeId(nextCollege); setCohortId(""); setSemester(""); setRequestAccess(false); }
  const back = (next) => { setError(""); setStep(next); };
  return <main className="setup-shell">
    <header className="entry-header"><a className="entry-brand" href="/home" aria-label="AcadBud"><span className="ab-monogram" aria-hidden="true">a</span><b>AcadBud</b></a><div className="setup-header-account"><span className="setup-header-note"><ShieldCheck size={15} /> {signupJourney || newSignup ? "Account created · Workspace setup" : "Your academic workspace"}</span>{onSignOut && <button type="button" className="fresh-action fresh-action-quiet" onClick={onSignOut} disabled={busy}>Sign out</button>}</div></header>
    <div className="setup-layout">
      <aside className="setup-guide"><span className="fresh-overline">MAKE IT YOUR WORKSPACE</span><h2>A course.<br />A routine.<br />A place to begin.</h2><p>Choose what you study and how you want to work. You can update these details in Settings.</p><ol>{stages.map(([key, label, detail], index) => <li className={index < stageIndex ? "is-complete" : index === stageIndex ? "is-current" : ""} aria-current={index === stageIndex ? "step" : undefined} key={key}><span>{index < stageIndex ? <CheckCircle2 size={18} /> : String(index + 1).padStart(2, "0")}</span><div><b>{label}</b><small>{detail}</small></div></li>)}</ol><div className="setup-access-note"><ShieldCheck size={20} /><p>Choosing a course personalises your catalogue. Private class resources require approved membership.</p></div></aside>
      <section className="setup-stage" ref={stageRef} key={step}>
        <div className="setup-stage-meta"><span>{step === "complete" ? "SETUP COMPLETE" : `STEP ${stageIndex + journeyOffset} OF ${journeyTotal}`}</span><span>{step === "complete" ? "Saved to your account" : "You can change this later"}</span></div>
        {preferencesError && <div className="fresh-message is-error" role="alert"><span>Your saved preferences could not be loaded. Reload them before saving changes.</span><button type="button" className="fresh-action fresh-action-outline" onClick={reloadPreferences} disabled={busy}>Reload preferences</button></div>}
        {step === "choose" && <><div className="setup-stage-heading"><Landmark size={23} /><h1 tabIndex={-1}>Choose your college and course</h1><p>Find the academic context you recognise. If your course is not available, you can explore the public catalogue first.</p></div>
          {visibleError && <div className="fresh-message is-error" role="alert"><span>{visibleError}</span>{lookupError && <button type="button" className="fresh-action fresh-action-outline" onClick={() => { void universitiesQuery.refetch(); void collegesQuery.refetch(); if (collegeId) void cohortsQuery.refetch(); }}>Retry catalogue</button>}</div>}
          <div className="setup-fields"><label className="fresh-field"><span>University <small>Optional</small></span><WorkspaceSelect aria-label="University" value={universityId} disabled={lockedToMembership || universitiesQuery.isPending} onChange={(event) => { setUniversityId(event.target.value); resetCourse(); }}><option value="">All universities</option>{universities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</WorkspaceSelect></label><label className="fresh-field"><span>College <small>Optional</small></span><WorkspaceSelect aria-label="College" value={collegeId} disabled={lockedToMembership || collegesQuery.isPending} onChange={(event) => resetCourse(event.target.value)}><option value="">Choose your college</option>{visibleColleges.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</WorkspaceSelect></label><label className="fresh-field"><span>Course / cohort <small>Optional</small></span><WorkspaceSelect aria-label="Course / cohort" value={cohortId} disabled={!collegeId || lockedToMembership || cohortsQuery.isFetching} onChange={(event) => { setCohortId(event.target.value); setSemester(""); setRequestAccess(false); }}><option value="">{cohortsQuery.isFetching ? "Loading courses…" : "Choose a course and intake"}</option>{cohorts.map((item) => <option key={item.id} value={item.id}>{item.branch} · intake {item.admission_year}</option>)}</WorkspaceSelect>{collegeId && !cohortsQuery.isPending && !cohortsQuery.error && !cohorts.length && <small>No course cohorts are listed yet. You can continue without one.</small>}</label>{semesters.length > 0 && <label className="fresh-field"><span>Current semester <small>Optional</small></span><WorkspaceSelect aria-label="Current semester" value={semester} onChange={(event) => setSemester(event.target.value)}><option value="">Choose a semester</option>{semesters.map((item) => <option key={`${item.semester}-${item.academic_year}`} value={item.semester}>Semester {item.semester} · {item.academic_year}</option>)}</WorkspaceSelect></label>}</div>
          {existingPending && <p className="setup-help"><ShieldCheck size={16} /> Your class-access request is already awaiting review.</p>}{lockedToMembership && <p className="setup-help"><ShieldCheck size={15} /> Your college and cohort follow your approved class membership.</p>}
          <div className="setup-actions"><button className="fresh-action fresh-action-solid" type="button" onClick={preview} disabled={formBusy}>{formBusy ? "Loading your course…" : "Continue to study preferences"}<ArrowRight size={15} /></button><button className="fresh-action fresh-action-quiet" type="button" onClick={skip} disabled={formBusy}>Explore without a class</button></div></>}
        {step === "preferences" && <><div className="setup-stage-heading"><Layers3 size={23} /><h1 tabIndex={-1}>Start with a manageable routine</h1><p>Set useful defaults for your first plan and quiz. These are preferences, not commitments.</p></div>{visibleError && <div className="fresh-message is-error" role="alert">{visibleError}</div>}<form onSubmit={saveStudyPreferences}><div className="setup-fields"><label className="fresh-field"><span>Topics per study day</span><WorkspaceSelect aria-label="Topics per study day" value={studyDraft.study_items_per_day} onChange={(event) => setStudyDraft((value) => ({ ...value, study_items_per_day: Number(event.target.value) }))}>{[1,2,3,4,5,6].map((value) => <option key={value} value={value}>{value} {value === 1 ? "topic" : "topics"} a day</option>)}</WorkspaceSelect><small>Used by the weekly planner. You can choose a different capacity for an exam plan.</small></label><label className="fresh-field"><span>Questions per quiz</span><input type="number" min={1} max={40} required value={studyDraft.quiz_question_count} onChange={(event) => setStudyDraft((value) => ({ ...value, quiz_question_count: event.target.value === "" ? "" : Number(event.target.value) }))} /><small>Available questions still depend on your selected topic and catalogue.</small></label><label className="fresh-field"><span>Comfortable reading size</span><WorkspaceSelect aria-label="Comfortable reading size" value={studyDraft.reading_size} onChange={(event) => setStudyDraft((value) => ({ ...value, reading_size: event.target.value }))}><option value="standard">Standard · 16px</option><option value="large">Large · 18px</option><option value="extra_large">Extra large · 20px</option></WorkspaceSelect></label></div><div className="setup-actions"><button className="fresh-action fresh-action-quiet" type="button" onClick={() => back("choose")} disabled={busy}><ArrowLeft size={15} /> Back</button><button className="fresh-action fresh-action-solid" type="submit" disabled={busy}>{busy ? "Saving preferences…" : "Review my study space"}<ArrowRight size={15} /></button></div></form></>}
        {step === "review" && <><div className="setup-stage-heading"><BookOpen size={23} /><h1 tabIndex={-1}>Review your study space</h1><p>Check your course and decide whether to request access to its private class resources.</p></div><div className="setup-summary"><div><small>College</small><b>{selectedCollegeName || "Public catalogue"}</b></div><div><small>Course</small><b>{selectedCohort ? `${selectedCohort.branch} · ${selectedCohort.admission_year}` : "Explore without a class"}</b></div><div><small>Study routine</small><b>{studyDraft.study_items_per_day} topics per day · {studyDraft.quiz_question_count} questions per quiz</b></div></div>{syllabus?.subjects?.length > 0 ? <details className="setup-syllabus" open><summary>Published syllabus · {syllabus.subjects.length} subjects</summary><div>{syllabus.subjects.map((subject) => <article key={subject.id}><BookOpen size={16} /><div><b>{subject.name}</b><small>{subject.units?.length || 0} units · {(subject.units || []).reduce((total, unit) => total + (unit.topics?.length || 0), 0)} topics</small></div></article>)}</div></details> : <p className="setup-help">No syllabus preview is available for this selection. Available public course material can still be explored from your workspace.</p>}
          {collegeId && <div className="setup-institution-note">{supportQuery.isPending ? <p role="status">Checking institution guidance…</p> : supportQuery.error ? <><p>Institution guidance could not be loaded. New class-access requests are held until it is checked.</p><button type="button" className="fresh-action fresh-action-outline" onClick={() => supportQuery.refetch()}>Retry guidance</button></> : <>{support?.welcome_note && <p>{support.welcome_note}</p>}{support?.support_email && <a href={`mailto:${support.support_email}`}>Contact {support.support_email}</a>}{support?.support_url && <a href={support.support_url} target="_blank" rel="noopener noreferrer">Institution support <ArrowRight size={13} /></a>}{support && !support.access_requests_enabled && <p>This institution is not accepting new class-access requests. Public learning content remains available.</p>}</>}</div>}
          {cohortId && !lockedToMembership && !existingPending && <label className="setup-access-choice"><input type="checkbox" checked={requestAccess} disabled={!canRequest || busy} onChange={(event) => setRequestAccess(event.target.checked)} /><span><b>Request access to this class</b><small>An administrator reviews the request. Selecting a cohort does not grant class access by itself.</small></span></label>}{existingPending && <p className="setup-help"><ShieldCheck size={16} /> Your class-access request is already awaiting review.</p>}{lockedToMembership && <p className="setup-help"><CheckCircle2 size={16} /> Your approved class membership is already linked.</p>}{visibleError && <div className="fresh-message is-error" role="alert">{visibleError}</div>}<div className="setup-actions"><button className="fresh-action fresh-action-quiet" type="button" disabled={busy} onClick={() => back("preferences")}><ArrowLeft size={15} /> Back</button><button className="fresh-action fresh-action-solid" type="button" onClick={finish} disabled={busy}>{busy ? "Saving your setup…" : "Finish setup"}<ArrowRight size={15} /></button></div></>}
        {step === "complete" && <div className="setup-complete"><span className="setup-complete-icon"><CheckCircle2 size={32} /></span><h1 tabIndex={-1}>Your workspace is ready</h1><p>Your course selection and study preferences are saved. Start with your subjects, or build your next study session.</p><div className="setup-summary"><div><small>Your starting point</small><b>{selectedCollegeName || "Public learning catalogue"}</b></div><div><small>Class access</small><b>{(accessRequestSubmitted || existingPending) ? "Request submitted for review" : lockedToMembership ? "Approved membership" : "Public catalogue access"}</b></div></div>{(context?.student_selection?.access_request_status === "pending" || accessRequestSubmitted) && <p className="setup-help">Public learning content remains available while your class-access request is reviewed.</p>}{visibleError && <div className="fresh-message is-error" role="alert">{visibleError}</div>}<button className="fresh-action fresh-action-solid" type="button" onClick={enterStudySpace} disabled={busy}>{busy ? "Opening your space…" : "Go to my study space"}<ArrowRight size={15} /></button></div>}
      </section>
    </div>
    <footer className="entry-footer"><b>AcadBud</b><LegalLinks /><span>Your preferences can be changed in Settings.</span></footer>
  </main>;
}
