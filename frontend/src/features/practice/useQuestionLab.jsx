import { confirmAction } from "@/lib/confirmAction.js";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { filterAndSortQuestions, getQuestionYears } from "@/features/practice/questionOrdering.js";

import { gradePracticeAttempt, isChoiceQuestion, summarizePracticeSet } from "@/features/practice/questionPractice.js";
import { clearPracticeAttempts, practiceAttemptStorageKey, readPracticeAttempts, writePracticeAttempts } from "@/features/practice/practiceAttemptSession.js";

export function useQuestionLab(w) {

const {
    subjects = [], selectedSubjectId, syllabus, frequency,
    topicRows = [], selectedTopicId, setSelectedTopicId, paperCategory, setPaperCategory,
    practiceColleges = [], selectedPracticeCollege, setSelectedPracticeCollege,
    questions = [], questionsLoading, questionsError, questionsStale, retryQuestions,
    practiceCollegesLoading, practiceCollegesError, practiceCollegesStale, retryPracticeColleges,
    catalogueLoading, catalogueError, catalogueStale, retryCatalogue,
    syllabusLoading, syllabusError, syllabusStale, retrySyllabus,
    frequencyStale, bookmarks = [], toggleBookmark, revealAnswer, setPage, user, recordPracticeAttempt, workspaceApi,
  } = w;
const [query, setQuery] = useState("");
const [filtersOpen, setFiltersOpen] = useState(false);
const filtersId = useId();
const [year, setYear] = useState("all");
const [order, setOrder] = useState("syllabus");
const [questionOrder, setQuestionOrder] = useState("newest");
const [answers, setAnswers] = useState({});
const [busyAnswers, setBusyAnswers] = useState({});
const [busyBookmarks, setBusyBookmarks] = useState({});
const [answerErrors, setAnswerErrors] = useState({});
const [resultsMotion, setResultsMotion] = useState(false);
const [questionViewMode, setQuestionViewMode] = useState("browse");
const [practiceIndex, setPracticeIndex] = useState(0);
const [practiceSelections, setPracticeSelections] = useState({});
const [practiceDrafts, setPracticeDrafts] = useState({});
const [practiceChecked, setPracticeChecked] = useState({});
const [practiceAttemptScope, setPracticeAttemptScope] = useState("");
const [practiceResults, setPracticeResults] = useState({});
const [practiceHistoryLoading, setPracticeHistoryLoading] = useState(false);
const [practiceHistoryError, setPracticeHistoryError] = useState("");
const practiceStorageKey = practiceAttemptStorageKey({ userId: user?.id ?? user?.user_id ?? user?.email, subjectId: selectedSubjectId, topicId: w.practiceScope || selectedTopicId, category: paperCategory });
const currentPracticeSelections = practiceAttemptScope === practiceStorageKey ? practiceSelections : {};
const currentPracticeDrafts = practiceAttemptScope === practiceStorageKey ? practiceDrafts : {};
useEffect(() => {
    const restored = readPracticeAttempts(practiceStorageKey);
    setPracticeSelections(restored.selections);
    setPracticeDrafts(restored.drafts);
    setPracticeChecked({});
    setPracticeAttemptScope(practiceStorageKey);
  }, [practiceStorageKey]);
useEffect(() => {
    if (!practiceStorageKey || practiceAttemptScope !== practiceStorageKey) return;
    writePracticeAttempts(practiceStorageKey, practiceSelections, practiceDrafts);
  }, [practiceStorageKey, practiceAttemptScope, practiceSelections, practiceDrafts]);
useEffect(() => {
    if (!selectedTopicId || !workspaceApi?.practiceAttempts?.list) {
      setPracticeResults({});
      setPracticeHistoryLoading(false);
      setPracticeHistoryError("");
      return undefined;
    }
    let live = true;
    setPracticeResults({});
    setPracticeHistoryLoading(true);
    setPracticeHistoryError("");
    workspaceApi.practiceAttempts.list({ topicId: selectedTopicId, category: paperCategory, limit: 100, offset: 0 })
      .then((response) => {
        if (!live) return;
        const latest = {};
        const counts = {};
        // The API is newest-first, so the first item is the latest outcome.
        for (const attempt of response?.items || []) {
          const key = String(attempt.question_id);
          counts[key] = (counts[key] || 0) + 1;
          if (!latest[key]) latest[key] = attempt;
        }
        for (const [key, attempt] of Object.entries(latest)) latest[key] = { ...attempt, attempt_count: Number(attempt.attempt_count || counts[key] || 1) };
        setPracticeResults(latest);
      })
      .catch((error) => { if (live) setPracticeHistoryError(error?.message || "Previous practice history could not be loaded."); })
      .finally(() => { if (live) setPracticeHistoryLoading(false); });
    return () => { live = false; };
  }, [selectedTopicId, paperCategory, workspaceApi]);
const resultsMotionInitialRef = useRef(true);
const topic = topicRows.find((item) => String(item.id) === String(selectedTopicId));
const topicFrequency = frequency?.topics?.find((item) => String(item.topic_id) === String(selectedTopicId));
const orderedTopics = useMemo(() => [...topicRows].sort((a, b) => {
    const af = frequency?.topics?.find((item) => String(item.topic_id) === String(a.id));
    const bf = frequency?.topics?.find((item) => String(item.topic_id) === String(b.id));
    const av = Boolean(af?.frequency_available && af?.papers_with_topic != null);
    const bv = Boolean(bf?.frequency_available && bf?.papers_with_topic != null);
    if (av !== bv) return av ? -1 : 1;
    if (av && bv && af.papers_with_topic !== bf.papers_with_topic) return bf.papers_with_topic - af.papers_with_topic;
    return topicRows.indexOf(a) - topicRows.indexOf(b);
  }), [topicRows, frequency]);
const years = useMemo(() => getQuestionYears(questions), [questions]);
const visibleQuestions = useMemo(
    () => w.practiceSet || filterAndSortQuestions(questions, { year, query, order: questionOrder }),
    [w.practiceSet, questions, year, query, questionOrder],
  );
useEffect(() => {
    if (resultsMotionInitialRef.current) {
      resultsMotionInitialRef.current = false;
      return undefined;
    }
    setResultsMotion(false);
    const startTimer = window.setTimeout(() => setResultsMotion(true), 140);
    const stopTimer = window.setTimeout(() => setResultsMotion(false), 720);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(stopTimer);
    };
  }, [query, year, questionOrder, selectedTopicId, paperCategory]);
