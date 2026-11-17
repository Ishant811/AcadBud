import { useRef, useState } from "react";
import { PAGE_LABELS } from "@/app/navigation.js";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  FileQuestion,
  ListChecks,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { API } from "@/lib/config.js";
import { formatDateTime } from "@/lib/format.js";
import { createQuestionStudyContext } from "@/lib/studyCompanionContext.js";
import MathContent from "@/components/MathContent.jsx";
import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";
import {
  PageHeader,
  Action,
  Surface,
  Eyebrow,
  BlankSlate,
  StaleNotice,
  StaleDataNotices,
  Field,
  Tag,
} from "@/components/workspace/WorkspacePageUI.jsx";
import { useRevisionSignals } from "./useRevisionSignals.js";
import { filterSavedQuestions } from "./revisionLibrary.js";

export default function SavedQuestionsPage({ workspace: w }) {
  const {
    bookmarks = [],
    bookmarksLoading,
    bookmarksError,
    bookmarksStale,
    retryBookmarks,
    onRemoveBookmark,
    setPage,
    workspaceApi,
  } = { ...w, onRemoveBookmark: w.removeBookmark };
  const [query, setQuery] = useState("");
  const [revisionView, setRevisionView] = useState("review");
  const {
    revisionDashboard,
    revisionLoading,
    revisionError,
    revisionBusy,
    revisionNotice,
    loadRevisionDashboard,
    rateRevision,
  } = useRevisionSignals(workspaceApi);
  const [subject, setSubject] = useState("all");
  const [sort, setSort] = useState("recent");
  const [attemptFilter, setAttemptFilter] = useState("all");
  const [removingBookmarks, setRemovingBookmarks] = useState({});
  const pendingRemovals = useRef(new Set());
  const subjects = [
    ...new Set(bookmarks.map((item) => item.subject_name).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));
  async function removeSavedQuestion(item) {
    const key = String(item.id);
    if (pendingRemovals.current.has(key)) return;
    pendingRemovals.current.add(key);
    setRemovingBookmarks((state) => ({ ...state, [key]: true }));
    try {
      await onRemoveBookmark?.(item);
    } finally {
      pendingRemovals.current.delete(key);
      setRemovingBookmarks((state) => ({ ...state, [key]: false }));
    }
  }
  const hasActiveRevisionFilters =
    Boolean(query.trim()) ||
    subject !== "all" ||
    sort !== "recent" ||
    attemptFilter !== "all";
  const visible = filterSavedQuestions(bookmarks, {
    query,
    subject,
    sort,
    attemptFilter,
  });

  return (
    <div className="fresh-workspace" data-workspace="revision-queue">
      <PageHeader
        page="bookmarks"
        title={PAGE_LABELS.bookmarks}
        description="Saved questions ready to revisit. Saving a question does not mark it complete or mastered."
        actions={
          <div className="fresh-button-group">
            <Action onClick={() => setPage("quiz-lab", { source: "saved" })}>
              <ListChecks size={15} /> Quiz saved questions
            </Action>
            <div className="fresh-bookmark-count">
              <Bookmark size={17} />
              <strong>
                {bookmarksLoading || bookmarksError ? "—" : bookmarks.length}
              </strong>
              <span>saved</span>
            </div>
          </div>
        }
      />
      <StaleDataNotices
        items={[
          {
            stale: bookmarksStale,
            label: "revision queue",
            retry: retryBookmarks,
          },
        ]}
      />
      <nav
        className="ab-studio-navigation"
        aria-label="Saved question sections"
      >
        <button
          type="button"
          onClick={() => setRevisionView("review")}
          className={revisionView === "review" ? "is-current" : ""}
          aria-pressed={revisionView === "review"}
        >
          Due for revision
        </button>
        <button
          type="button"
          onClick={() => setRevisionView("library")}
          className={revisionView === "library" ? "is-current" : ""}
          aria-pressed={revisionView === "library"}
        >
          Saved library
        </button>
      </nav>
      <Surface
        className="fresh-revision-engine"
        hidden={revisionView !== "review"}
      >
        <div className="fresh-revision-engine-head">
          <div>
            <Eyebrow>SPACED REVISION</Eyebrow>
            <h2>What deserves another look?</h2>
            <p>
              Intervals adapt to your submitted practice and practice quizzes
              attempts. Unverified and written responses are not treated as
              wrong answers.
            </p>
          </div>
          <Action
            variant="outline"
            onClick={() => {
              void loadRevisionDashboard().catch(() => {});
            }}
            disabled={revisionLoading}
          >
            <RefreshCw size={14} />{" "}
            {revisionLoading ? "Refreshing…" : "Refresh signals"}
          </Action>
        </div>
        {revisionNotice && (
          <p className="fresh-revision-feedback" role="status">
            {revisionNotice}
          </p>
        )}
        {revisionError && !revisionDashboard && (
          <BlankSlate
            icon={CircleAlert}
            title="Revision signals unavailable"
            body={revisionError}
            action={
              <Action
                variant="outline"
                onClick={() => {
                  void loadRevisionDashboard().catch(() => {});
                }}
              >
                Retry <RefreshCw size={14} />
              </Action>
            }
          />
        )}
        {revisionLoading && !revisionDashboard ? (
          <WorkspaceLoading
            label="Building your revision queue from recent attempts"
            compact
          />
        ) : !revisionDashboard ? null : (
          <>
            <div className="fresh-revision-engine-metrics">
              <div>
                <span>Due now</span>
                <strong>{revisionDashboard?.summary?.due_count ?? 0}</strong>
                <small>Questions ready to revisit</small>
              </div>
              <div>
                <span>Coming up</span>
                <strong>
                  {revisionDashboard?.summary?.upcoming_count ?? 0}
                </strong>
                <small>Scheduled for a later day</small>
              </div>
              <div>
                <span>Reviewed · 7 days</span>
                <strong>
                  {revisionDashboard?.summary?.reviewed_last_7_days ?? 0}
                </strong>
                <small>Recorded schedule updates</small>
              </div>
            </div>
            {revisionError && revisionDashboard && (
              <StaleNotice
                label="smart revision signals"
                onRetry={() => loadRevisionDashboard()}
              />
            )}
            {revisionDashboard?.due_items?.length > 0 ? (
              <div className="fresh-revision-due-section">
                <div className="fresh-revision-subhead">
                  <div>
                    <h3>Due for review</h3>
                    <p>
                      Revisit the question, then rate how it felt. Your rating
                      changes timing, not answer verification.
                    </p>
                  </div>
                  <Tag tone="clay">
                    {revisionDashboard.due_items.length} shown
                  </Tag>
                </div>
                <div className="fresh-revision-due-list">
                  {revisionDashboard.due_items.map((item) => (
                    <article
                      className="fresh-revision-due-item"
                      key={item.question_id}
                    >
                      <div className="fresh-revision-due-copy">
                        <div className="fresh-revision-tags">
                          <Tag tone="sage">{item.subject_name}</Tag>
                          <Tag>{item.topic_name}</Tag>
                          <Tag
                            tone={
                              item.last_outcome === "incorrect"
                                ? "clay"
                                : "default"
                            }
                          >
                            {String(item.last_outcome || "review").replaceAll(
                              "_",
                              " ",
                            )}
                          </Tag>
                        </div>
                        <MathContent
                          as="div"
                          className="fresh-revision-question"
                        >
                          {item.question_text || "Question text unavailable."}
                        </MathContent>
                        <small>
                          {item.unit_title || "Syllabus topic"}
                          {item.exam_year ? ` · ${item.exam_year}` : ""}
                          {item.question_no ? ` · Q${item.question_no}` : ""}
                        </small>
                      </div>
                      <div className="fresh-revision-rating-actions">
                        <Action
                          variant="quiet"
                          onClick={() =>
                            setPage("papers", {
                              subject_id: item.subject_id,
                              topic_id: item.topic_id,
                            })
                          }
                        >
                          <BookOpen size={14} /> Revisit topic
                        </Action>
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              void rateRevision(item, "again");
                            }}
                            disabled={
                              revisionLoading ||
                              Boolean(revisionError) ||
                              Boolean(revisionBusy[String(item.question_id)])
                            }
                          >
                            Again
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void rateRevision(item, "hard");
                            }}
                            disabled={
                              revisionLoading ||
                              Boolean(revisionError) ||
                              Boolean(revisionBusy[String(item.question_id)])
                            }
                          >
                            Hard
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void rateRevision(item, "good");
                            }}
                            disabled={
                              revisionLoading ||
                              Boolean(revisionError) ||
                              Boolean(revisionBusy[String(item.question_id)])
                            }
                          >
                            Good
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void rateRevision(item, "easy");
                            }}
                            disabled={
                              revisionLoading ||
                              Boolean(revisionError) ||
                              Boolean(revisionBusy[String(item.question_id)])
                            }
                          >
                            Easy
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : (
              <div className="fresh-revision-engine-empty">
                <span>
                  <CheckCircle2 size={18} />
                </span>
                <div>
                  <strong>
                    {revisionDashboard?.topic_recommendations?.length
                      ? "Nothing is due right now."
                      : "Your revision schedule starts with practice."}
                  </strong>
                  <p>
                    {revisionDashboard?.topic_recommendations?.length
                      ? "Keep going; scheduled questions will return when their next interval arrives."
                      : "Submit a few answers in Question Lab or Quiz Lab to start a personal revision schedule."}
                  </p>
                </div>
                <Action variant="outline" onClick={() => setPage("quiz-lab")}>
                  <ListChecks size={14} /> Start a quiz
                </Action>
              </div>
            )}
            {revisionDashboard?.topic_recommendations?.length > 0 && (
              <div className="fresh-revision-topics">
                <div className="fresh-revision-subhead">
                  <div>
                    <h3>Topic signals</h3>
                    <p>
                      Suggestions use recent activity; accuracy requires at
                      least three gradable answers.
                    </p>
                  </div>
                </div>
                <div className="fresh-revision-topic-grid">
                  {revisionDashboard.topic_recommendations
                    .slice(0, 6)
                    .map((topic) => (
                      <article
                        key={topic.topic_id}
                        className="fresh-revision-topic-card"
                      >
                        <div className="fresh-revision-topic-top">
                          <Tag
                            tone={
                              topic.priority === "high"
                                ? "clay"
                                : topic.priority === "medium"
                                  ? "oak"
                                  : "sage"
                            }
                          >
                            {topic.priority} priority
                          </Tag>
                          {topic.accuracy_percent != null &&
                          topic.sample_size_sufficient ? (
                            <strong>{topic.accuracy_percent}%</strong>
                          ) : (
                            <span>Limited data</span>
                          )}
                        </div>
                        <h4>{topic.topic_name}</h4>
                        <small>
                          {topic.subject_name} · {topic.unit_title}
                        </small>
                        <p>{topic.reason}</p>
                        <div className="fresh-revision-topic-footer">
                          <span>
                            {topic.attempts_last_30_days} recent responses
                          </span>
                          <Action
                            variant="quiet"
                            onClick={() =>
                              setPage("quiz-lab", {
                                subject_id: topic.subject_id,
                                topic_id: topic.topic_id,
                              })
                            }
                          >
                            Quiz topic <ArrowRight size={13} />
                          </Action>
                        </div>
                      </article>
                    ))}
                </div>
              </div>
            )}
            <p className="fresh-revision-method-note">
              {revisionDashboard?.method_note ||
                "Recommendations only use information available in your account."}
            </p>
          </>
        )}
      </Surface>
      <Surface
        className="fresh-revision-browser"
        hidden={revisionView !== "library"}
      >
        <div className="fresh-revision-controls">
          <label className="fresh-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a question, topic or paper"
              aria-label="Search saved questions"
            />
          </label>
          <Field label="Subject">
            <WorkspaceSelect
              aria-label="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            >
              <option value="all">All subjects</option>
              {subjects.map((name) => (
                <option value={name} key={name}>
                  {name}
                </option>
              ))}
            </WorkspaceSelect>
          </Field>
          <Field label="Sort">
            <WorkspaceSelect
              aria-label="Sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recent">Recently saved</option>
              <option value="subject">Subject</option>
              <option value="topic">Topic</option>
            </WorkspaceSelect>
          </Field>
          <Field label="Attempt status">
            <WorkspaceSelect
              aria-label="Attempt status"
              value={attemptFilter}
              onChange={(e) => setAttemptFilter(e.target.value)}
            >
              <option value="all">All saved</option>
              <option value="never">Never attempted</option>
              <option value="review">Needs review</option>
              <option value="correct">Last attempt correct</option>
            </WorkspaceSelect>
          </Field>
          <span className="fresh-result-count" role="status" aria-live="polite">
            {bookmarksLoading || bookmarksError
              ? "— results"
              : `${visible.length} results`}
          </span>
          {hasActiveRevisionFilters && (
            <Action
              variant="quiet"
              className="fresh-filter-clear"
              onClick={() => {
                setQuery("");
                setSubject("all");
                setSort("recent");
                setAttemptFilter("all");
              }}
            >
              <X size={14} /> Clear filters
            </Action>
          )}
        </div>
        {bookmarksLoading && !bookmarks.length ? (
          <WorkspaceLoading
            variant="questions"
            label="Loading saved questions"
          />
        ) : bookmarksError && !bookmarks.length ? (
          <BlankSlate
            icon={CircleAlert}
            title="Saved questions unavailable"
            body="Saved questions could not be loaded, so the list cannot be treated as empty."
            action={
              <Action
                variant="outline"
                onClick={() => {
                  void retryBookmarks().catch(() => {});
                }}
              >
                Retry saved questions <RefreshCw size={14} />
              </Action>
            }
          />
        ) : visible.length ? (
          <div className="fresh-revision-list">
            {visible.map((item, i) => (
              <article className="fresh-revision-entry" key={item.id}>
                <div className="fresh-revision-number">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div className="fresh-revision-copy">
                  <div className="fresh-revision-tags">
                    {item.subject_name && (
                      <Tag tone="sage">{item.subject_name}</Tag>
                    )}
                    {item.exam_year && <Tag>{item.exam_year}</Tag>}
                    {item.exam_type && (
                      <Tag>{String(item.exam_type).replaceAll("-", " ")}</Tag>
                    )}
                    {item.question_no && <Tag>Q{item.question_no}</Tag>}
                    {item.marks != null && <Tag>{item.marks} marks</Tag>}
                    {item.category && (
                      <Tag tone={item.category === "pyq" ? "sage" : "oak"}>
                        {item.category === "pyq" ? "Official PYQ" : "Practice"}
                      </Tag>
                    )}
                  </div>
                  <MathContent as="div" className="fresh-revision-question">
                    {item.question_text || "Question text unavailable."}
                  </MathContent>
                  {item.options?.length > 0 && (
                    <ol className="fresh-choice-list" type="A">
                      {item.options.map((option, optionIndex) => (
                        <li key={option.key || optionIndex}>
                          <b>
                            {option.key ||
                              String.fromCharCode(65 + optionIndex)}
                            .
                          </b>{" "}
                          <MathContent>
                            {option.text ?? String(option)}
                          </MathContent>
                        </li>
                      ))}
                    </ol>
                  )}
                  {item.matrix_data?.length > 0 && (
                    <div className="fresh-matrix-table">
                      <table>
                        <tbody>
                          {item.matrix_data.map((row, rowIndex) => (
                            <tr key={rowIndex}>
                              {row.map((cell, cellIndex) => (
                                <td key={cellIndex}>
                                  <MathContent>
                                    {String(cell ?? "")}
                                  </MathContent>
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {item.image_url && (
                    <img
                      className="fresh-question-diagram fresh-revision-diagram"
                      src={
                        String(item.image_url).startsWith("http")
                          ? item.image_url
                          : `${API}${item.image_url}`
                      }
                      alt={`Diagram for ${item.question_no ? `question ${item.question_no}` : "saved question"}`}
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  <small>
                    {item.topic_name || "Topic not specified"}
                    {item.paper_code ? ` · ${item.paper_code}` : ""}
                  </small>
                  <div className="fresh-revision-attempt-status">
                    {Number(item.attempt_count) > 0 ? (
                      <>
                        <Tag
                          tone={
                            item.last_attempt_outcome === "correct"
                              ? "sage"
                              : ["incorrect", "needs_review"].includes(
                                    item.last_attempt_outcome,
                                  )
                                ? "clay"
                                : "default"
                          }
                        >
                          {String(
                            item.last_attempt_outcome || "unverified",
                          ).replaceAll("_", " ")}
                        </Tag>
                        <small>
                          {item.attempt_count} saved attempt
                          {Number(item.attempt_count) === 1 ? "" : "s"}
                          {item.last_attempted_at
                            ? ` · last ${formatDateTime(item.last_attempted_at)}`
                            : ""}
                        </small>
                      </>
                    ) : (
                      <Tag>Not attempted yet</Tag>
                    )}
                  </div>
                </div>
                <div className="fresh-revision-actions">
                  <Action
                    variant="outline"
                    onClick={() =>
                      setPage("papers", {
                        subject_id: item.subject_id || null,
                        topic_id: item.topic_id || null,
                      })
                    }
                    disabled={!item.topic_id}
                  >
                    Open question <ArrowUpRight size={14} />
                  </Action>
                  <Action
                    variant="quiet"
                    onClick={() => {
                      const aiContext = createQuestionStudyContext({
                        question: item,
                        subjectName: item.subject_name,
                        topicName: item.topic_name,
                        sourcePage: "Saved Questions",
                        returnPage: "bookmarks",
                        initialInstruction:
                          "Help me revise the concepts involved in this saved question. Explain the method and suggest what I should review, without presenting an unverified answer as official.",
                      });
                      w.openStudyCompanionWithContext?.(aiContext);
                    }}
                  >
                    <Sparkles size={14} /> Ask Study Assistant
                  </Action>
                  <Action
                    variant="quiet"
                    onClick={() => removeSavedQuestion(item)}
                    disabled={Boolean(removingBookmarks[String(item.id)])}
                  >
                    {removingBookmarks[String(item.id)] ? (
                      <>
                        <RefreshCw size={14} /> Removing…
                      </>
                    ) : (
                      <>
                        <X size={14} /> Remove
                      </>
                    )}
                  </Action>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <BlankSlate
            icon={Bookmark}
            title={
              bookmarks.length
                ? "No saved questions match"
                : "No saved questions yet"
            }
            body={
              bookmarks.length
                ? "Try another search or clear the current filters to find saved work."
                : "Save questions from the Question Bank to collect them here for focused revision."
            }
            action={
              bookmarks.length ? (
                <Action
                  variant="quiet"
                  onClick={() => {
                    setQuery("");
                    setSubject("all");
                    setAttemptFilter("all");
                    setSort("recent");
                  }}
                >
                  Clear filters
                </Action>
              ) : (
                <Action onClick={() => setPage("papers")}>
                  <FileQuestion size={15} /> View Question Bank
                </Action>
              )
            }
          />
        )}
      </Surface>
    </div>
  );
}
