export function createAccountApi(api) {
  return {
    getContext: () => api("/me/context"),
    getPreferences: () => api("/me/preferences"),
    security: () => api("/me/security"),
    changePassword: (body) =>
      api("/me/security/password", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    revokeSession: (id) =>
      api(`/me/security/sessions/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    revokeSessions: (scope) =>
      api("/me/security/sessions/revoke", {
        method: "POST",
        body: JSON.stringify({ scope }),
      }),
    signOut: () => api("/me/security/sign-out", { method: "POST" }),
    savePreferences: (body) =>
      api("/me/preferences", { method: "PATCH", body: JSON.stringify(body) }),
    updateProfile: (body) =>
      api("/me/profile", { method: "PATCH", body: JSON.stringify(body) }),
    studyBackup: () => api("/me/study-backup"),
    getCollegeSettings: (id) =>
      api(`/admin/college-admin/colleges/${id}/settings`),
    saveCollegeSettings: (id, body) =>
      api(`/admin/college-admin/colleges/${id}/settings`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
  };
}
