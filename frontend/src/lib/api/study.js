export function createStudyApi(api) {
  return {
    listSubjects: () => api("/subjects"),
    getCohortSyllabus: (cohortId) =>
      api(`/me/syllabus?cohort_id=${encodeURIComponent(cohortId)}`),
    getSubjectSyllabus: (subjectId) => api(`/subjects/${subjectId}/syllabus`),
    getPyqFrequency: (subjectId, years = 5) =>
      api(`/subjects/${subjectId}/pyq-frequency?years=${years}`),
    getPracticeColleges: (subjectId) =>
      api(`/subjects/${subjectId}/practice-colleges`),
    getTopicQuestions: (topicId, category, college) =>
      api(
        `/topics/${topicId}/questions?category=${category}${college ? `&college=${encodeURIComponent(college)}` : ""}`,
      ),
  };
}
