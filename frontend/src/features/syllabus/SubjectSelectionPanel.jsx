import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { Action, Eyebrow, BlankSlate } from "@/components/workspace/WorkspacePageUI.jsx";
import { BookOpen, CircleAlert, RefreshCw } from "lucide-react";

export default function SubjectSelectionPanel({
  subjectOptions,
  setShowSubjectManager,
  subjectOptionsLoading,
  subjectOptionsError,
  retrySubjectOptions,
  draftVersionSubjectIds,
  toggleSubjectOption,
  savingSubjectSelection,
  subjectSelectionError,
  selectedCreditTotal,
  submitSubjectSelection,
}) {
return <section className="fresh-subject-manager" aria-labelledby="fresh-subject-manager-title">
      <div className="fresh-subject-manager-heading"><div><Eyebrow>YOUR SEMESTER · {subjectOptions?.semester ? `SEMESTER ${subjectOptions.semester}` : "SUBJECTS"}</Eyebrow><h2 id="fresh-subject-manager-title">Choose the subjects you study</h2><p>Select every subject present in your current timetable. You can change this list later without losing saved progress.</p></div><button type="button" className="fresh-subject-manager-close" onClick={() => setShowSubjectManager(false)} aria-label="Close subject selection">×</button></div>
      {subjectOptionsLoading ? <WorkspaceLoading label="Loading your semester's subject list" compact />
        : subjectOptionsError ? <BlankSlate icon={CircleAlert} title="Subject options unavailable" body="AcadBud could not load the published subject list for your current semester." action={<Action variant="outline" onClick={() => { void retrySubjectOptions().catch(() => {}); }}>Retry subject list <RefreshCw size={14} /></Action>} />
          : subjectOptions?.subjects?.length ? <>
            <div className="fresh-subject-option-list">{subjectOptions.subjects.map((subject) => {
              const checked = draftVersionSubjectIds.includes(String(subject.version_subject_id));
              return <label className={`fresh-subject-option${checked ? " is-selected" : ""}`} key={subject.version_subject_id}>
                <input type="checkbox" checked={checked} onChange={(event) => toggleSubjectOption(subject.version_subject_id, event.target.checked)} disabled={!subjectOptions.can_select || savingSubjectSelection || (subject.blocked_by_previous_choice && !checked)} />
                <span className="fresh-subject-option-copy"><b>{subject.name}</b><small>{subject.code} · {subject.type === "lab" ? "Practical / lab" : "Theory"} · {subject.credits} credits{subject.blocked_by_previous_choice ? " · Already taken in the previous semester; choose its alternative" : subject.choice_group && subject.semester === 1 ? " · Choose one option; the other is taken in Semester II" : subject.choice_group ? " · Complementary Semester I option" : ""}</small></span>
                <span className="fresh-subject-option-check" aria-hidden="true">{checked ? "✓" : "+"}</span>
              </label>;
            })}</div>
            {!subjectOptions.can_select && <p className="fresh-muted-note">Your class membership must be approved before you can save subject selections.</p>}
            {subjectSelectionError && <p className="fresh-inline-error" role="alert">{subjectSelectionError}</p>}
            <div className="fresh-subject-manager-footer"><span>{draftVersionSubjectIds.length} selected · {selectedCreditTotal} credits · {subjectOptions.academic_year}</span><div><Action variant="quiet" onClick={() => setShowSubjectManager(false)}>Cancel</Action><Action onClick={submitSubjectSelection} disabled={!subjectOptions.can_select || !draftVersionSubjectIds.length || savingSubjectSelection}>{savingSubjectSelection ? "Saving subjects…" : "Save my subjects"}</Action></div></div>
          </> : <BlankSlate icon={BookOpen} title="No published subjects for this semester" body="Ask your college administrator to add and publish the semester's subject list." />}
    </section>;
}
