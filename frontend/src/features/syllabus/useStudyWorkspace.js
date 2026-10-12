import { useCallback, useEffect, useMemo } from "react";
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
  const enabled = Boolean(token && user);
  const needsStudyData = ["home", "subjects", "papers", "planner"].includes(
    page,
  );

  const catalogueQuery = useQuery({
    queryKey: studyKey("catalogue", activeCohortId || "public"),
    enabled: enabled && needsStudyData,
    queryFn: async () => {
      const catalogue = await studyApi.listSubjects();
      let subjects = catalogue;
      let versionedSyllabus = null;
      let syllabusMessage = "";
      if (activeCohortId) {
        try {
          versionedSyllabus = await studyApi.getCohortSyllabus(activeCohortId);
          subjects = versionedSyllabus.subjects || [];
        } catch (error) {
          if (
            /No syllabus version is selected|Syllabus not found|cohort_id is required/i.test(
              error.message,
            )
          ) {
            syllabusMessage =
              "Your class does not have a published syllabus version assigned yet. Showing the standard subject catalogue.";
          } else {
            throw error;
          }
        }
      }
      return { subjects, versionedSyllabus, syllabusMessage };
    },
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
      return studyApi.getSubjectSyllabus(selectedSubjectId);
    },
  });
  const progressQuery = useQuery({
    queryKey: studyKey("progress"),
    queryFn: workspaceApi.progress.list,
    enabled: enabled && ["home", "subjects"].includes(page),
  });
  const frequencyQuery = useQuery({
    queryKey: studyKey("frequency", selectedSubjectId),
    queryFn: () => studyApi.getPyqFrequency(selectedSubjectId),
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

  const loadProgress = useCallback(
    () => refresh(progressQuery),
    [progressQuery],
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
    progress: progressQuery.data ?? EMPTY,
    loadProgress,
    versionedSyllabus,
    syllabusMessage,
    setSyllabusMessage,
    syllabus: subjectSyllabusQuery.data ?? null,
    frequency: frequencyQuery.data ?? null,
    questions: questionsQuery.data ?? EMPTY,
    practiceColleges:
      page === "papers" && paperCategory === "practice"
        ? (practiceCollegesQuery.data ?? EMPTY)
        : EMPTY,
    topicRows,
  };
}
