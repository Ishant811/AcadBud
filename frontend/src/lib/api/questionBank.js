const json = (method, body) => ({ method, body: JSON.stringify(body) });

export function createQuestionBankApi(api) {
  return {
    studioPapers: () => api("/paper-bank/studio"),
    createPaper: (body) => api("/paper-bank/studio", json("POST", body)),
    paperDraft: (id) => api(`/paper-bank/studio/${id}`),
    stagePaper: (id, revision, file) => {
      const body = new FormData();
      body.append("file", file);
      return api(`/paper-bank/studio/${id}/csv?revision=${revision}`, { method: "POST", body });
    },
    publishPaper: (id, body) => api(`/paper-bank/studio/${id}/publish`, json("POST", body)),
    publishedPapers: (subjectId) => api(`/paper-bank/papers?subject_id=${subjectId}`),
    picker: (ids, includeTopics) => {
      const params = new URLSearchParams({ include_topics: String(includeTopics) });
      for (const id of ids) params.append("subject_id", id);
      return api(`/paper-bank/picker?${params}`);
    },
    paperOutline: (id, subjectId) => api(`/paper-bank/papers/${id}/outline?subject_id=${subjectId}`),
    browse: (params) => api(`/paper-bank/browse?${new URLSearchParams(params)}`),
    listSubjects: () => api("/subjects"),
    getSubjectSyllabus: (subjectId) => api(`/subjects/${subjectId}/syllabus`),
    listQuestions: (params) => api(`/questions?${params.toString()}`),
    uploadImage: (body) => api("/images", { method: "POST", body }),
    createQuestion: (body) => api("/questions", json("POST", body)),
    updateQuestion: (id, body) => api(`/questions/${id}`, json("PATCH", body)),
    updateQuestionVerification: (id, body) => api(`/questions/${id}/verification`, json("PATCH", body)),
    updateQuestionFrequencyVerification: (id, body) => api(`/questions/${id}/frequency-verification`, json("PATCH", body)),
    deleteQuestion: (id) => api(`/questions/${id}`, { method: "DELETE" }),
    listCsvTargets: () => api("/questions/import-csv/targets"),
    previewCsv: (body, selection) => api(`/questions/import-csv?${new URLSearchParams({ ...selection, preview: "true" })}`, { method: "POST", body }),
    importCsv: (body, selection) => api(
      `/questions/import-csv${selection ? `?${new URLSearchParams(selection)}` : ""}`,
      { method: "POST", body },
    ),
  };
}
