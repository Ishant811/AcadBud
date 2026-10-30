import { useCallback, useEffect, useMemo, useState } from "react";
import { loadStudyCatalogue } from "./studyWorkspaceData.js";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const EMPTY = [];
const studyKey = (...parts) => ["study", ...parts];

async function refresh(query) {
  const result = await query.refetch();
  if (result.error) throw result.error;
  return result.data;
}

export function useStudyWorkspace({
  token,
  user,
  page,
  studyApi,
  workspaceApi,
  activeCohortId,
  selectedSubjectId,
  setSelectedSubjectId,
  selectedTopicId,
  paperCategory,
  selectedPracticeCollege,
  setSelectedPracticeCollege,
  setError,
}) {
  const queryClient = useQueryClient();
  const [frequencyYears, setFrequencyYears] = useState(5);
  const enabled = Boolean(token && user);
  const needsStudyData = ["home", "subjects", "papers", "planner"].includes(
    page,
  );

  const catalogueQuery = useQuery({
    queryKey: studyKey("catalogue", activeCohortId || "public"),
    enabled: enabled && needsStudyData,
    queryFn: () => loadStudyCatalogue({ studyApi, activeCohortId }),
  });
  const subjects = catalogueQuery.data?.subjects ?? EMPTY;
  const versionedSyllabus = catalogueQuery.data?.versionedSyllabus ?? null;
  const syllabusMessage = catalogueQuery.data?.syllabusMessage ?? "";

  useEffect(() => {
    if (!subjects.length || page === "home") return;
    const selectedExists = subjects.some(
      (subject) => String(subject.id) === String(selectedSubjectId),
    );
    if (!selectedExists) setSelectedSubjectId(String(subjects[0].id));
  }, [page, selectedSubjectId, setSelectedSubjectId, subjects]);

  const selectedVersionSubject = versionedSyllabus?.subjects?.find(
    (subject) => String(subject.id) === String(selectedSubjectId),
  );
  const subjectSyllabusQuery = useQuery({
    queryKey: studyKey(
      "syllabus",
      activeCohortId || "public",
      selectedSubjectId,
    ),
    enabled:
      enabled &&
      Boolean(selectedSubjectId) &&
      ["subjects", "papers", "planner"].includes(page) &&
      catalogueQuery.isSuccess,
    queryFn: async () => {
      if (selectedVersionSubject) return selectedVersionSubject;
      return studyApi.getSubjectSyllabus(selectedSubjectId, activeCohortId || null);
    },
  });
  const progressQuery = useQuery({
    queryKey: studyKey("progress"),
    queryFn: workspaceApi.progress.list,
    enabled: enabled && ["home", "subjects"].includes(page),
  });
  const frequencyQuery = useQuery({
    queryKey: studyKey("frequency", activeCohortId || "public", selectedSubjectId, frequencyYears),
    queryFn: () => studyApi.getPyqFrequency(selectedSubjectId, frequencyYears, activeCohortId || null),
    enabled:
      enabled &&
      Boolean(selectedSubjectId) &&
      ["subjects", "papers"].includes(page) &&
      catalogueQuery.isSuccess,
  });
  const practiceCollegesQuery = useQuery({
    queryKey: studyKey("practice-colleges", selectedSubjectId),
    queryFn: () => studyApi.getPracticeColleges(selectedSubjectId),
    enabled:
      enabled &&
      page === "papers" &&
      paperCategory === "practice" &&
      Boolean(selectedSubjectId),
  });
  const collegeIsValid =
    selectedPracticeCollege &&
    practiceCollegesQuery.data?.includes(selectedPracticeCollege);
  const effectiveCollege = collegeIsValid ? selectedPracticeCollege : "";
  const questionsQuery = useQuery({
    queryKey: studyKey(
      "topic-questions",
      selectedTopicId,
      paperCategory,
      effectiveCollege,
    ),
    queryFn: () =>
      studyApi.getTopicQuestions(
        selectedTopicId,
        paperCategory,
        paperCategory === "practice" ? effectiveCollege : "",
      ),
    enabled:
      enabled &&
      page === "papers" &&
      Boolean(selectedTopicId) &&
      (paperCategory !== "practice" || practiceCollegesQuery.isSuccess),
  });

  useEffect(() => {
    if (
      paperCategory === "practice" &&
      practiceCollegesQuery.isSuccess &&
      selectedPracticeCollege &&
      !practiceCollegesQuery.data.includes(selectedPracticeCollege)
    ) {
      setSelectedPracticeCollege("");
    }
    if (paperCategory !== "practice" && selectedPracticeCollege)
      setSelectedPracticeCollege("");
  }, [
    paperCategory,
    practiceCollegesQuery.data,
    practiceCollegesQuery.isSuccess,
    selectedPracticeCollege,
    setSelectedPracticeCollege,
  ]);

  const activeError =
    (needsStudyData && catalogueQuery.error) ||
    (["subjects", "papers", "planner"].includes(page) &&
      subjectSyllabusQuery.error) ||
    (["home", "subjects"].includes(page) && progressQuery.error) ||
    (["subjects", "papers"].includes(page) && frequencyQuery.error) ||
    (page === "papers" &&
      (practiceCollegesQuery.error || questionsQuery.error));
  useEffect(() => {
    if (activeError) setError(activeError.message);
  }, [activeError, setError]);

  const studyLoading =
    enabled &&
    ((needsStudyData && catalogueQuery.isLoading) ||
      (["subjects", "papers", "planner"].includes(page) &&
        subjectSyllabusQuery.isLoading) ||
      (["home", "subjects"].includes(page) && progressQuery.isLoading) ||
      (["subjects", "papers"].includes(page) && frequencyQuery.isLoading) ||
      (page === "papers" &&
        (practiceCollegesQuery.isLoading || questionsQuery.isLoading)));

  const retryCatalogue = useCallback(
    () => refresh({ refetch: catalogueQuery.refetch }),
    [catalogueQuery.refetch],
  );
  const retrySyllabus = useCallback(
    () => refresh({ refetch: subjectSyllabusQuery.refetch }),
    [subjectSyllabusQuery.refetch],
  );
  const loadProgress = useCallback(
    () => refresh({ refetch: progressQuery.refetch }),
    [progressQuery.refetch],
  );
  const retryFrequency = useCallback(
    () => refresh({ refetch: frequencyQuery.refetch }),
    [frequencyQuery.refetch],
  );
  const retryPracticeColleges = useCallback(
    () => refresh({ refetch: practiceCollegesQuery.refetch }),
    [practiceCollegesQuery.refetch],
  );
  const retryQuestions = useCallback(
    () => refresh({ refetch: questionsQuery.refetch }),
    [questionsQuery.refetch],
  );
  const revealAnswer = useCallback(
    (questionId) => studyApi.revealAnswer(questionId),
    [studyApi],
  );
  const reset = useCallback(() => {
    queryClient.removeQueries({ queryKey: ["study"] });
  }, [queryClient]);
  const setSyllabusMessage = useCallback(
    (message) =>
      queryClient.setQueryData(
        studyKey("catalogue", activeCohortId || "public"),
        (current) =>
          current ? { ...current, syllabusMessage: message } : current,
      ),
    [activeCohortId, queryClient],
  );

  const topicRows = useMemo(
    () =>
      (subjectSyllabusQuery.data?.units || []).flatMap((unit) =>
        (unit.topics || []).map((topic) => ({
          ...topic,
          unitTitle: unit.title,
          unitNumber: unit.number,
        })),
      ),
    [subjectSyllabusQuery.data],
  );

  return {
    subjects,
    studyLoading,
    reset,
    catalogueLoading: catalogueQuery.isLoading,
    catalogueError: Boolean(catalogueQuery.isError && catalogueQuery.data === undefined),
    // React Query retains the last successful data after a failed refetch.
    // Surface that state separately so the UI does not imply the cache is current.
    catalogueStale: Boolean(catalogueQuery.error && catalogueQuery.data !== undefined),
    retryCatalogue,
    progress: progressQuery.data ?? EMPTY,
    progressLoading: progressQuery.isLoading,
    progressError: Boolean(progressQuery.isError && progressQuery.data === undefined),
    progressStale: Boolean(progressQuery.error && progressQuery.data !== undefined),
    loadProgress,
    revealAnswer,
    versionedSyllabus,
    syllabusMessage,
    setSyllabusMessage,
    syllabus: subjectSyllabusQuery.data ?? null,
    syllabusLoading: subjectSyllabusQuery.isLoading,
    syllabusError: Boolean(subjectSyllabusQuery.isError && subjectSyllabusQuery.data === undefined),
    syllabusStale: Boolean(subjectSyllabusQuery.error && subjectSyllabusQuery.data !== undefined),
    retrySyllabus,
    frequency: frequencyQuery.data ?? null,
    frequencyYears,
    setFrequencyYears,
    frequencyLoading: frequencyQuery.isLoading,
    frequencyError: Boolean(frequencyQuery.isError && frequencyQuery.data === undefined),
    frequencyStale: Boolean(frequencyQuery.error && frequencyQuery.data !== undefined),
    retryFrequency,
    questions: questionsQuery.data ?? EMPTY,
    questionsLoading: questionsQuery.isLoading,
    questionsError: Boolean(questionsQuery.isError && questionsQuery.data === undefined),
    questionsStale: Boolean(questionsQuery.error && questionsQuery.data !== undefined),
    retryQuestions,
    practiceCollegesLoading: practiceCollegesQuery.isLoading,
    practiceCollegesError: Boolean(practiceCollegesQuery.isError && practiceCollegesQuery.data === undefined),
    practiceCollegesStale: Boolean(practiceCollegesQuery.error && practiceCollegesQuery.data !== undefined),
    retryPracticeColleges,
    practiceColleges:
      page === "papers" && paperCategory === "practice"
        ? (practiceCollegesQuery.data ?? EMPTY)
        : EMPTY,
    topicRows,
  };
}
