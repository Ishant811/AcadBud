const json = (method, body) => ({ method, body: JSON.stringify(body) });

export function createAdminApi(api) {
  return {
    listColleges: () => api("/admin/colleges"),
    createCollege: (body) => api("/admin/colleges", json("POST", body)),
    listCohorts: () => api("/admin/cohorts"),
    listCollegeAdminCohorts: (collegeId) =>
      api(`/admin/college-admin/colleges/${collegeId}/cohorts`),
    listCollegePublishedSyllabusVersions: (collegeId) =>
      api(`/admin/colleges/${collegeId}/published-syllabus-versions`),
    getCollegeCohortSyllabusSelection: (cohortId) =>
      api(`/admin/college-admin/cohorts/${cohortId}/syllabus-selection`),
    createCohort: (body) => api("/admin/cohorts", json("POST", body)),
    listSubjects: () => api("/subjects"),
    getSubjectSyllabus: (subjectId) => api(`/subjects/${subjectId}/syllabus`),
    createSubject: (body) => api("/subjects", json("POST", body)),
    updateSubject: (subjectId, body) =>
      api(`/subjects/${subjectId}`, json("PATCH", body)),
    deleteSubject: (subjectId) =>
      api(`/subjects/${subjectId}`, { method: "DELETE" }),
    listPrograms: () => api("/programs"),
    createProgram: (body) => api("/programs", json("POST", body)),
    createUnit: (subjectId, body) =>
      api(`/subjects/${subjectId}/units`, json("POST", body)),
    updateUnit: (unitId, body) => api(`/units/${unitId}`, json("PATCH", body)),
    deleteUnit: (unitId) => api(`/units/${unitId}`, { method: "DELETE" }),
    createTopic: (unitId, body) =>
      api(`/units/${unitId}/topics`, json("POST", body)),
    updateTopic: (topicId, body) =>
      api(`/topics/${topicId}`, json("PATCH", body)),
    deleteTopic: (topicId) => api(`/topics/${topicId}`, { method: "DELETE" }),
    importCurriculumCsv: (file) => {
      const body = new FormData();
      body.append("file", file);
      return api("/admin/curriculum/import-csv", { method: "POST", body });
    },
    listInvitations: () => api("/admin/invitations"),
    createInvitation: (body) => api("/admin/invitations", json("POST", body)),
    revokeInvitation: (id) =>
      api(`/admin/invitations/${id}/revoke`, { method: "POST" }),
    listUniversities: () => api("/catalog/universities"),
    createUniversity: (body) => api("/admin/universities", json("POST", body)),
    getAccessPolicy: () => api("/admin/access-policy"),
    updateAccessPolicy: (body) =>
      api("/admin/access-policy", json("PUT", body)),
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
    previewCurriculumPackage: (file, mapping = {}) => {
      const body = new FormData();
      body.append("file", file);
      body.append("identity_mapping", JSON.stringify(mapping));
      return api("/admin/curriculum/packages/preview", {
        method: "POST",
        body,
      });
    },
    importCurriculumPackage: (
      file,
      sha256,
      mapping = {},
      mappingSha256 = "",
    ) => {
      const body = new FormData();
      body.append("file", file);
      body.append("expected_sha256", sha256);
      body.append("identity_mapping", JSON.stringify(mapping));
      body.append("expected_mapping_sha256", mappingSha256);
      return api("/admin/curriculum/packages/import", { method: "POST", body });
    },
    listCurriculumPackages: () => api("/admin/curriculum/packages"),
    reviewCurriculumPackage: (id, body) =>
      api(`/admin/curriculum/packages/${id}/review`, json("POST", body)),
    downloadCurriculumPackage: (id) =>
      api(`/admin/curriculum/packages/${id}/source`, { responseType: "blob" }),
    listSyllabusVersions: () => api("/admin/syllabus-versions"),
    createSyllabusVersion: (body) =>
      api("/admin/syllabus-versions", json("POST", body)),
    addCanonicalSubject: (versionId, body) =>
      api(
        `/admin/syllabus-versions/${versionId}/canonical-subjects`,
        json("POST", body),
      ),
    syncCanonicalSubject: (versionId, subjectId, semester = 1) =>
      api(
        `/admin/syllabus-versions/${versionId}/canonical-subjects/${subjectId}/sync?semester=${encodeURIComponent(semester)}`,
        { method: "POST" },
      ),
    publishSyllabusVersion: (versionId) =>
      api(`/admin/syllabus-versions/${versionId}/publish`, {
        method: "POST",
      }),
    setSyllabusPublicVisibility: (versionId, isPublic) =>
      api(
        `/admin/syllabus-versions/${versionId}/public-visibility`,
        json("PUT", { is_public: isPublic }),
      ),
    assignSyllabusVersion: (cohortId, body) =>
      api(`/admin/cohorts/${cohortId}/syllabus-selection`, json("PUT", body)),
    listAuditEvents: (filters = {}) => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (
          value !== undefined &&
          value !== null &&
          String(value).trim() !== ""
        )
          params.set(key, String(value));
      });
      return api(
        `/admin/audit-events${params.size ? `?${params.toString()}` : ""}`,
      );
    },
    listCollegeAuditEvents: (collegeId, filters = {}) => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (
          value !== undefined &&
          value !== null &&
          String(value).trim() !== ""
        )
          params.set(key, String(value));
      });
      return api(
        `/admin/college-admin/colleges/${collegeId}/audit-events${params.size ? `?${params.toString()}` : ""}`,
      );
    },
    listQuestionContributors: () => api("/questions/contributors"),
    addQuestionContributor: (email) =>
      api("/questions/contributors", json("POST", { email })),
    removeQuestionContributor: (userId) =>
      api(`/questions/contributors/${userId}`, { method: "DELETE" }),
  };
}