useEffect(() => {
    setPracticeIndex(0);
  }, [selectedSubjectId, selectedTopicId, query, year, questionOrder, paperCategory]);
const setSubject = (value) => {
    setPage("papers", { subject_id: value || null, topic_id: null });
    setYear("all");
    setQuery("");
    setQuestionOrder("newest");
    setPracticeIndex(0);
  };
async function toggleAnswer(item) {
    const key = String(item.id);
    if (answers[key]) {
      setAnswers((state) => { const next = { ...state }; delete next[key]; return next; });
      setPracticeChecked((state) => ({ ...state, [key]: false }));
      return;
    }
    if (busyAnswers[key]) return;
    setBusyAnswers((state) => ({ ...state, [key]: true }));
    setAnswerErrors((state) => ({ ...state, [key]: "" }));
    try {
      const result = await revealAnswer(item.id);
      setAnswers((state) => ({ ...state, [key]: result }));
    } catch (error) {
      setAnswerErrors((state) => ({ ...state, [key]: error.message || "Could not load the verified answer." }));
    } finally {
      setBusyAnswers((state) => ({ ...state, [key]: false }));
    }
  }
async function checkPracticeAnswer(item) {
    if (!item) return;
    const key = String(item.id);
    const selectedKeys = currentPracticeSelections[key] || [];
    const writtenAttempt = String(currentPracticeDrafts[key] || "").trim();
    const canSelectOptions = Array.isArray(item.options) && item.options.length > 0;
    const hasAttempt = canSelectOptions ? selectedKeys.length > 0 : Boolean(writtenAttempt);
    if (!hasAttempt || busyAnswers[key]) return;
    setAnswerErrors((state) => ({ ...state, [key]: "" }));
    setBusyAnswers((state) => ({ ...state, [key]: true }));
    try {
      // The server persists the attempt and grades only against explicitly
      // verified answer keys. Do not trust a client-computed score.
      const recorded = await recordPracticeAttempt({
        question_id: Number(item.id),
        selected_option_keys: canSelectOptions ? selectedKeys : null,
        submitted_answer: canSelectOptions ? null : writtenAttempt,
      });
      setPracticeResults((state) => ({
        ...state,
        [key]: { ...recorded, attempt_count: Number(recorded.attempt_count || (Number(state[key]?.attempt_count || 0) + 1)) },
      }));
      setPracticeChecked((state) => ({ ...state, [key]: true }));
      if (!answers[key]) {
        try {
          const answer = await revealAnswer(item.id);
          setAnswers((state) => ({ ...state, [key]: answer }));
        } catch (error) {
          setAnswerErrors((state) => ({ ...state, [key]: `Your attempt was saved, but the verified reference could not be loaded: ${error.message || "request failed"}` }));
        }
      }
    } catch (error) {
      setAnswerErrors((state) => ({ ...state, [key]: error.message || "Your attempt could not be saved. It remains available in this tab; retry when ready." }));
    } finally {
      setBusyAnswers((state) => ({ ...state, [key]: false }));
    }
  }
