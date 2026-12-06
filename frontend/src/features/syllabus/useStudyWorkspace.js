import { useCallback, useEffect, useMemo, useState } from "react";
import { loadStudyCatalogue } from "./studyWorkspaceData.js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { accountQueryKey } from "../../lib/accountQueryKey.js";

const EMPTY = [];

async function refresh(query) {
  const result = await query.refetch();
  if (result.error) throw result.error;
  return result.data;
}

export function useStudyWorkspace({
  topicPractice = false,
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
  const studyKey = useCallback((...parts) => accountQueryKey("study", user?.id, ...parts), [user?.id]);
  const [frequencyYears, setFrequencyYears] = useState(5);
  const enabled = Boolean(token && user);
  const needsStudyData = ["home", "subjects", "papers", "planner", "flashcards"].includes(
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
  const subjectOptionsQuery = useQuery({
    queryKey: studyKey("subject-options", activeCohortId || "none"),
    enabled: enabled && page === "subjects" && Boolean(activeCohortId),
    queryFn: studyApi.getMySubjectOptions,
  });
  const subjectOptionsData = subjectOptionsQuery.data;
  const refetchCatalogue = catalogueQuery.refetch;
  const refetchSubjectOptions = subjectOptionsQuery.refetch;

  useEffect(() => {
    if (!subjects.length || ["home", "subjects", "papers"].includes(page)) return;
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
      subjects.some((subject) => String(subject.id) === String(selectedSubjectId)) &&
      ["subjects", "papers", "planner", "flashcards"].includes(page) &&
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
      topicPractice &&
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
    (["subjects", "papers", "planner", "flashcards"].includes(page) &&
      subjectSyllabusQuery.error) ||
    (["home", "subjects"].includes(page) && progressQuery.error) ||
    (["subjects", "papers"].includes(page) && frequencyQuery.error) ||
    (page === "papers" &&
      (practiceCollegesQuery.error || questionsQuery.error)) ||
    (page === "subjects" && subjectOptionsQuery.error);
  useEffect(() => {
    if (activeError) setError(activeError.message);
  }, [activeError, setError]);

  const studyLoading =
    enabled &&
    ((needsStudyData && catalogueQuery.isLoading) ||
      (page === "subjects" && subjectOptionsQuery.isLoading) ||
      (["subjects", "papers", "planner", "flashcards"].includes(page) &&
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
  const [savingSubjectSelection, setSavingSubjectSelection] = useState(false);
  const saveSubjectSelection = useCallback(
    async (versionSubjectIds) => {
      const semesterOfferingId = subjectOptionsData?.semester_offering_id;
      if (!semesterOfferingId) throw new Error("Your current semester offering is unavailable. Refresh the subject list.");
      setSavingSubjectSelection(true);
      try {
        const result = await studyApi.saveMySubjectSelection({
          semester_offering_id: semesterOfferingId,
          version_subject_ids: versionSubjectIds,
        });
        await queryClient.invalidateQueries({ queryKey: ["study"] });
        await Promise.allSettled([refetchCatalogue(), refetchSubjectOptions()]);
        return result;
      } finally {
        setSavingSubjectSelection(false);
      }
    },
    [queryClient, refetchCatalogue, refetchSubjectOptions, studyApi, subjectOptionsData?.semester_offering_id],
  );
  const retrySubjectOptions = useCallback(
    () => refresh({ refetch: subjectOptionsQuery.refetch }),
    [subjectOptionsQuery.refetch],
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
    [activeCohortId, queryClient, studyKey],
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
    subjectOptions: subjectOptionsQuery.data ?? null,
    subjectOptionsLoading: subjectOptionsQuery.isLoading,
    subjectOptionsError: Boolean(subjectOptionsQuery.isError && subjectOptionsQuery.data === undefined),
    retrySubjectOptions,
    saveSubjectSelection,
    savingSubjectSelection,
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
