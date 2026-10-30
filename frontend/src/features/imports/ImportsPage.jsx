import Select from "@/components/ui/Select.jsx";
import { useState } from "react";
import { FileText, RefreshCw, Upload } from "lucide-react";
import { EmptyState, PanelHeader } from "@/components/shared/Primitives.jsx";
import { formatDateTime } from "@/lib/format.js";

export function ImportsPage({
  jobs,
  consent,
  setConsent,
  onUpload,
  onRefresh,
  isAdmin,
  onReview,
}) {
  return (
    <div className="page-stack imports-page nook-page-rebuild" data-workspace="pdf-imports">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">PAPER IMPORT</span>
          <h2>Bring a paper into AcadBud.</h2>
          <p>
            Draft questions stay private and are never published without human
            review.
          </p>
        </div>
        <button className="btn btn-quiet" type="button" onClick={onRefresh}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh jobs
        </button>
      </div>
      <section className="panel upload-panel">
        <div className="upload-symbol"><Upload size={20} aria-hidden="true" /></div>
        <h2>Upload a question paper</h2>
        <p>PDF only · Up to 10 MB · Maximum 80 pages</p>
        <form onSubmit={onUpload}>
          <label className="upload-drop">
            <span className="upload-file-icon"><FileText size={19} aria-hidden="true" /></span>
            <b>Choose a PDF file</b>
            <small>
              Scanned PDFs can be OCR-processed when the worker has OCR extras
              enabled.
            </small>
            <input
              type="file"
              name="file"
              accept="application/pdf,.pdf"
              required
            />
          </label>
          <label className="consent-check">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              required
            />
            <span>
              I understand the PDF's extracted text may be sent to Gemini to
              draft question candidates, and I will review the output before
              using it.
            </span>
          </label>
          <button className="btn btn-primary" disabled={!consent}>
            Upload and queue PDF →
          </button>
        </form>
      </section>
      <section className="panel">
        <PanelHeader
          title="Your import jobs"
          subtitle="Your uploads are private; platform admins can review pending drafts across accounts."
        />
        <div className="import-job-list">
          {jobs.length ? (
            jobs.map((job) => (
              <article className="import-job import-job-expanded" key={job.id}>
                <span className="file-icon"><FileText size={17} aria-hidden="true" /></span>
                <div className="import-job-copy">
                  <b>{job.original_filename}</b>
                  <small>
                    Added {formatDateTime(job.created_at)}
                    {isAdmin && job.user_email
                      ? ` · uploaded by ${job.user_email}`
                      : ""}
                  </small>
                  {job.error_message && (
                    <p className="error-copy">{job.error_message}</p>
                  )}
                  {job.result_summary && (
                    <p>
                      {job.result_summary.questions?.length || 0} candidate
                      questions ·{" "}
                      {job.result_summary.used_ocr ? "OCR used · " : ""}
                      {job.status === "needs_review"
                        ? "review required"
                        : job.status.replaceAll("_", " ")}
                    </p>
                  )}
                  {job.status === "needs_review" && (
                    <div className="candidate-list">
                      {(job.result_summary?.questions || []).map(
                        (candidate, index) => (
                          <CandidateReview
                            key={index}
                            candidate={candidate}
                            index={index}
                            isAdmin={isAdmin}
                            onReview={(decision) => onReview(job, decision)}
                          />
                        ),
                      )}
                    </div>
                  )}
                </div>
                <span className={`status-pill status-${job.status}`}>
                  {job.status.replaceAll("_", " ")}
                </span>
              </article>
            ))
          ) : (
            <EmptyState
              title="No imports yet"
              text="Uploaded PDFs will appear here with their processing status."
            />
          )}
        </div>
      </section>
    </div>
  );
}

export function CandidateReview({ candidate, index, isAdmin, onReview }) {
  const [expanded, setExpanded] = useState(false);
  const [topicId, setTopicId] = useState("");
  const [year, setYear] = useState(candidate.exam_year ?? "");
  const [examType, setExamType] = useState(candidate.exam_type ?? "");
  const [questionNo, setQuestionNo] = useState(candidate.question_no ?? "");
  const [marks, setMarks] = useState(candidate.marks ?? "");
  const [text, setText] = useState(candidate.question_text || "");
  const [category, setCategory] = useState(candidate.category ?? "");
  const [college, setCollege] = useState("");
  if (candidate.review_status)
    return (
      <div className="candidate-row">
        <div>
          <b>Candidate {index + 1}</b>
          <p>{candidate.question_text}</p>
        </div>
        <span className="status-pill">{candidate.review_status}</span>
      </div>
    );
  return (
    <div className="candidate-review">
      <button
        type="button"
        className="candidate-toggle"
        onClick={() => setExpanded(!expanded)}
      >
        <span>
          <b>Candidate {index + 1}</b>
          <small>
            {candidate.page_reference
              ? `Page ${candidate.page_reference} · `
              : ""}
            {candidate.marks != null ? `${candidate.marks} marks · ` : ""}Click
            to review
          </small>
          <p>{candidate.question_text || "No extracted text"}</p>
        </span>
        <span>{expanded ? "−" : "+"}</span>
      </button>
      {expanded && isAdmin && (
        <form
          className="candidate-form"
          onSubmit={(e) => {
            e.preventDefault();
            onReview({
              candidate_index: index,
              accepted: true,
              topic_id: Number(topicId),
              exam_year: Number(year),
              exam_type: examType,
              question_no: questionNo,
              question_text: text,
              marks: Number(marks),
              category,
              college: category === "practice" ? college : null,
            });
          }}
        >
          <label className="field-label">
            Question text
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows="3"
              required
            />
          </label>
          <div className="form-grid">
            <label className="field-label">
              Topic ID
              <input
                type="number"
                min="1"
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                required
              />
            </label>
            <label className="field-label">
              Exam year
              <input
                type="number"
                min="1990"
                max="2100"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                required
              />
            </label>
            <label className="field-label">
              Question no.
              <input
                value={questionNo}
                onChange={(e) => setQuestionNo(e.target.value)}
                required
              />
            </label>
            <label className="field-label">
              Marks
              <input
                type="number"
                min="0"
                max="100"
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                required
              />
            </label>
            <label className="field-label">
              Exam type
              <Select
                value={examType}
                onChange={(e) => setExamType(e.target.value)}
                required
              >
                <option value="" disabled>Select verified exam type</option>
                <option value="mid-sem">Mid-sem</option>
                <option value="end-sem">End-sem</option>
                <option value="quiz">Quiz</option>
                <option value="class-test">Class test</option>
              </Select>
            </label>
            <label className="field-label">
              Category
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
              >
                <option value="" disabled>Select question category</option>
                <option value="pyq">Official PYQ</option>
                <option value="practice">Practice</option>
              </Select>
            </label>
            {category === "practice" && (
              <label className="field-label">
                College
                <input
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  required
                />
              </label>
            )}
          </div>
          <div className="button-row">
            <button
              className="btn btn-primary"
              disabled={!topicId || !text.trim()}
            >
              Approve and add question
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() =>
                onReview({ candidate_index: index, accepted: false })
              }
            >
              Reject candidate
            </button>
          </div>
        </form>
      )}
      {expanded && !isAdmin && (
        <p className="form-hint">
          An authorized reviewer must approve this candidate before it enters
          the shared question bank.
        </p>
      )}
    </div>
  );
}
