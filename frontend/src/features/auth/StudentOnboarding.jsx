import Select from "@/components/ui/Select.jsx";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BookOpen, GraduationCap } from "lucide-react";

export function StudentOnboarding({ onboardingApi, context, onComplete }) {
  const [universityId, setUniversityId] = useState("");
  const [collegeId, setCollegeId] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [semester, setSemester] = useState("");
  const [syllabus, setSyllabus] = useState(null);
  const [step, setStep] = useState("choose");
  const [requestAccess, setRequestAccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const universitiesQuery = useQuery({
    queryKey: ["onboarding", "universities"],
    queryFn: onboardingApi.listUniversities,
    staleTime: 5 * 60_000,
  });
  const collegesQuery = useQuery({
    queryKey: ["onboarding", "colleges"],
    queryFn: onboardingApi.listColleges,
    staleTime: 5 * 60_000,
  });
  const cohortsQuery = useQuery({
    queryKey: ["onboarding", "cohorts", collegeId],
    queryFn: () => onboardingApi.listCohorts(collegeId),
    enabled: Boolean(collegeId),
    staleTime: 60_000,
  });
  const universities = universitiesQuery.data ?? [];
  const colleges = collegesQuery.data ?? [];
  const cohorts = cohortsQuery.data ?? [];
  const lookupError =
    universitiesQuery.error || collegesQuery.error || cohortsQuery.error;
  const visibleError = lookupError?.message || error;
  const formBusy =
    busy ||
    universitiesQuery.isLoading ||
    collegesQuery.isLoading ||
    cohortsQuery.isLoading;

  useEffect(() => {
    const selected = context?.classes?.[0] || context?.student_selection;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setUniversityId(
        selected?.university_id ? String(selected.university_id) : "",
      );
      setCollegeId(selected?.college_id ? String(selected.college_id) : "");
      setCohortId(selected?.cohort_id ? String(selected.cohort_id) : "");
      setSemester(selected?.semester ? String(selected.semester) : "");
    });
    return () => {
      active = false;
    };
  }, [context?.student_selection, context?.classes]);

  const visibleColleges = colleges.filter(
    (college) =>
      !universityId ||
      !college.university_id ||
      String(college.university_id) === universityId,
  );
  const selectedCohort = cohorts.find((item) => String(item.id) === cohortId);
  const semesters = selectedCohort?.active_semesters || [];
  const lockedToMembership = (context?.classes || []).some(
    (item) => String(item.cohort_id) === cohortId,
  );

  async function saveProfile(setupComplete) {
    return onboardingApi.saveStudyProfile({
      university_id: universityId ? Number(universityId) : null,
      college_id: collegeId ? Number(collegeId) : null,
      cohort_id: cohortId ? Number(cohortId) : null,
      semester: semester ? Number(semester) : null,
      setup_complete: setupComplete,
    });
  }

  async function reviewSyllabus() {
    setBusy(true);
    setError("");
    try {
      if (!collegeId || !cohortId) {
        await saveProfile(true);
        await onComplete();
        return;
      }
      await saveProfile(false);
      try {
        const data = await onboardingApi.previewSyllabus(cohortId);
        setSyllabus(data);
      } catch (e) {
        if (
          !/No syllabus version is selected|Syllabus not found/i.test(e.message)
        )
          throw e;
        setSyllabus(null);
      }
      setStep("review");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function finishSetup() {
    setBusy(true);
    setError("");
    try {
      await saveProfile(true);
      if (requestAccess && cohortId) await onboardingApi.requestCohortAccess();
      await onComplete();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function skipForNow() {
    setBusy(true);
    setError("");
    try {
      await saveProfile(true);
      await onComplete();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="student-onboarding-screen">
      <section className="student-onboarding-card panel">
        <div className="student-onboarding-brand">
          <span className="auth-brand-mark">
            <GraduationCap size={20} />
          </span>
          <b>AcadBud</b>
        </div>
        {step === "choose" ? (
          <>
            <span className="auth-kicker">SET UP YOUR STUDY SPACE</span>
            <h1>Find your syllabus.</h1>
            <p className="muted">
              Choose your college and cohort to see its published syllabus and
              available past papers. You can explore before class access is
              approved.
            </p>
            {visibleError && (
              <div className="alert alert-error" role="alert">
                {visibleError}
              </div>
            )}
            <div className="student-onboarding-fields">
              <label className="field-label">
                University <span className="optional-label">Optional</span>
                <Select
                  value={universityId}
                  disabled={lockedToMembership}
                  onChange={(event) => {
                    setUniversityId(event.target.value);
                    setCollegeId("");
                    setCohortId("");
                    setSemester("");
                  }}
                >
                  <option value="">Choose university or skip</option>
                  {universities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {item.country ? ` · ${item.country}` : ""}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field-label">
                College <span className="optional-label">Optional</span>
                <Select
                  value={collegeId}
                  disabled={lockedToMembership}
                  onChange={(event) => {
                    setCollegeId(event.target.value);
                    setCohortId("");
                    setSemester("");
                  }}
                >
                  <option value="">Choose college or skip</option>
                  {visibleColleges.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field-label">
                Course / cohort <span className="optional-label">Optional</span>
                <Select
                  value={cohortId}
                  disabled={!collegeId || lockedToMembership}
                  onChange={(event) => {
                    setCohortId(event.target.value);
                    setSemester("");
                  }}
                >
                  <option value="">Choose a cohort</option>
                  {cohorts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.branch} · intake {item.admission_year}
                    </option>
                  ))}
                </Select>
              </label>
              {semesters.length > 0 && (
                <label className="field-label">
                  Current semester{" "}
                  <span className="optional-label">Optional</span>
                  <Select
                    value={semester}
                    onChange={(event) => setSemester(event.target.value)}
                  >
                    <option value="">Choose semester</option>
                    {semesters.map((item) => (
                      <option
                        key={`${item.semester}-${item.academic_year}`}
                        value={item.semester}
                      >
                        Semester {item.semester} · {item.academic_year}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
            </div>
            <p className="form-hint">
              Class selection is only used to personalize your catalogue. It
              does not grant access to private class announcements or deadlines.
            </p>
            <div className="student-onboarding-actions">
              <button
                type="button"
                className="btn btn-primary full-width"
                disabled={formBusy || Boolean(lookupError)}
                onClick={reviewSyllabus}
              >
                {formBusy ? "Loading your syllabus…" : "Continue"}
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                className="onboarding-skip"
                disabled={formBusy}
                onClick={skipForNow}
              >
                {cohortId
                  ? "Skip preview and explore"
                  : "Explore without selecting a class"}
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              className="onboarding-back"
              onClick={() => setStep("choose")}
            >
              <ArrowLeft size={16} /> Change selection
            </button>
            <span className="auth-kicker">SYLLABUS PREVIEW</span>
            <h1>{syllabus?.syllabus_version?.title || "Your study outline"}</h1>
            <p className="muted">
              This published syllabus is read-only. Your progress and study plan
              remain personal to you.
            </p>
            {visibleError && (
              <div className="alert alert-error" role="alert">
                {visibleError}
              </div>
            )}
            <div className="student-onboarding-syllabus">
              {(syllabus?.subjects || []).map((subject) => (
                <div className="student-onboarding-subject" key={subject.id}>
                  <BookOpen size={17} />
                  <span>
                    <b>{subject.name}</b>
                    <small>
                      {subject.units?.length || 0} units ·{" "}
                      {(subject.units || []).reduce(
                        (total, unit) => total + (unit.topics?.length || 0),
                        0,
                      )}{" "}
                      topics
                    </small>
                  </span>
                </div>
              ))}
              {!syllabus?.subjects?.length && (
                <p className="form-hint">
                  No published syllabus is linked to this cohort yet. You can
                  still use the general catalogue
                  {!lockedToMembership && " and request class access"}.
                </p>
              )}
            </div>
            {cohortId &&
              !lockedToMembership &&
              context?.student_selection?.access_request_status !==
                "pending" && (
                <label className="student-onboarding-request">
                  <input
                    type="checkbox"
                    checked={requestAccess}
                    onChange={(event) => setRequestAccess(event.target.checked)}
                  />
                  <span>
                    <b>Request class workspace access</b>
                    <small>
                      An administrator can approve access to class announcements
                      and shared deadlines. Your public learning access is
                      available either way.
                    </small>
                  </span>
                </label>
              )}
            {context?.student_selection?.access_request_status ===
              "pending" && (
              <p className="inline-info">
                Your class workspace access request is awaiting review.
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary full-width student-onboarding-finish"
              disabled={busy}
              onClick={finishSetup}
            >
              {busy ? "Setting up…" : "Looks right — go to my study space"}
              <ArrowRight size={17} />
            </button>
          </>
        )}
      </section>
    </main>
  );
}
