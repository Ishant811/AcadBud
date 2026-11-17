import { PAGE_LABELS } from "@/app/navigation.js";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  FileText,
  Layers3,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  PageHeader,
  Action,
  Surface,
  Eyebrow,
  Field,
  Tag,
} from "@/components/workspace/WorkspacePageUI.jsx";
import {
  getStudyRequestLength,
  STUDY_REQUEST_MAX_LENGTH,
} from "@/lib/studyCompanionContext.js";
import StudyResponse from "./StudyResponse.jsx";
import {
  studyResultToText,
  studyQuizQuestionsForCopy,
} from "./studyResponse.js";

export default function StudyAssistantPage({ workspace: w }) {
  const taskOptions = [
    {
      id: "explain",
      title: "Explain a concept",
      body: "Break down difficult material step by step.",
    },
    {
      id: "summarize",
      title: "Summarize notes",
      body: "Create a concise, structured study summary.",
    },
    {
      id: "make_quiz",
      title: "Make a revision quiz",
      body: "Create practice questions from the material you provide.",
    },
  ];
  const {
    aiTask,
    setAiTask,
    aiContent,
    setAiContent,
    aiContext,
    setAiContext,
    aiResult,
    aiResultContext,
    askAI,
    setPage,
    busy,
  } = w;
  const resultTask = aiResult?.task || aiTask;
  const resultText =
    resultTask === "make_quiz"
      ? studyQuizQuestionsForCopy(aiResult?.result)
      : studyResultToText(aiResult?.result);
  const requestLength = getStudyRequestLength(aiContext, aiContent);
  const requestTooLong = requestLength > STUDY_REQUEST_MAX_LENGTH;
  const returnToSource = (source) => {
    if (source?.returnTo?.page)
      setPage(source.returnTo.page, source.returnTo.query || {});
  };
  const removeContext = () => {
    if (
      aiContext?.initialInstruction &&
      aiContent.trim() === aiContext.initialInstruction.trim()
    )
      setAiContent("");
    setAiContext(null);
  };
  return (
    <div className="fresh-workspace" data-workspace="study-companion">
      <PageHeader
        page="ai"
        title={PAGE_LABELS.ai}
        description="Use syllabus or question context when it helps. Review exactly what will be sent, then check the output against your course resources."
      />
      <div className="fresh-ai-layout">
        <aside className="ab-assistant-disclosure">
          <span>
            <Sparkles size={18} />
          </span>
          <div>
            <strong>Work with your course material</strong>
            <p>
              Choose an output and add your material. Gemini processes the
              request; check its response against your sources.
            </p>
          </div>
          <div className="ab-assistant-privacy">
            <ShieldCheck size={16} />
            <span>
              Keep sensitive personal information out of your request.
            </span>
          </div>
        </aside>
        <div className="fresh-ai-main">
          {aiContext ? (
            <Surface
              className="fresh-ai-context-card"
              aria-labelledby="fresh-ai-context-title"
            >
              <div className="fresh-ai-context-head">
                <div>
                  <Eyebrow>
                    ATTACHED CONTEXT / {aiContext.sourcePage || "ACADBUD"}
                  </Eyebrow>
                  <h2 id="fresh-ai-context-title">
                    {aiContext.title || "Study context"}
                  </h2>
                  <p>
                    {aiContext.subtitle ||
                      "Context from another AcadBud workspace."}
                  </p>
                </div>
                <Tag tone="sage">
                  {aiContext.kind === "topic" ? "Syllabus topic" : "Question"}
                </Tag>
              </div>
              <div className="fresh-ai-context-actions">
                {aiContext.returnTo?.page && (
                  <Action
                    variant="outline"
                    onClick={() => returnToSource(aiContext)}
                  >
                    <ArrowLeft size={14} /> Return to source
                  </Action>
                )}
                <Action variant="quiet" onClick={removeContext}>
                  <X size={14} /> Remove context
                </Action>
              </div>
              <details className="fresh-ai-context-source">
                <summary>Review source text sent with the request</summary>
                <pre>{aiContext.material}</pre>
              </details>
              <p className="fresh-ai-context-disclosure">
                This source is included when you generate a response. Answer
                keys and solution text are intentionally excluded from question
                context.
              </p>
            </Surface>
          ) : (
            <div className="fresh-ai-no-context">
              <Sparkles size={16} />
              <span>
                No app context attached. You can paste your own notes or
                material below.
              </span>
            </div>
          )}
          <Surface className="fresh-ai-composer" aria-busy={Boolean(busy)}>
            <div className="fresh-section-title">
              <div>
                <Eyebrow>NEW STUDY REQUEST</Eyebrow>
                <h2>What are you working on?</h2>
              </div>
              <span
                className={`fresh-character-count${requestTooLong ? " is-over-limit" : ""}`}
              >
                {requestLength.toLocaleString()}/
                {STUDY_REQUEST_MAX_LENGTH.toLocaleString()}
              </span>
            </div>
            <div className="fresh-ai-task-grid">
              {taskOptions.map((option) => (
                <button
                  key={option.id}
                  className={aiTask === option.id ? "active" : ""}
                  onClick={() => setAiTask(option.id)}
                  aria-pressed={aiTask === option.id}
                >
                  <span>
                    {option.id === "explain" ? (
                      <Layers3 size={18} />
                    ) : option.id === "summarize" ? (
                      <FileText size={18} />
                    ) : (
                      <Target size={18} />
                    )}
                  </span>
                  <b>{option.title}</b>
                  <small>{option.body}</small>
                </button>
              ))}
            </div>
            <form onSubmit={askAI}>
              <Field
                label={
                  aiContext
                    ? "What would you like to do with this context?"
                    : "Your study material or request"
                }
              >
                <textarea
                  value={aiContent}
                  maxLength={12000}
                  rows={8}
                  onChange={(e) => setAiContent(e.target.value)}
                  required
                  placeholder={
                    aiContext
                      ? "Ask for an explanation, revision outline, examples, or a practice approach…"
                      : "Paste a concept, notes, or a section of course material…"
                  }
                />
              </Field>
              {requestTooLong && (
                <p className="fresh-ai-context-limit" role="alert">
                  Attached context plus your request exceeds the
                  12,000-character API limit. Shorten your instruction or remove
                  the context before generating.
                </p>
              )}
              <div className="fresh-ai-form-footer">
                <small>
                  {aiContext
                    ? "The source text above and your instruction below are sent together."
                    : "Responses can be incomplete or incorrect. Verify important academic details."}
                </small>
                <Action
                  type="submit"
                  disabled={
                    !aiContent.trim() || requestTooLong || Boolean(busy)
                  }
                >
                  {busy ? (
                    <RefreshCw size={16} className="ab-busy-spin" />
                  ) : (
                    <Sparkles size={16} />
                  )}{" "}
                  {busy ? "Generating…" : "Generate study help"}{" "}
                  <ArrowRight size={15} />
                </Action>
              </div>
            </form>
          </Surface>
          {aiResult ? (
            <Surface className="fresh-ai-result">
              <div className="fresh-section-title">
                <div>
                  <Eyebrow>
                    RESPONSE / {aiResult.model || "AI PROVIDER"}
                  </Eyebrow>
                  <h2>Your study output</h2>
                  <p>
                    {aiResult.cached ? "Cached response" : "New response"} ·
                    Check against your source material.
                  </p>
                </div>
                <Action
                  variant="outline"
                  onClick={() => navigator.clipboard?.writeText(resultText)}
                >
                  <Copy size={15} />{" "}
                  {resultTask === "make_quiz" ? "Copy questions" : "Copy text"}
                </Action>
              </div>
              {aiResultContext && (
                <div className="fresh-ai-result-context">
                  <span>
                    Generated with {aiResultContext.sourcePage} context
                  </span>
                  <strong>{aiResultContext.title}</strong>
                  {aiResultContext.subtitle && (
                    <small>{aiResultContext.subtitle}</small>
                  )}
                  {aiResultContext.returnTo?.page && (
                    <Action
                      variant="quiet"
                      onClick={() => returnToSource(aiResultContext)}
                    >
                      <ArrowLeft size={14} /> Return to source
                    </Action>
                  )}
                </div>
              )}
              <StudyResponse task={resultTask} result={aiResult.result} />
            </Surface>
          ) : (
            <div className="fresh-ai-empty">
              <Sparkles size={18} />
              <div>
                <b>Your result appears here</b>
                <span>
                  The response stays in this workspace after generation.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
