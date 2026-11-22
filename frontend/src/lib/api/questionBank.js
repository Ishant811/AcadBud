const json = (method, body) => ({ method, body: JSON.stringify(body) });

export function createQuestionBankApi(api) {
  return {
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
