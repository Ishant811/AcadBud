import { percent } from "@/lib/coursePresentation.js";

import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Search } from "lucide-react";

import { topicsOf } from "@/features/syllabus/syllabusTopics.js";

export function useSyllabusPage(w) {

const { subjectId: routeSubjectId } = useParams();
const {
    subjects = [], selectedSubjectId, setSelectedSubjectId, selectedTopicId: routeTopicId, setSelectedTopicId, syllabus, frequency,
    progress = [], progressLoading, progressError, progressStale, loadProgress,
    toggleProgress, catalogueLoading, catalogueError, catalogueStale, retryCatalogue,
    syllabusLoading, syllabusError, syllabusStale, retrySyllabus, frequencyLoading, frequencyError, frequencyStale,
    retryFrequency, frequencyYears = 5, setFrequencyYears, setPage,
    subjectOptions, subjectOptionsLoading, subjectOptionsError, retrySubjectOptions,
    saveSubjectSelection, savingSubjectSelection, versionedSyllabus,
  } = w;
const [showSubjectManager, setShowSubjectManager] = useState(false);
const [draftVersionSubjectIds, setDraftVersionSubjectIds] = useState([]);
const [subjectSelectionError, setSubjectSelectionError] = useState("");
const [subjectSelectionMessage, setSubjectSelectionMessage] = useState("");
const optionSelectionKey = (subjectOptions?.selected_version_subject_ids || []).join(",");
const selectedCreditTotal = (subjectOptions?.subjects || [])
    .filter((option) => draftVersionSubjectIds.includes(String(option.version_subject_id)))
    .reduce((total, option) => total + Number(option.credits || 0), 0);
useEffect(() => {
    setDraftVersionSubjectIds((subjectOptions?.selected_version_subject_ids || []).map(String));
  }, [subjectOptions?.semester_offering_id, optionSelectionKey]);
useEffect(() => {
    if (versionedSyllabus?.selection_required && !subjects.length) setShowSubjectManager(true);
  }, [versionedSyllabus?.selection_required, subjects.length]);
const toggleSubjectOption = (id, checked) => {
    const option = subjectOptions?.subjects?.find((item) => String(item.version_subject_id) === String(id));
    if (checked && option?.blocked_by_previous_choice) return;
    setDraftVersionSubjectIds((current) => {
      if (!checked) return current.filter((value) => value !== String(id));
      const withoutAlternative = option?.choice_group
        ? current.filter((value) => {
            const existing = subjectOptions?.subjects?.find((item) => String(item.version_subject_id) === value);
            return existing?.choice_group !== option.choice_group;
          })
        : current;
      return [...new Set([...withoutAlternative, String(id)])];
    });
    setSubjectSelectionError("");
    setSubjectSelectionMessage("");
  };
const submitSubjectSelection = async () => {
    setSubjectSelectionError("");
    setSubjectSelectionMessage("");
    try {
      await saveSubjectSelection(draftVersionSubjectIds.map(Number));
      setShowSubjectManager(false);
      setSubjectSelectionMessage("Your subject list has been updated.");
    } catch (error) {
      setSubjectSelectionError(error?.message || "Your subject selection could not be saved.");
    }
  };
const [unitId, setUnitId] = useState("");
const [topicId, setTopicId] = useState(() => String(routeTopicId || ""));
const currentTopicId = topicId || routeTopicId || "";
const [syllabusView, setSyllabusView] = useState(() => routeTopicId ? "topic" : routeSubjectId ? "subject" : "subjects");
const syllabusRoot = useRef(null);
const focusPending = useRef(false);
const [syllabusDirection, setSyllabusDirection] = useState("forward");
const enterSyllabusView = (view, direction = "forward") => {
    focusPending.current = true;
    setSyllabusDirection(direction);
    setSyllabusView(view);
  };
const [query, setQuery] = useState("");
const [filter, setFilter] = useState("all");
const [pendingTopics, setPendingTopics] = useState({});
const [subjectTransitionPending, setSubjectTransitionPending] = useState(false);
useEffect(() => {
    if (!focusPending.current || syllabusLoading || subjectTransitionPending) return;
    const heading = syllabusRoot.current?.querySelector(".ab-course-intro h2, .ab-unit-intro h2, .fresh-topic-workbench h2") || syllabusRoot.current?.querySelector("h1");
    if (!heading) return;
    heading.setAttribute("tabindex", "-1");
    heading.focus();
    focusPending.current = false;
  }, [syllabusView, syllabusLoading, subjectTransitionPending, unitId, topicId]);
const selected = subjects.find((s) => String(s.id) === String(selectedSubjectId));
const progressKnown = !progressLoading && !progressError && !progressStale;
const doneIds = new Set(progressKnown ? progress.filter((item) => item.done).map((item) => String(item.topic_id)) : []);
const allTopics = topicsOf(syllabus);
const activeTopic = allTopics.find((topic) => String(topic.id) === String(topicId));
const selectedUnit = (syllabus?.units || []).find((unit) => String(unit.id) === String(unitId));
const selectedUnitActivities = (syllabus?.lab_activities || []).filter((activity) => String(activity.unit_number) === String(selectedUnit?.catalogue?.unit_number ?? selectedUnit?.number));
const visibleUnitTopics = (selectedUnit?.topics || []).filter((topic) => {
    const doneTopic = doneIds.has(String(topic.id));
    const matchesQuery = `${topic.name} ${topic.code || ""} ${selectedUnit?.title || ""}`.toLowerCase().includes(query.toLowerCase().trim());
    return matchesQuery && (filter === "all" || (filter === "done" ? doneTopic : !doneTopic));
  });
const previousSubjectId = useRef(selectedSubjectId);
useEffect(() => {
    if (String(previousSubjectId.current ?? "") === String(selectedSubjectId ?? "")) return;
    if (!previousSubjectId.current) {
      previousSubjectId.current = selectedSubjectId;
      return;
    }
    previousSubjectId.current = selectedSubjectId;
    setUnitId("");
    setTopicId(String(routeTopicId || ""));
    setQuery("");
    setFilter("all");
    setPendingTopics({});
    enterSyllabusView(routeTopicId ? "topic" : "subject");
  }, [selectedSubjectId, routeTopicId]);
useEffect(() => {
    if (!progressKnown && filter !== "all") setFilter("all");
  }, [progressKnown, filter]);
useEffect(() => {
    if (!subjectTransitionPending || syllabusLoading) return undefined;
    setSubjectTransitionPending(false);
    return undefined;
  }, [subjectTransitionPending, syllabusLoading]);
const visibleUnits = (syllabus?.units || []).map((unit) => ({ ...unit, visibleTopics: (unit.topics || []).filter((topic) => {
    const done = doneIds.has(String(topic.id));
    const matchesQuery = `${topic.name} ${topic.code || ""} ${unit.title}`.toLowerCase().includes(query.toLowerCase().trim());
    return matchesQuery && (filter === "all" || (filter === "done" ? done : !done));
  }) })).filter((unit) => unit.visibleTopics.length || (!query && filter === "all"));
const done = progressKnown ? allTopics.filter((topic) => doneIds.has(String(topic.id))).length : null;
const p = progressKnown && allTopics.length ? percent(done, allTopics.length) : null;
const selectedUnitDone = progressKnown && selectedUnit ? (selectedUnit.topics || []).filter((topic) => doneIds.has(String(topic.id))).length : null;
const selectedUnitProgress = progressKnown && selectedUnit?.topics?.length ? percent(selectedUnitDone, selectedUnit.topics.length) : null;
const chooseSubject = (value) => {
    const nextSubjectId = String(value ?? "");
    if (nextSubjectId === String(selectedSubjectId ?? "")) {
      setSelectedTopicId?.("");
      enterSyllabusView("subject");
      return;
    }
    setSubjectTransitionPending(true);
    enterSyllabusView("subject");
    setSelectedTopicId?.("");
    setSelectedSubjectId(value);
    setUnitId("");
    setTopicId("");
    setQuery("");
    setFilter("all");
  };
useEffect(() => { if (syllabus && !unitId && syllabus.units?.length) setUnitId(String(syllabus.units[0].id)); }, [syllabus, unitId]);
useEffect(() => {
    if (!routeTopicId || !syllabus) return;
    const requestedTopic = topicsOf(syllabus).find((topic) => String(topic.id) === String(routeTopicId));
    if (!requestedTopic) return;
    setTopicId(String(requestedTopic.id));
    setUnitId(String(requestedTopic.unit_id));
    setSyllabusView("topic");
  }, [routeTopicId, syllabus]);
const chooseTopic = (value) => {
    const nextTopicId = String(value ?? "");
    const currentIndex = allTopics.findIndex((topic) => String(topic.id) === String(topicId));
    const nextIndex = allTopics.findIndex((topic) => String(topic.id) === nextTopicId);
    enterSyllabusView("topic", currentIndex >= 0 && nextIndex < currentIndex ? "back" : "forward");
    if (nextTopicId === String(topicId ?? "")) return;
    setTopicId(nextTopicId);
    setSelectedTopicId?.(nextTopicId);
  };
const chooseUnit = (value) => {
    const nextUnitId = String(value ?? "");
    setUnitId(nextUnitId);
    setTopicId("");
    enterSyllabusView("unit");
    if (routeTopicId) setSelectedTopicId?.("");
  };
const navigateTopic = (topic) => {
    if (!topic) return;
    if (String(topic.unit_id) !== String(unitId)) {
      setUnitId(String(topic.unit_id));
    }
    chooseTopic(topic.id);
  };
const [subjectQuery, setSubjectQuery] = useState("");
const filteredSubjects = subjects.filter((subject) => `${subject.name} ${subject.code || ""}`.toLowerCase().includes(subjectQuery.toLowerCase().trim()));
const topicFilters = <div className="ab-syllabus-filters"><label className="fresh-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={syllabusView === "subject" ? "Search units and topics" : "Search topics in this unit"} aria-label="Search syllabus" /></label><div className="fresh-filter-rail" role="group" aria-label="Filter topics by completion">{[["all", "All topics"], ["todo", "To study"], ["done", "Completed"]].map(([key, label]) => <button key={key} type="button" className={filter === key ? "active" : ""} disabled={key !== "all" && !progressKnown} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}</div></div>;
return {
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
};
}
