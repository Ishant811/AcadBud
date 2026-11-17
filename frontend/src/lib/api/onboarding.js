export function createOnboardingApi(api) {
  return {
    listUniversities: () => api("/catalog/universities"),
    listColleges: () => api("/catalog/colleges"),
    collegeSupport: (collegeId) => api(`/catalog/colleges/${collegeId}/support`),
    listCohorts: (collegeId) =>
      api(`/catalog/cohorts?college_id=${encodeURIComponent(collegeId)}`),
    saveStudyProfile: (body) =>
      api("/me/study-profile", {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    previewSyllabus: (cohortId) =>
      api(`/me/syllabus?cohort_id=${encodeURIComponent(cohortId)}`),
    requestCohortAccess: () =>
      api("/me/cohort-access-request", { method: "POST" }),
  };
}
