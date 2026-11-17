import { useMemo } from "react";

import MathContent from "@/components/MathContent.jsx";

import { parseMatrixPreview } from "@/features/question-bank/questionPreview.js";

import { QBTag } from "@/features/question-bank/QuestionBankUI.jsx";

export default function FreshQuestionPreview({ form, options, matrixText, selectedTopic, imageSrc }) {
  const matrixPreview = useMemo(
    () => form.question_type === "matrix" ? parseMatrixPreview(matrixText) : { rows: null, error: "" },
    [form.question_type, matrixText],
  );
  const previewOptions = options.filter((option) => String(option.text || "").trim());
  const hasMatrixContent = Boolean(matrixPreview.rows?.some((row) => row.some((cell) => String(cell ?? "").trim())));
  const hasQuestion = String(form.question_text || "").trim().length > 0;
  return (
    <section className="fresh-question-live-preview" aria-label="Student-facing question preview">
      <div className="fresh-question-preview-heading">
        <div>
          <span className="fresh-overline">STUDENT VIEW / LIVE PREVIEW</span>
          <h3>How this question will appear</h3>
          <p>Formatting preview only. Draft answers and correctness flags are never shown here.</p>
        </div>
        <span className="fresh-preview-status"><span aria-hidden="true" /> Live</span>
      </div>
      <article className="fresh-question-preview-paper">
        <div className="fresh-question-meta-line">
          {form.exam_year && <QBTag>{form.exam_year}</QBTag>}
          {form.exam_type && <span>{String(form.exam_type).replaceAll("-", " ")}</span>}
          {form.paper_code && <span>{form.paper_code}</span>}
          {form.question_no && <span>Q. {form.question_no}</span>}
          {form.marks !== "" && <span>{form.marks} marks</span>}
        </div>
        {selectedTopic && <p className="fresh-question-preview-topic">{selectedTopic.subjectCode} · {selectedTopic.unit} · {selectedTopic.name}</p>}
        {hasQuestion ? (
          <MathContent as="div" className="fresh-question-preview-prompt">{form.question_text}</MathContent>
        ) : (
          <p className="fresh-question-preview-placeholder">Enter the question text to see the formatted preview.</p>
        )}
        {previewOptions.length > 0 && (
          <ol className="fresh-question-preview-options" type="A">
            {previewOptions.map((option, index) => (
              <li key={`${option.key || index}-preview`}>
                <b>{option.key || String.fromCharCode(65 + index)}.</b>
                <MathContent>{option.text}</MathContent>
              </li>
            ))}
          </ol>
        )}
        {form.question_type === "matrix" && (
          matrixPreview.rows ? (
            hasMatrixContent ? (
              <div className="fresh-question-preview-matrix-wrap">
                <table className="fresh-question-preview-matrix"><tbody>
                  {matrixPreview.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>{row.map((cell, cellIndex) => (
                      <td key={cellIndex}><MathContent>{String(cell ?? "")}</MathContent></td>
                    ))}</tr>
                  ))}
                </tbody></table>
              </div>
            ) : <p className="fresh-question-preview-placeholder">Enter values in the matrix editor to preview the table.</p>
          ) : <p className="fresh-question-preview-warning">Matrix preview unavailable: {matrixPreview.error}</p>
        )}
        {imageSrc && <img className="fresh-question-preview-image" src={imageSrc} alt="Question figure preview" />}
        {!hasQuestion && previewOptions.length === 0 && !hasMatrixContent && !imageSrc && (
          <p className="fresh-question-preview-footnote">Your text, choices, matrix and figure will update here as you edit them.</p>
        )}
      </article>
    </section>
  );
}
