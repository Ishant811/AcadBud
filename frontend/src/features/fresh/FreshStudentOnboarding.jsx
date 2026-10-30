import { Fragment, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Landmark,
  Layers3,
  ShieldCheck,
} from "lucide-react";

/** A new first-run workspace; data access and permission semantics remain API-owned. */
export default function FreshStudentOnboarding({ onboardingApi, context, onComplete, signupJourney = false, newSignup = false }) {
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

  const universitiesQuery = useQuery({ queryKey: ["onboarding", "universities"], queryFn: onboardingApi.listUniversities, staleTime: 5 * 60_000 });
  const collegesQuery = useQuery({ queryKey: ["onboarding", "colleges"], queryFn: onboardingApi.listColleges, staleTime: 5 * 60_000 });
  const cohortsQuery = useQuery({ queryKey: ["onboarding", "cohorts", collegeId], queryFn: () => onboardingApi.listCohorts(collegeId), enabled: Boolean(collegeId), staleTime: 60_000 });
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
        setStep("review");
        return;
      }
      try { setSyllabus(await onboardingApi.previewSyllabus(cohortId)); }
      catch (cause) {
        if (/No syllabus version is selected|Syllabus not found/i.test(cause.message)) setSyllabus(null);
        else throw cause;
      }
      setStep("review");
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
      setUniversityId(""); setCollegeId(""); setCohortId(""); setSemester("");
      await onboardingApi.saveStudyProfile({ university_id: null, college_id: null, cohort_id: null, semester: null, setup_complete: false });
      setSyllabus(null);
      setRequestAccess(false);
      setStep("review");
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

  const journeyStepTotal = signupJourney ? 4 : newSignup ? 3 : 2;
  const stepNumber = signupJourney ? (step === "choose" ? 3 : 4) : newSignup ? (step === "choose" ? 2 : 3) : (step === "choose" ? 1 : 2);
  const progressSteps = Array.from({ length: journeyStepTotal }, (_, index) => index + 1);

  return (
    <main className="fresh-onboarding-frame">
      <aside className="fresh-onboarding-rail">
        <a className="fresh-entry-brand" href="/home" aria-label="AcadBud"><span className="fresh-entry-mark"><GraduationCap size={22} /></span><span>acadbud<span>.</span></span></a>
        <div className="fresh-onboarding-rail-copy"><span className="fresh-overline">YOUR NEXT CHAPTER</span><h1>Build a study space that <em>fits you.</em></h1><p>Start with the academic context you recognize. Your class access and private information remain permission-controlled.</p></div>
        <div className="fresh-onboarding-rail-notes"><div><Landmark size={17} /><span><b>Your institution</b><small>Choose a college and course cohort.</small></span></div><div><Layers3 size={17} /><span><b>Your curriculum</b><small>Preview the published syllabus where available.</small></span></div><div><ShieldCheck size={17} /><span><b>Your access</b><small>A selection never grants private class access by itself.</small></span></div></div>
        <footer>Study Nook · AcadBud</footer>
      </aside>
      <section className="fresh-onboarding-main">
        {step !== "complete" ? <header className="fresh-onboarding-top"><span className="fresh-overline">{signupJourney ? (step === "choose" ? "STEP 3 OF 4 · ACADEMIC SETUP" : "STEP 4 OF 4 · REVIEW YOUR SPACE") : newSignup ? (step === "choose" ? "STEP 2 OF 3 · ACADEMIC SETUP" : "STEP 3 OF 3 · REVIEW YOUR SPACE") : (step === "choose" ? "STEP 1 OF 2 · ACADEMIC SETUP" : "STEP 2 OF 2 · REVIEW YOUR SPACE")}</span><div className="fresh-onboarding-step" aria-label={`Onboarding step ${stepNumber} of ${journeyStepTotal}`}>{progressSteps.map((item, index) => <Fragment key={item}><span className={item < stepNumber ? "complete" : item === stepNumber ? "active" : ""}>{item < stepNumber ? <CheckCircle2 size={13} /> : String(item).padStart(2, "0")}</span>{index < journeyStepTotal - 1 && <i />}</Fragment>)}</div></header> : <header className="fresh-onboarding-top"><span className="fresh-overline">YOUR STUDY SPACE IS READY</span><span className="fresh-onboarding-complete-label"><CheckCircle2 size={15} /> SETUP SAVED</span></header>}
        {step === "choose" ? <div className="fresh-onboarding-body">
          <div className="fresh-onboarding-intro"><span className="fresh-onboarding-symbol"><Landmark size={20} /></span><h2>Where are you <em>studying?</em></h2><p>Choose the closest match to personalize your catalogue. You can continue without selecting a class and update this later.</p></div>
          {visibleError && <div className="fresh-message is-error" role="alert">{visibleError}{lookupError && <button type="button" className="fresh-action fresh-action-quiet" onClick={() => { void universitiesQuery.refetch(); void collegesQuery.refetch(); if (collegeId) void cohortsQuery.refetch(); }} disabled={formBusy}>Retry academic catalogue</button>}</div>}
          <div className="fresh-onboarding-fields">
            <label className="fresh-field"><span>University <small>OPTIONAL</small></span><select value={universityId} disabled={lockedToMembership} onChange={(event) => { setUniversityId(event.target.value); setCollegeId(""); setCohortId(""); setSemester(""); }}><option value="">Choose university or skip</option>{universities.map((item) => <option key={item.id} value={item.id}>{item.name}{item.country ? ` · ${item.country}` : ""}</option>)}</select></label>
            <label className="fresh-field"><span>College <small>OPTIONAL</small></span><select value={collegeId} disabled={lockedToMembership} onChange={(event) => { setCollegeId(event.target.value); setCohortId(""); setSemester(""); }}><option value="">Choose college or skip</option>{visibleColleges.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="fresh-field"><span>Course / cohort <small>OPTIONAL</small></span><select value={cohortId} disabled={!collegeId || lockedToMembership} onChange={(event) => { setCohortId(event.target.value); setSemester(""); }}><option value="">Choose a cohort</option>{cohorts.map((item) => <option key={item.id} value={item.id}>{item.branch} · intake {item.admission_year}</option>)}</select></label>
            {semesters.length > 0 && <label className="fresh-field"><span>Current semester <small>OPTIONAL</small></span><select value={semester} onChange={(event) => setSemester(event.target.value)}><option value="">Choose semester</option>{semesters.map((item) => <option key={`${item.semester}-${item.academic_year}`} value={item.semester}>Semester {item.semester} · {item.academic_year}</option>)}</select></label>}
          </div>
          <div className="fresh-onboarding-privacy"><ShieldCheck size={17} /><p>Class selection personalizes your catalogue. It does <b>not</b> grant access to private deadlines, announcements or class workspaces.</p></div>
          <div className="fresh-onboarding-actions"><button className="fresh-action fresh-action-solid" type="button" onClick={preview} disabled={formBusy}>{formBusy ? "Loading…" : "Review my study space"}<ArrowRight size={16} /></button><button className="fresh-action fresh-action-quiet" type="button" onClick={skip} disabled={formBusy}>Explore without a class</button></div>
        </div> : step === "review" ? <div className="fresh-onboarding-body">
          <button className="fresh-entry-back" type="button" onClick={() => setStep("choose")}><ArrowLeft size={15} /> Change selection</button>
          <div className="fresh-onboarding-intro"><span className="fresh-onboarding-symbol"><BookOpen size={20} /></span><h2>{syllabus?.syllabus_version?.title || "Your study outline"}</h2><p>This published syllabus preview is read-only. Your progress and study plan remain personal to you.</p></div>
          {visibleError && <div className="fresh-message is-error" role="alert">{visibleError}</div>}
          <div className="fresh-onboarding-syllabus-list">{(syllabus?.subjects || []).map((subject) => <article key={subject.id}><span><BookOpen size={17} /></span><div><b>{subject.name}</b><small>{subject.units?.length || 0} units · {(subject.units || []).reduce((total, unit) => total + (unit.topics?.length || 0), 0)} topics</small></div><ArrowRight size={15} /></article>)}{!syllabus?.subjects?.length && <div className="fresh-onboarding-no-syllabus"><BookOpen size={19} /><p>No published syllabus is linked to this cohort yet. You can continue to the general catalogue{!lockedToMembership ? " and request class access" : ""}.</p></div>}</div>
          {cohortId && !lockedToMembership && context?.student_selection?.access_request_status !== "pending" && <label className="fresh-onboarding-access-request"><input type="checkbox" checked={requestAccess} onChange={(event) => setRequestAccess(event.target.checked)} /><span><b>Request class workspace access</b><small>An administrator can review access to class announcements and shared deadlines. Public learning access remains available either way.</small></span></label>}
          {context?.student_selection?.access_request_status === "pending" && <p className="fresh-onboarding-pending"><CheckCircle2 size={16} /> Your class workspace access request is awaiting review.</p>}
          <div className="fresh-onboarding-actions"><button className="fresh-action fresh-action-solid" type="button" onClick={finish} disabled={busy}>{busy ? "Saving setup…" : "Finish setup"}<ArrowRight size={16} /></button><button className="fresh-action fresh-action-quiet" type="button" onClick={() => setStep("choose")} disabled={busy}>Back</button></div>
        </div> : <div className="fresh-onboarding-body fresh-onboarding-complete">
          <span className="fresh-onboarding-complete-mark"><CheckCircle2 size={28} /></span>
          <span className="fresh-overline">A FRESH START</span>
          <h2>You're <em>all set.</em></h2>
          <p>Your study setup has been saved. You can revisit your academic preferences later in Settings.</p>
          <div className="fresh-onboarding-complete-summary">
            <div><Landmark size={17} /><span><b>{collegeId ? colleges.find((item) => String(item.id) === collegeId)?.name || "Selected college" : "General study space"}</b><small>{cohortId && selectedCohort ? `${selectedCohort.branch} · intake ${selectedCohort.admission_year}` : "No class selected"}</small></span></div>
            <div><BookOpen size={17} /><span><b>{syllabus?.syllabus_version?.title || "Syllabus preview"}</b><small>{syllabus?.subjects?.length ? `${syllabus.subjects.length} subjects available in the preview` : "You can explore available academic content from your workspace"}</small></span></div>
          </div>
          {accessRequestSubmitted && <p className="fresh-onboarding-pending"><CheckCircle2 size={16} /> Your class workspace access request was submitted for review.</p>}
          {(context?.student_selection?.access_request_status === "pending" || accessRequestSubmitted) && <p className="fresh-onboarding-complete-note">Public learning content remains available while any class-access request is reviewed.</p>}
          {visibleError && <div className="fresh-message is-error" role="alert">{visibleError}<button type="button" className="fresh-action fresh-action-quiet" onClick={enterStudySpace} disabled={busy}>Retry opening workspace</button></div>}
          <div className="fresh-onboarding-actions"><button className="fresh-action fresh-action-solid" type="button" onClick={enterStudySpace} disabled={busy}>{busy ? "Opening your space…" : "Go to my study space"}<ArrowRight size={16} /></button></div>
        </div>}
      </section>
    </main>
  );
}
