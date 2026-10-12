const json = (method, body) => ({
  method,
  body: JSON.stringify(body),
});

export function createWorkspaceApi(api) {
  return {
    dashboard: {
      get: () => api("/dashboard"),
    },
    deadlines: {
      list: () => api("/deadlines"),
      listClass: () => api("/deadlines/class"),
      listPendingProposals: () => api("/deadlines/proposals/pending"),
      add: (body) => api("/deadlines", json("POST", body)),
      propose: (body) => api("/deadlines/proposals", json("POST", body)),
      createClass: (body) => api("/deadlines/class", json("POST", body)),
      decideProposal: (id, body) =>
        api(`/deadlines/proposals/${id}/decision`, json("POST", body)),
      setPersonalDone: (id, done) =>
        api(`/deadlines/${id}/done`, json("PUT", { done })),
      setClassDone: (id, done) =>
        api(`/deadlines/class/${id}/done`, json("PUT", { done })),
    },
    studyPlan: {
      list: () => api("/study-plan"),
      add: (body) => api("/study-plan", json("POST", body)),
      remove: (id) => api(`/study-plan/${id}`, { method: "DELETE" }),
      generate: (body) => api("/study-plan/generate", json("POST", body)),
      update: (id, body) => api(`/study-plan/${id}`, json("PATCH", body)),
    },
    announcements: {
      list: () => api("/announcements"),
      publish: (body) => api("/announcements", json("POST", body)),
    },
    notifications: {
      list: () => api("/notifications?limit=50"),
      markRead: (id) => api(`/notifications/${id}/read`, { method: "PATCH" }),
      markAllRead: () => api("/notifications/read-all", { method: "POST" }),
    },
    bookmarks: {
      list: () => api("/bookmarks"),
      add: (questionId) =>
        api("/bookmarks", json("POST", { question_id: questionId })),
      remove: (id) => api(`/bookmarks/${id}`, { method: "DELETE" }),
    },
    imports: {
      list: (isAdmin) =>
        api(isAdmin ? "/admin/imports/pdf?limit=100" : "/imports/pdf"),
      upload: (formData) =>
        api("/imports/pdf", { method: "POST", body: formData }),
      review: (id, decision) =>
        api(
          `/imports/pdf/${id}/review`,
          json("POST", { decisions: [decision] }),
        ),
    },
    progress: {
      list: () => api("/progress"),
      setTopicDone: (topicId, done) =>
        api(`/progress/${topicId}`, json("PUT", { done })),
    },
    ai: {
      runTask: (body) => api("/ai/task", json("POST", body)),
    },
  };
}
