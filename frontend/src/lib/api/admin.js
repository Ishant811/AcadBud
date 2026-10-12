const json = (method, body) => ({ method, body: JSON.stringify(body) });

export function createAdminApi(api) {
  return {
    listColleges: () => api("/admin/colleges"),
    createCollege: (body) => api("/admin/colleges", json("POST", body)),
    listCohorts: () => api("/admin/cohorts"),
    createCohort: (body) => api("/admin/cohorts", json("POST", body)),
    listSubjects: () => api("/subjects"),
    listInvitations: () => api("/admin/invitations"),
    createInvitation: (body) => api("/admin/invitations", json("POST", body)),
    revokeInvitation: (id) =>
      api(`/admin/invitations/${id}/revoke`, { method: "POST" }),
    listUniversities: () => api("/catalog/universities"),
    createUniversity: (body) => api("/admin/universities", json("POST", body)),
    getAccessPolicy: () => api("/admin/access-policy"),
    updateAccessPolicy: (body) => api("/admin/access-policy", json("PUT", body)),
    listBetaAccessRequests: (status = "pending") =>
      api(`/admin/beta-access-requests?status=${encodeURIComponent(status)}`),
    decideBetaAccessRequest: (id, body) =>
      api(`/admin/beta-access-requests/${id}/decision`, json("POST", body)),
    listAccessRequests: (status) =>
      api(`/admin/cohort-access-requests?status=${encodeURIComponent(status)}`),
    decideAccessRequest: (id, decision) =>
      api(
        `/admin/cohort-access-requests/${id}/decision`,
        json("POST", { decision }),
      ),
    createSemesterOffering: (body) =>
      api("/admin/semester-offerings", json("POST", body)),
    listUsers: (search = "", limit = 25, offset = 0) =>
      api(
        `/admin/users?search=${encodeURIComponent(search)}&limit=${limit}&offset=${offset}`,
      ),
    saveUserMembership: (userId, body) =>
      api(`/admin/users/${userId}/membership`, json("PUT", body)),
    createFacultyAssignment: (body) =>
      api("/admin/faculty-assignments", json("POST", body)),
    deleteMembership: (id) =>
      api(`/admin/memberships/${id}`, { method: "DELETE" }),
    deleteFacultyAssignment: (id) =>
      api(`/admin/faculty-assignments/${id}`, { method: "DELETE" }),
    setPlatformAdmin: (userId, enabled) =>
      api(`/admin/users/${userId}/platform-admin`, {
        method: enabled ? "POST" : "DELETE",
      }),
    listSyllabusVersions: () => api("/admin/syllabus-versions"),
    createSyllabusVersion: (body) =>
      api("/admin/syllabus-versions", json("POST", body)),
    addCanonicalSubject: (versionId, body) =>
      api(
        `/admin/syllabus-versions/${versionId}/canonical-subjects`,
        json("POST", body),
      ),
    publishSyllabusVersion: (versionId) =>
      api(`/admin/syllabus-versions/${versionId}/publish`, {
        method: "POST",
      }),
    assignSyllabusVersion: (cohortId, body) =>
      api(`/admin/cohorts/${cohortId}/syllabus-selection`, json("PUT", body)),
    listQuestionContributors: () => api("/questions/contributors"),
    addQuestionContributor: (email) =>
      api("/questions/contributors", json("POST", { email })),
    removeQuestionContributor: (userId) =>
      api(`/questions/contributors/${userId}`, { method: "DELETE" }),
  };
}
