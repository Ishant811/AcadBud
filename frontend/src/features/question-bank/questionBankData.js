export const EMPTY = {
  topic_id: "", exam_year: "", exam_type: "", question_no: "", paper_code: "", question_text: "", marks: "", category: "", college: "", image: "", question_type: "descriptive", answer_text: "", solution_text: "",
};
export const EMPTY_OPTIONS = ["A", "B", "C", "D"].map((key) => ({ key, text: "", is_correct: false }));
export const EMPTY_MATRIX = [["", ""], ["", ""]];
export const QUALITY_FILTERS = [
  { value: "all", label: "All loaded", count: (summary) => summary.totalRecords },
  { value: "needs_review", label: "Needs review", count: (summary) => summary.recordsWithIssues },
  { value: "metadata", label: "Paper metadata", count: (summary) => summary.categoryRecords.metadata },
  { value: "structure", label: "Question structure", count: (summary) => summary.categoryRecords.structure },
  { value: "verification", label: "Verification", count: (summary) => summary.categoryRecords.verification },
  { value: "duplicates", label: "Possible duplicates", count: (summary) => summary.categoryRecords.duplicates },
  { value: "mapping", label: "Topic mapping", count: (summary) => summary.categoryRecords.mapping },
];
