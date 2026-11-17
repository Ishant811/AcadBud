import { useState } from "react";
import { PAGE_LABELS } from "@/app/navigation.js";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  FileQuestion,
  FileText,
  RefreshCw,
  Upload,
} from "lucide-react";
import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";
import {
  PageHeader,
  Action,
  Surface,
  Eyebrow,
  Field,
  Tag,
  BlankSlate,
  StaleDataNotices,
} from "@/components/workspace/WorkspacePageUI.jsx";
import MathContent from "@/components/MathContent.jsx";
import { formatDateTime } from "@/lib/format.js";
import { useReviewTopics } from "./useReviewTopics.js";

export default function PaperImportsPage({ workspace: w }) {
  const {
    imports = [],
    importsLoading,
    importsError,
    importsStale,
    retryImports,
    consent,
    setConsent,
    uploadPDF,
    loadImports,
    context,
    runAction,
    workspaceApi,
    questionBankApi,
  } = w;
  const isAdmin = Boolean(context?.is_platform_admin);
  const [expanded, setExpanded] = useState({});
  const [candidateCategories, setCandidateCategories] = useState({});
  const [candidateColleges, setCandidateColleges] = useState({});
  const {
    reviewTopics,
    reviewTopicsLoading,
    reviewTopicsError,
    loadReviewTopics,
  } = useReviewTopics({ questionBankApi, isAdmin });

  return (
    <div className="fresh-workspace" data-workspace="paper-intake">
      <PageHeader
        page="imports"
        title={PAGE_LABELS.imports}
        description="PDF extraction creates private candidates. Nothing enters the shared question bank without an authorized human review."
        actions={
          <Action
            variant="outline"
            onClick={() => {
              void loadImports().catch(() => {});
            }}
          >
            <RefreshCw size={15} /> Refresh jobs
          </Action>
        }
      />
      <StaleDataNotices
        items={[
          { stale: importsStale, label: "import history", retry: retryImports },
        ]}
      />
      <div className="ab-intake-process" aria-label="Paper import stages">
        <div>
          <span>01</span>
          <b>Upload a paper</b>
          <small>Choose a PDF you can share</small>
        </div>
        <ChevronRight size={16} />
        <div>
          <span>02</span>
          <b>Extract questions</b>
          <small>Track the processing status</small>
        </div>
        <ChevronRight size={16} />
        <div>
          <span>03</span>
          <b>Review the drafts</b>
          <small>Check each question before use</small>
        </div>
      </div>
      <div className="fresh-intake-layout">
        <Surface className="fresh-upload-station">
          <span className="fresh-upload-glyph">
            <Upload size={22} />
          </span>
          <Eyebrow>INGESTION WORKFLOW</Eyebrow>
          <h2>Upload your paper</h2>
          <p>
            PDF only · up to 10 MB · maximum 80 pages. Scanned papers need OCR
            support.
          </p>
          <form onSubmit={uploadPDF}>
            <label className="fresh-file-drop">
              <FileText size={22} />
              <b>Select a PDF file</b>
              <span>Choose a local file to queue for processing.</span>
              <input
                type="file"
                name="file"
                accept="application/pdf,.pdf"
                required
              />
            </label>
            <label className="fresh-consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                required
              />
              <span>
                I understand extracted text may be sent to Gemini to draft
                question candidates, and I will review the output before use.
              </span>
            </label>
            <Action type="submit" disabled={!consent}>
              <Upload size={15} /> Upload and queue PDF
            </Action>
          </form>
        </Surface>
        <div className="fresh-import-queue">
          <Surface>
            <div className="fresh-section-title">
              <div>
                <Eyebrow>JOB HISTORY</Eyebrow>
                <h2>Processing queue</h2>
                <p>
                  {isAdmin
                    ? "Platform admins can review pending drafts across accounts."
                    : "Your uploads are private to your account."}
                </p>
              </div>
              <Tag>
                {importsLoading || importsError
                  ? "— jobs"
                  : `${imports.length} jobs`}
              </Tag>
            </div>
            {importsLoading && !imports.length ? (
              <WorkspaceLoading
                variant="table"
                label="Loading import history"
              />
            ) : importsError && !imports.length ? (
              <BlankSlate
                icon={CircleAlert}
                title="Import history unavailable"
                body="The request failed, so AcadBud cannot confirm whether any PDFs have been queued."
                action={
                  <Action
                    variant="outline"
                    onClick={() => {
                      void retryImports().catch(() => {});
                    }}
                  >
                    Retry history <RefreshCw size={14} />
                  </Action>
                }
              />
            ) : imports.length ? (
              imports.map((job) => {
                const summary =
                  job.result_summary && typeof job.result_summary === "object"
                    ? job.result_summary
                    : {};
                const candidates = Array.isArray(summary.questions)
                  ? summary.questions
                  : [];
                const warnings = Array.isArray(summary.warnings)
                  ? summary.warnings
                      .filter((item) => typeof item === "string" && item.trim())
                      .slice(0, 10)
                  : [];
                const sourcePages = Array.isArray(summary.source_pages)
                  ? [
                      ...new Set(
                        summary.source_pages.filter(
                          (page) => Number.isInteger(page) && page > 0,
                        ),
                      ),
                    ].sort((a, b) => a - b)
                  : [];
                return (
                  <article className="fresh-import-job" key={job.id}>
                    <div className="fresh-import-job-icon">
                      <FileText size={17} />
                    </div>
                    <div className="fresh-import-job-main">
                      <div className="fresh-import-title-row">
                        <b>{job.original_filename}</b>
                        <Tag
                          tone={
                            job.status === "needs_review" ||
                            job.status === "failed"
                              ? "clay"
                              : job.status === "imported" ||
                                  job.status === "reviewed"
                                ? "sage"
                                : "default"
                          }
                        >
                          {String(job.status || "unknown").replaceAll("_", " ")}
                        </Tag>
                      </div>
                      <small>
                        Added {formatDateTime(job.created_at)}
                        {isAdmin && job.user_email
                          ? ` · ${job.user_email}`
                          : ""}
                      </small>
                      {job.error_message && (
                        <p className="fresh-inline-error" role="alert">
                          {job.error_message}
                        </p>
                      )}
                      {job.result_summary && (
                        <p>
                          {candidates.length}{" "}
                          {candidates.length === 1 ? "candidate" : "candidates"}{" "}
                          · {summary.used_ocr ? "OCR used · " : ""}
                          {job.status === "needs_review"
                            ? "human review required"
                            : String(job.status).replaceAll("_", " ")}
                        </p>
                      )}
                      {summary.text_truncated === true && (
                        <div className="fresh-import-warning" role="alert">
                          <b>Extraction input was truncated.</b>
                          <span>
                            Only the beginning of the extracted text was sent
                            for candidate drafting. Later pages may be missing;
                            check the original PDF before approving or treating
                            this list as complete.
                          </span>
                        </div>
                      )}
                      {warnings.length > 0 && (
                        <div className="fresh-import-extraction-warnings">
                          <b>Extraction warnings</b>
                          <ul>
                            {warnings.map((warning, index) => (
                              <li key={`${job.id}-warning-${index}`}>
                                {warning}
                              </li>
                            ))}
                          </ul>
                          {Array.isArray(summary.warnings) &&
                            summary.warnings.filter(
                              (item) => typeof item === "string" && item.trim(),
                            ).length > warnings.length && (
                              <small>
                                Additional warnings omitted from this summary.
                              </small>
                            )}
                        </div>
                      )}
                      {sourcePages.length > 0 && (
                        <p className="fresh-import-source-pages">
                          <b>Pages reported by extraction:</b>{" "}
                          {sourcePages.join(", ")}
                        </p>
                      )}
                      {job.status === "needs_review" && (
                        <div className="fresh-candidate-stack">
                          {candidates.length === 0 ? (
                            <BlankSlate
                              icon={FileQuestion}
                              title="No question candidates extracted"
                              body="The worker returned no reviewable questions for this PDF. Check the extraction warnings and original document; nothing has been added to the shared question bank."
                            />
                          ) : (
                            candidates.map((candidate, index) => {
                              const key = `${job.id}-${index}`;
                              const expandedNow = Boolean(expanded[key]);
                              const status = String(
                                candidate.review_status || "",
                              ).toLowerCase();
                              return (
                                <section className="fresh-candidate" key={key}>
                                  <button
                                    className="fresh-candidate-head"
                                    type="button"
                                    onClick={() =>
                                      setExpanded((state) => ({
                                        ...state,
                                        [key]: !state[key],
                                      }))
                                    }
                                    aria-expanded={expandedNow}
                                  >
                                    <span>
                                      <b>Candidate {index + 1}</b>
                                      <small>
                                        {candidate.page_reference
                                          ? `Page ${candidate.page_reference} · `
                                          : "Page not identified · "}
                                        {candidate.marks != null
                                          ? `${candidate.marks} marks · `
                                          : "Marks not identified · "}
                                        {candidate.review_status ||
                                          "Review needed"}
                                      </small>
                                    </span>
                                    <ChevronDown size={15} />
                                  </button>
                                  {candidate.review_status ? (
                                    expandedNow ? (
                                      <div className="fresh-reviewed-candidate">
                                        <Tag
                                          tone={
                                            status === "accepted"
                                              ? "sage"
                                              : status === "rejected"
                                                ? "clay"
                                                : "default"
                                          }
                                        >
                                          {String(
                                            candidate.review_status,
                                          ).replaceAll("_", " ")}
                                        </Tag>
                                        <MathContent
                                          as="div"
                                          className="fresh-candidate-math-preview"
                                        >
                                          {candidate.question_text ||
                                            "No extracted question text."}
                                        </MathContent>
                                        {candidate.imported_question_id !=
                                          null && (
                                          <small>
                                            Added as question #
                                            {candidate.imported_question_id}.
                                          </small>
                                        )}
                                        {status === "rejected" && (
                                          <small>
                                            Not added to the shared question
                                            bank.
                                          </small>
                                        )}
                                      </div>
                                    ) : null
                                  ) : expandedNow && isAdmin ? (
                                    <div className="fresh-candidate-review-body">
                                      <div className="fresh-candidate-draft-preview">
                                        <Eyebrow>
                                          EXTRACTED DRAFT / REVIEW BEFORE IMPORT
                                        </Eyebrow>
                                        <MathContent
                                          as="div"
                                          className="fresh-candidate-math-preview"
                                        >
                                          {candidate.question_text ||
                                            "No extracted question text."}
                                        </MathContent>
                                        {candidate.page_reference && (
                                          <small>
                                            Page reference reported by
                                            extraction:{" "}
                                            {candidate.page_reference}
                                          </small>
                                        )}
                                      </div>
                                      <form
                                        className="fresh-candidate-form"
                                        onSubmit={(event) => {
                                          event.preventDefault();
                                          const form = new FormData(
                                            event.currentTarget,
                                          );
                                          runAction(
                                            () =>
                                              workspaceApi.imports.review(
                                                job.id,
                                                {
                                                  candidate_index: index,
                                                  accepted: true,
                                                  topic_id: Number(
                                                    form.get("topic_id"),
                                                  ),
                                                  exam_year: Number(
                                                    form.get("exam_year"),
                                                  ),
                                                  exam_type:
                                                    form.get("exam_type"),
                                                  question_no:
                                                    form.get("question_no"),
                                                  question_text:
                                                    form.get("question_text"),
                                                  marks: Number(
                                                    form.get("marks"),
                                                  ),
                                                  category:
                                                    form.get("category"),
                                                  college:
                                                    form.get("category") ===
                                                    "practice"
                                                      ? String(
                                                          form.get("college") ||
                                                            "",
                                                        ).trim()
                                                      : null,
                                                },
                                              ),
                                            "Candidate approved and question added.",
                                          ).then(loadImports);
                                        }}
                                      >
                                        <Field label="Question text">
                                          <textarea
                                            name="question_text"
                                            rows="3"
                                            required
                                            defaultValue={
                                              candidate.question_text || ""
                                            }
                                          />
                                        </Field>
                                        <Field
                                          label="Canonical syllabus topic"
                                          hint="Choose a real topic from the current catalogue; the numeric ID is submitted automatically."
                                        >
                                          <WorkspaceSelect
                                            aria-label="Canonical syllabus topic"
                                            name="topic_id"
                                            defaultValue=""
                                            required
                                            disabled={
                                              reviewTopicsLoading ||
                                              Boolean(reviewTopicsError) ||
                                              !reviewTopics.length
                                            }
                                          >
                                            <option value="" disabled>
                                              {reviewTopicsLoading
                                                ? "Loading canonical topics…"
                                                : reviewTopicsError
                                                  ? "Topic catalogue unavailable"
                                                  : reviewTopics.length
                                                    ? "Choose a syllabus topic"
                                                    : "No canonical topics available"}
                                            </option>
                                            {reviewTopics.map((topic) => (
                                              <option
                                                key={topic.id}
                                                value={topic.id}
                                              >
                                                {[
                                                  topic.subjectCode,
                                                  topic.subjectName,
                                                  topic.unit,
                                                  topic.name,
                                                ]
                                                  .filter(Boolean)
                                                  .join(" · ")}
                                              </option>
                                            ))}
                                          </WorkspaceSelect>
                                        </Field>
                                        {reviewTopicsError && (
                                          <div
                                            className="fresh-import-topic-error"
                                            role="alert"
                                          >
                                            <span>{reviewTopicsError}</span>
                                            <Action
                                              variant="outline"
                                              onClick={() => {
                                                void loadReviewTopics().catch(
                                                  () => {},
                                                );
                                              }}
                                              disabled={reviewTopicsLoading}
                                            >
                                              Retry topic list{" "}
                                              <RefreshCw size={13} />
                                            </Action>
                                          </div>
                                        )}
                                        {!reviewTopicsLoading &&
                                          !reviewTopicsError &&
                                          !reviewTopics.length && (
                                            <p
                                              className="fresh-review-note"
                                              role="status"
                                            >
                                              No canonical topics are available
                                              in this catalogue. Candidate
                                              approval is disabled until a valid
                                              topic can be selected.
                                            </p>
                                          )}
                                        <div className="fresh-form-grid">
                                          <Field label="Exam year">
                                            <input
                                              name="exam_year"
                                              type="number"
                                              min="1990"
                                              max="2100"
                                              defaultValue={
                                                candidate.exam_year ?? ""
                                              }
                                              required
                                            />
                                          </Field>
                                          <Field label="Question no.">
                                            <input
                                              name="question_no"
                                              maxLength="10"
                                              defaultValue={
                                                candidate.question_no ?? ""
                                              }
                                              required
                                            />
                                          </Field>
                                          <Field label="Marks">
                                            <input
                                              name="marks"
                                              type="number"
                                              min="0"
                                              max="100"
                                              defaultValue={
                                                candidate.marks ?? ""
                                              }
                                              required
                                            />
                                          </Field>
                                          <Field label="Exam type">
                                            <WorkspaceSelect
                                              aria-label="Exam type"
                                              name="exam_type"
                                              defaultValue={
                                                candidate.exam_type || ""
                                              }
                                              required
                                            >
                                              <option value="" disabled>
                                                Select verified type
                                              </option>
                                              <option value="end-sem">
                                                End-sem
                                              </option>
                                              <option value="mid-sem">
                                                Mid-sem
                                              </option>
                                              <option value="quiz">Quiz</option>
                                              <option value="class-test">
                                                Class test
                                              </option>
                                            </WorkspaceSelect>
                                          </Field>
                                          <Field label="Category">
                                            <WorkspaceSelect
                                              aria-label="Category"
                                              name="category"
                                              value={
                                                candidateCategories[key] || ""
                                              }
                                              onChange={(event) =>
                                                setCandidateCategories(
                                                  (state) => ({
                                                    ...state,
                                                    [key]: event.target.value,
                                                  }),
                                                )
                                              }
                                              required
                                            >
                                              <option value="" disabled>
                                                Select question category
                                              </option>
                                              <option value="pyq">
                                                Official PYQ
                                              </option>
                                              <option value="practice">
                                                Practice
                                              </option>
                                            </WorkspaceSelect>
                                          </Field>
                                          {candidateCategories[key] ===
                                            "practice" && (
                                            <Field
                                              label="College name"
                                              hint="Required to keep college practice questions scoped correctly."
                                            >
                                              <input
                                                name="college"
                                                maxLength="100"
                                                value={
                                                  candidateColleges[key] || ""
                                                }
                                                onChange={(event) =>
                                                  setCandidateColleges(
                                                    (state) => ({
                                                      ...state,
                                                      [key]: event.target.value,
                                                    }),
                                                  )
                                                }
                                                required
                                              />
                                            </Field>
                                          )}
                                        </div>
                                        <div className="fresh-form-actions">
                                          <Action
                                            type="submit"
                                            disabled={
                                              reviewTopicsLoading ||
                                              Boolean(reviewTopicsError) ||
                                              !reviewTopics.length
                                            }
                                          >
                                            <Check size={14} /> Approve & add
                                          </Action>
                                          <Action
                                            variant="quiet"
                                            onClick={() =>
                                              runAction(
                                                () =>
                                                  workspaceApi.imports.review(
                                                    job.id,
                                                    {
                                                      candidate_index: index,
                                                      accepted: false,
                                                    },
                                                  ),
                                                "Candidate rejected.",
                                              ).then(loadImports)
                                            }
                                          >
                                            Reject
                                          </Action>
                                        </div>
                                      </form>
                                    </div>
                                  ) : expandedNow ? (
                                    <div className="fresh-candidate-review-body">
                                      <MathContent
                                        as="div"
                                        className="fresh-candidate-math-preview"
                                      >
                                        {candidate.question_text ||
                                          "No extracted question text."}
                                      </MathContent>
                                      <p className="fresh-review-note">
                                        An authorized platform administrator
                                        must approve this candidate before it
                                        enters the shared question bank.
                                      </p>
                                    </div>
                                  ) : null}
                                </section>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            ) : (
              <BlankSlate
                icon={FileText}
                title="No imported papers yet"
                body="Your upload history and processing outcomes will appear here."
              />
            )}
          </Surface>
        </div>
      </div>
    </div>
  );
}
