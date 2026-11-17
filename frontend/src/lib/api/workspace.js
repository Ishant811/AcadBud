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
      update: (id, body) => api(`/deadlines/${id}`, json("PATCH", body)),
      remove: (id) => api(`/deadlines/${id}`, { method: "DELETE" }),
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
      list: ({ limit = 50, offset = 0 } = {}) =>
        api(`/notifications?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`),
      markRead: (id) => api(`/notifications/${id}/read`, { method: "PATCH" }),
      markAllRead: () => api("/notifications/read-all", { method: "POST" }),
    },
    bookmarks: {
      list: () => api("/bookmarks"),
      add: (questionId) =>
        api("/bookmarks", json("POST", { question_id: questionId })),
      remove: (id) => api(`/bookmarks/${id}`, { method: "DELETE" }),
    },
    quizzes: {
      create: (body) => api("/quizzes", json("POST", body)),
      active: () => api("/quizzes/active"),
      history: ({ limit = 30, offset = 0 } = {}) => api(`/quizzes/history?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`),
      get: (id) => api(`/quizzes/${encodeURIComponent(id)}`),
      updateAnswer: (attemptId, questionId, body) => api(`/quizzes/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}`, json("PATCH", body)),
      submit: (id) => api(`/quizzes/${encodeURIComponent(id)}/submit`, json("POST", {})),
      results: (id) => api(`/quizzes/${encodeURIComponent(id)}/results`),
    },
    revision: {
      dashboard: ({ limit = 40 } = {}) => api(`/revision?limit=${encodeURIComponent(limit)}`),
      review: (questionId, rating, note) => api(`/revision/${encodeURIComponent(questionId)}/review`, json("POST", { rating, note })),
    },
    flashcards: {
      list: (topicId) => api(`/flashcards${topicId ? `?topic_id=${encodeURIComponent(topicId)}` : ""}`),
      create: (body) => api("/flashcards", json("POST", body)),
      update: (id, body) => api(`/flashcards/${encodeURIComponent(id)}`, json("PATCH", body)),
      review: (id, rating, requestId) => api(`/flashcards/${encodeURIComponent(id)}/review`, json("POST", { rating, request_id: requestId })),
      remove: (id) => api(`/flashcards/${encodeURIComponent(id)}`, { method: "DELETE" }),
    },
    classroom: {
      questions: ({ cohortId, subjectId, search = "", limit = 150 }) => {
        const params = new URLSearchParams({ cohort_id: String(cohortId), subject_id: String(subjectId), limit: String(limit) });
        if (search.trim()) params.set("search", search.trim().slice(0, 100));
        return api(`/classroom/question-bank?${params.toString()}`);
      },
      studentAssessments: () => api("/classroom/assessments"),
      facultyAssessments: () => api("/classroom/faculty/assessments"),
      create: (body) => api("/classroom/assessments", json("POST", body)),
      update: (id, body) => api(`/classroom/assessments/${encodeURIComponent(id)}`, json("PATCH", body)),
      publish: (id) => api(`/classroom/assessments/${encodeURIComponent(id)}/publish`, json("POST", {})),
      close: (id) => api(`/classroom/assessments/${encodeURIComponent(id)}/close`, json("POST", {})),
      start: (id) => api(`/classroom/assessments/${encodeURIComponent(id)}/start`, json("POST", {})),
      results: (id) => api(`/classroom/assessments/${encodeURIComponent(id)}/results`),
    },
    practiceAttempts: {
      record: (body) => api("/practice-attempts", json("POST", body)),
      list: ({ limit = 50, offset = 0, subjectId, topicId, category, outcome } = {}) => {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        if (subjectId != null) params.set("subject_id", String(subjectId));
        if (topicId != null) params.set("topic_id", String(topicId));
        if (category) params.set("category", category);
        if (outcome) params.set("outcome", outcome);
        return api(`/practice-attempts?${params.toString()}`);
      },
      summary: ({ days = 14 } = {}) => api(`/practice-attempts/summary?days=${encodeURIComponent(days)}`),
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