async function toggleSavedQuestion(item) {
    const key = String(item.id);
    if (busyBookmarks[key]) return;
    setBusyBookmarks((state) => ({ ...state, [key]: true }));
    try { await toggleBookmark(item); }
    finally { setBusyBookmarks((state) => ({ ...state, [key]: false })); }
  }
const hasActiveQuestionFilters = Boolean(query.trim()) || year !== "all" || questionOrder !== "newest" || (paperCategory === "practice" && Boolean(selectedPracticeCollege));
const safePracticeIndex = Math.min(practiceIndex, Math.max(0, visibleQuestions.length - 1));
const practiceQuestion = visibleQuestions[safePracticeIndex] || null;
const practiceKey = practiceQuestion ? String(practiceQuestion.id) : "";
const practiceSelected = currentPracticeSelections[practiceKey] || [];
const practiceAnswer = answers[practiceKey];
const practiceHasOptions = Array.isArray(practiceQuestion?.options) && practiceQuestion.options.length > 0;
const practiceHasChoice = practiceHasOptions;
const gradeablePracticeQuestion = practiceQuestion && (!practiceHasOptions || !isChoiceQuestion(practiceQuestion))
    ? { ...practiceQuestion, question_type: "descriptive" }
    : practiceQuestion;
const serverOutcome = practiceResults[practiceKey]?.outcome;
const practiceGrade = practiceChecked[practiceKey] ? {
    status: serverOutcome === "correct" ? "correct" : serverOutcome === "incorrect" ? "incorrect" : serverOutcome === "needs_review" ? "compare" : serverOutcome === "unverified" ? "unverified" : gradePracticeAttempt(gradeablePracticeQuestion, practiceAnswer, practiceSelected).status,
  } : null;
const practiceHasAttempt = practiceHasChoice ? practiceSelected.length > 0 : Boolean(String(currentPracticeDrafts[practiceKey] || "").trim());
const practiceSummary = summarizePracticeSet(visibleQuestions, practiceChecked, answers, currentPracticeSelections, currentPracticeDrafts, practiceResults);
const hasPracticeProgress = practiceSummary.checked > 0;
const hasLocalPracticeDrafts = Object.values(currentPracticeSelections).some((value) => Array.isArray(value) && value.length > 0)
    || Object.values(currentPracticeDrafts).some((value) => Boolean(String(value || "").trim()));
const savedForCurrentTopic = bookmarks.filter((item) => String(item.topic_id ?? "") === String(selectedTopicId ?? "")).length;
async function clearCurrentPracticeAttempts() {
    if (!practiceStorageKey || !await confirmAction("Clear unsubmitted selections and written drafts for this topic in this browser? Submitted practice history saved to your account will remain.")) return;
    clearPracticeAttempts(practiceStorageKey);
    setPracticeSelections({});
    setPracticeDrafts({});
    setPracticeChecked({});
    setPracticeIndex(0);
  }
return {
  selectedSubjectId,
  syllabus,
  frequency,
  selectedTopicId,
  setSelectedTopicId,
  paperCategory,
  setPaperCategory,
  selectedPracticeCollege,
  setSelectedPracticeCollege,
  questionsLoading,
  questionsError,
  questionsStale,
  retryQuestions,
  practiceCollegesLoading,
  practiceCollegesError,
  practiceCollegesStale,
  retryPracticeColleges,
  catalogueLoading,
  catalogueError,
  catalogueStale,
  retryCatalogue,
  syllabusLoading,
  syllabusError,
  syllabusStale,
  retrySyllabus,
  frequencyStale,
  setPage,
  subjects,
  topicRows,
  practiceColleges,
  questions,
  bookmarks,
  query,
  setQuery,
  filtersOpen,
  setFiltersOpen,
  filtersId,
  year,
  setYear,
  order,
  setOrder,
  questionOrder,
  setQuestionOrder,
  answers,
  busyAnswers,
  busyBookmarks,
  answerErrors,
  setAnswerErrors,
  resultsMotion,
  questionViewMode,
  setQuestionViewMode,
  setPracticeIndex,
  setPracticeSelections,
  setPracticeDrafts,
  practiceChecked,
  setPracticeChecked,
  practiceResults,
  practiceHistoryLoading,
  practiceHistoryError,
  practiceStorageKey,
  currentPracticeDrafts,
  topic,
  topicFrequency,
  orderedTopics,
  years,
  visibleQuestions,
  setSubject,
  toggleAnswer,
  checkPracticeAnswer,
  toggleSavedQuestion,
  hasActiveQuestionFilters,
  safePracticeIndex,
  practiceQuestion,
  practiceKey,
  practiceSelected,
  practiceAnswer,
  practiceGrade,
  practiceHasAttempt,
  practiceSummary,
  hasPracticeProgress,
  hasLocalPracticeDrafts,
  savedForCurrentTopic,
  clearCurrentPracticeAttempts,
};
}
