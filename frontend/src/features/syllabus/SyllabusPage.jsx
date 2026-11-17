import SubjectSelectionPanel from "./SubjectSelectionPanel.jsx";
import TopicWorkspace from "./TopicWorkspace.jsx";
import { courseTone, percent } from "@/lib/coursePresentation.js";
import { PAGE_LABELS } from "@/app/navigation.js";

import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { PageHeader, Action, Surface, ProgressLine, BlankSlate, StaleDataNotices } from "@/components/workspace/WorkspacePageUI.jsx";

import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, CircleAlert, ListChecks, Search } from "lucide-react";

import { CurriculumActivities, CurriculumReferences } from "@/features/syllabus/CurriculumDetails.jsx";
import FrequencyPanel from "@/features/syllabus/FrequencyPanel.jsx";
import { useSyllabusPage } from "./useSyllabusPage.jsx";
export default function SyllabusPage({workspace:w}) {
const {
  selectedSubjectId,
  syllabus,
  frequency,
  progressError,
  progressStale,
  loadProgress,
  toggleProgress,
  catalogueLoading,
  catalogueError,
  catalogueStale,
  retryCatalogue,
  syllabusLoading,
  syllabusError,
  syllabusStale,
  retrySyllabus,
  frequencyLoading,
  frequencyError,
  frequencyStale,
  retryFrequency,
  setFrequencyYears,
  setPage,
  subjectOptions,
  subjectOptionsLoading,
  subjectOptionsError,
  retrySubjectOptions,
  savingSubjectSelection,
  versionedSyllabus,
  subjects,
  frequencyYears,
  showSubjectManager,
  setShowSubjectManager,
  draftVersionSubjectIds,
  subjectSelectionError,
  setSubjectSelectionError,
  subjectSelectionMessage,
  selectedCreditTotal,
  toggleSubjectOption,
  submitSubjectSelection,
  unitId,
  topicId,
  currentTopicId,
  syllabusView,
  syllabusRoot,
  syllabusDirection,
  enterSyllabusView,
  pendingTopics,
  setPendingTopics,
  subjectTransitionPending,
  selected,
  progressKnown,
  doneIds,
  allTopics,
  activeTopic,
  selectedUnit,
  selectedUnitActivities,
  visibleUnitTopics,
  visibleUnits,
  done,
  p,
  selectedUnitDone,
  selectedUnitProgress,
  chooseSubject,
  chooseTopic,
  chooseUnit,
  navigateTopic,
  subjectQuery,
  setSubjectQuery,
  filteredSubjects,
  topicFilters,
} = useSyllabusPage(w);

return <div ref={syllabusRoot} className="fresh-workspace ab-syllabus" data-workspace="syllabus-studio" data-syllabus-view={syllabusView}>
    <PageHeader page="subjects" title={syllabusView === "subjects" ? PAGE_LABELS.subjects : selected?.name || "Subject syllabus"} description={syllabusView === "subjects" ? "Your semester, organised by subject. Open a course to follow its units and track topic completion." : "Explore the course outline, study a topic, and practise related questions."} actions={<div className="fresh-button-group"><Action variant="outline" onClick={() => { setSubjectSelectionError(""); setShowSubjectManager((current) => !current); }}><ListChecks size={15} />Manage subjects</Action>{syllabusView !== "subjects" && <Action onClick={() => setPage("quiz-lab", { subject_id: selectedSubjectId || null, topic_id: syllabusView === "topic" ? currentTopicId || null : null })}><ListChecks size={15} />{syllabusView === "topic" && currentTopicId ? "Quiz this topic" : "Build a quiz"}</Action>}</div>} />
    <StaleDataNotices items={[{ stale: catalogueStale, label: "subject catalogue", retry: retryCatalogue }, { stale: syllabusStale, label: "selected syllabus", retry: retrySyllabus }, { stale: progressStale, label: "saved progress", retry: loadProgress }, { stale: frequencyStale, label: "paper frequency", retry: retryFrequency }]} />
    {subjectSelectionMessage && <div className="fresh-message is-success" role="status">{subjectSelectionMessage}</div>}
    {showSubjectManager && <SubjectSelectionPanel
  subjectOptions={subjectOptions}
  setShowSubjectManager={setShowSubjectManager}
  subjectOptionsLoading={subjectOptionsLoading}
  subjectOptionsError={subjectOptionsError}
  retrySubjectOptions={retrySubjectOptions}
  draftVersionSubjectIds={draftVersionSubjectIds}
  toggleSubjectOption={toggleSubjectOption}
  savingSubjectSelection={savingSubjectSelection}
  subjectSelectionError={subjectSelectionError}
  selectedCreditTotal={selectedCreditTotal}
  submitSubjectSelection={submitSubjectSelection}
/>}

    {syllabusView === "subjects" ? <>
      <section className="ab-catalogue-toolbar"><div><span className="fresh-overline">{subjectOptions?.semester ? `Semester ${subjectOptions.semester}` : "Current catalogue"}</span><h2>{subjects.length} {subjects.length === 1 ? "subject" : "subjects"}</h2><p>Choose the course you want to work on.</p></div><label className="fresh-search"><Search size={16} /><input type="search" value={subjectQuery} onChange={(event) => setSubjectQuery(event.target.value)} aria-label="Find a subject" placeholder="Find a subject by name or code" /></label></section>
      {catalogueLoading && !subjects.length ? <WorkspaceLoading variant="cards" label="Loading your subjects" /> : catalogueError && !subjects.length ? <BlankSlate icon={CircleAlert} title="Subjects could not be loaded" body="Your subject list is unavailable. Retry the request." action={<Action onClick={() => retryCatalogue()}>Retry catalogue</Action>} /> : filteredSubjects.length ? <div className="ab-subject-library">{filteredSubjects.map((subject) => { const versionSubject = versionedSyllabus?.subjects?.find((item) => String(item.id) === String(subject.id)); const units = versionSubject?.units || (String(selectedSubjectId) === String(subject.id) ? syllabus?.units : null); const topicList = units?.flatMap((unit) => unit.topics || []); const total = topicList?.length; const complete = progressKnown && topicList ? topicList.filter((topic) => doneIds.has(String(topic.id))).length : null; return <button type="button" key={subject.id} className={`ab-subject-card tone-${courseTone(subject)}`} onClick={() => chooseSubject(String(subject.id))}><div className="ab-subject-cover"><span><BookOpen size={30} strokeWidth={1.3} /></span><small>{subject.type === "lab" ? "Practical / lab" : "Theory"}</small></div><div className="ab-subject-card-body"><span className="fresh-overline">{subject.code || "Course"}</span><h2>{subject.name}</h2><p>{units ? `${units.length} units${total != null ? ` · ${total} topics` : ""}` : "Open the published course outline"}{subject.credits != null ? ` · ${subject.credits} credits` : ""}</p>{complete != null && total > 0 && <><ProgressLine value={percent(complete, total)} label={`${subject.name} completion`} /><small>{complete} of {total} topics complete</small></>}<div><b>Explore subject</b><ArrowRight size={16} /></div></div></button>; })}</div> : <Surface><BlankSlate icon={subjectQuery ? Search : BookOpen} title={subjectQuery ? "No matching subjects" : "Your subject list is empty"} body={subjectQuery ? "Try a different subject name or code." : "Choose your current subjects from the semester catalogue."} action={<Action variant="outline" onClick={() => subjectQuery ? setSubjectQuery("") : setShowSubjectManager(true)}>{subjectQuery ? "Clear search" : "Choose subjects"}</Action>} /></Surface>}
    </> : <>
      <nav className="ab-syllabus-breadcrumb" aria-label="Course navigation"><button type="button" onClick={() => enterSyllabusView("subjects", "back")}><ArrowLeft size={14} />Syllabus</button><ChevronRight size={14} /><button type="button" onClick={() => enterSyllabusView("subject", "back")} aria-current={syllabusView === "subject" ? "page" : undefined}>{selected?.name || "Subject"}</button>{syllabusView !== "subject" && <><ChevronRight size={14} /><button type="button" onClick={() => enterSyllabusView("unit", "back")} aria-current={syllabusView === "unit" ? "page" : undefined}>Unit {selectedUnit?.number || ""}</button></>}{syllabusView === "topic" && <><ChevronRight size={14} /><span aria-current="page">Topic</span></>}</nav>
      {subjectTransitionPending || (syllabusLoading && !syllabus) ? <WorkspaceLoading variant="syllabus" label="Loading the course syllabus" /> : syllabusError && !syllabus ? <BlankSlate icon={CircleAlert} title="Syllabus unavailable" body="The course outline could not be loaded." action={<Action onClick={() => retrySyllabus()}>Retry syllabus</Action>} /> : !syllabus || !selected ? <BlankSlate icon={BookOpen} title="No syllabus available" body="Choose a subject with a published course outline." action={<Action onClick={() => enterSyllabusView("subjects", "back")}>Syllabus</Action>} /> : <>
        {progressError && <div className="fresh-message is-error" role="alert">Your syllabus is available, but saved completion could not be confirmed.<Action variant="quiet" onClick={() => loadProgress()}>Retry progress</Action></div>}
        <div className="ab-course-workspace"><aside className="ab-course-outline"><div><span className="fresh-overline">Course outline</span><h2>{selected.code || selected.name}</h2><p>{syllabus.units?.length || 0} units · {allTopics.length} theory topics{syllabus.lab_activities?.length ? ` · ${syllabus.lab_activities.length} practical activities` : ""}</p></div><button type="button" className={syllabusView === "subject" ? "is-active" : ""} onClick={() => enterSyllabusView("subject", "back")}><BookOpen size={15} /><span>Subject overview</span></button>{(syllabus.units || []).map((unit) => <button type="button" key={unit.id} className={syllabusView !== "subject" && String(unit.id) === String(unitId) ? "is-active" : ""} onClick={() => chooseUnit(unit.id)}><small>{String(unit.number).padStart(2, "0")}</small><span>{unit.title}</span><ChevronRight size={13} /></button>)}<div className="ab-outline-progress"><span>{p == null ? "Completion unavailable" : `${p}% of subject complete`}</span>{p != null && <ProgressLine value={p} />}</div></aside>
        <div className="ab-course-main" key={`${syllabusView}-${unitId}-${topicId}`} data-direction={syllabusDirection}>
          {syllabusView === "subject" && <><section className="ab-course-intro"><div><span className="fresh-overline">{selected.code || "Course overview"}</span><h2>{selected.name}</h2><p>{selected.credits != null ? `${selected.credits} credits · ` : ""}{syllabus.units?.length || 0} units · {allTopics.length} theory topics{syllabus.lab_activities?.length ? ` / ${syllabus.lab_activities.length} practical activities` : ""}</p><div className="fresh-button-group"><Action onClick={() => { const next = allTopics.find((topic) => !doneIds.has(String(topic.id))) || allTopics[0]; if (next) navigateTopic(next); else { const heading = syllabusRoot.current?.querySelector(".ab-curriculum-activities h2"); heading?.setAttribute("tabindex", "-1"); heading?.focus(); } }} disabled={!allTopics.length && !syllabus.lab_activities?.length}>{!allTopics.length && syllabus.lab_activities?.length ? "Explore activities" : done ? "Continue studying" : "Start studying"}<ArrowRight size={15} /></Action><Action variant="outline" onClick={() => setPage("papers", { subject_id: selectedSubjectId })}>Practise questions</Action><Action variant="quiet" onClick={() => setPage("quiz-lab", { subject_id: selectedSubjectId })}>Build a quiz</Action></div></div><div className="ab-course-score"><strong>{!allTopics.length && syllabus.lab_activities?.length ? "Practical course" : p == null ? "Not confirmed" : `${p}%`}</strong><span>{done == null ? "Progress unavailable" : allTopics.length ? `${done} of ${allTopics.length} topics complete` : syllabus.lab_activities?.length ? "Explore the activities below" : "No topics available to measure progress"}</span>{p != null && <ProgressLine value={p} label={`${selected.name} syllabus coverage`} />}</div></section>{topicFilters}<div className="ab-unit-grid">{visibleUnits.map((unit) => { const count = unit.topics?.length || 0; const activityCount = (syllabus.lab_activities || []).filter((activity) => String(activity.unit_number) === String(unit.catalogue?.unit_number ?? unit.number)).length; const completed = progressKnown ? (unit.topics || []).filter((topic) => doneIds.has(String(topic.id))).length : null; return <button type="button" className="ab-unit-card" key={unit.id} onClick={() => chooseUnit(unit.id)}><span>Unit {String(unit.number).padStart(2, "0")}</span><h3>{unit.title}</h3><p>{count ? `${count} topics` : activityCount ? `${activityCount} practical activities` : "No topics listed"}{count > 0 && completed != null ? ` · ${completed} complete` : ""}</p>{completed != null && count > 0 && <ProgressLine value={percent(completed, count)} label={`${unit.title} completion`} />}<div>Open unit <ArrowRight size={14} /></div></button>; })}</div>{!visibleUnits.length && <BlankSlate icon={Search} title="No matching units" body="Change the topic search or completion filter." />}{allTopics.length > 0 && <FrequencyPanel topics={allTopics} frequency={frequency} loading={frequencyLoading} error={frequencyError} years={frequencyYears} onYearsChange={setFrequencyYears} onRetry={retryFrequency} />}<CurriculumActivities activities={syllabus.lab_activities} /><CurriculumReferences syllabus={syllabus} /></>}
          {syllabusView === "unit" && selectedUnit && <><section className="ab-unit-intro"><span className="fresh-overline">Unit {String(selectedUnit.number).padStart(2, "0")} / {selected.code || selected.name}</span><h2>{selectedUnit.title}</h2><p>{selectedUnitActivities.length && !selectedUnit.topics?.length ? `${selectedUnitActivities.length} practical activities` : selectedUnitDone == null ? "Progress unavailable" : `${selectedUnitDone} of ${selectedUnit.topics?.length || 0} topics complete`}</p>{selectedUnitProgress != null && <ProgressLine value={selectedUnitProgress} />}<Action variant="quiet" onClick={() => setPage("papers", { subject_id: selectedSubjectId })}>Practise subject questions <ArrowRight size={14} /></Action></section>{topicFilters}<div className="ab-topic-rows">{visibleUnitTopics.map((topic, index) => { const complete = doneIds.has(String(topic.id)); const row = frequency?.topics?.find((entry) => String(entry.topic_id) === String(topic.id)); return <button type="button" key={topic.id} onClick={() => chooseTopic(topic.id)}><span className={`ab-topic-state${complete ? " is-complete" : ""}`}>{complete ? <Check size={15} /> : String(index + 1).padStart(2, "0")}</span><span><b>{topic.name}</b><small>{topic.code || "Syllabus topic"}{complete ? " · Completed" : ""}</small></span><small>{row?.frequency_available ? `${row.papers_with_topic} verified papers` : ""}</small><ArrowRight size={15} /></button>; })}</div><CurriculumActivities activities={selectedUnitActivities} />{!visibleUnitTopics.length && !selectedUnitActivities.length && <BlankSlate icon={Search} title="No matching topics" body="Change the search or completion filter." />}</>}
        {syllabusView === "topic" && (activeTopic ? <TopicWorkspace
  activeTopic={activeTopic}
  progressKnown={progressKnown}
  doneIds={doneIds}
  selected={selected}
  frequency={frequency}
  pendingTopics={pendingTopics}
  setPendingTopics={setPendingTopics}
  toggleProgress={toggleProgress}
  setPage={setPage}
  selectedSubjectId={selectedSubjectId}
  w={w}
  allTopics={allTopics}
  navigateTopic={navigateTopic}
/> : <WorkspaceLoading variant="reading" label="Loading topic" />)}

        </div></div>
      </>}
    </>}
  </div>;
}
