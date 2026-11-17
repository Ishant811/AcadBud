export function createStudyApi(api) {
  return {
    listSubjects: () => api("/subjects"),
    getCohortSyllabus: (cohortId) =>
      api(`/me/syllabus?cohort_id=${encodeURIComponent(cohortId)}`),
    getMySubjectOptions: () => api("/me/subject-options"),
    saveMySubjectSelection: (body) => api("/me/subject-enrollments", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
    getSubjectSyllabus: (subjectId, cohortId = null) => {
      const query = cohortId ? `?cohort_id=${encodeURIComponent(cohortId)}` : "";
      return api(`/subjects/${subjectId}/syllabus${query}`);
    },
    getPyqFrequency: (subjectId, years = 5, cohortId = null) => {
      const params = new URLSearchParams({ years: String(years) });
      if (cohortId) params.set("cohort_id", String(cohortId));
      return api(`/subjects/${subjectId}/pyq-frequency?${params.toString()}`);
    },
    getPracticeColleges: (subjectId) =>
      api(`/subjects/${subjectId}/practice-colleges`),
    getTopicQuestions: (topicId, category, college) =>
      api(
        `/topics/${topicId}/questions?category=${category}${college ? `&college=${encodeURIComponent(college)}` : ""}`,
      ),
    revealAnswer: (questionId) => api(`/questions/${questionId}/answer`),
  };
}
