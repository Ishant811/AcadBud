import { PAGE_LABELS } from "@/app/navigation.js";
import { WorkspaceHeading, WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";

import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CircleAlert } from "lucide-react";

import QuizBuilder from "./QuizBuilder.jsx";
import QuizTaking from "./QuizTaking.jsx";
import QuizResults from "./QuizResults.jsx";
export default function QuizLab({ workspace }) {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [activeLoading, setActiveLoading] = useState(false);
  const [activeError, setActiveError] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [result, setResult] = useState(null);

  const reloadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const response = await workspace.workspaceApi.quizzes.history({
        limit: 30,
        offset: 0,
      });
      setHistory(response.items || []);
      setHistoryError(false);
    } catch {
      setHistoryError(true);
    } finally {
      setHistoryLoading(false);
    }
  }, [workspace.workspaceApi.quizzes]);

  useEffect(() => {
    void reloadHistory();
  }, [reloadHistory]);

  useEffect(() => {
    let cancelled = false;
    if (!attemptId) {
      setActiveAttempt(null);
      setResult(null);
      setActiveLoading(false);
      setActiveError("");
      return undefined;
    }
    setActiveLoading(true);
    setActiveError("");
    setResult(null);
    workspace.workspaceApi.quizzes
      .get(attemptId)
      .then(async (attempt) => {
        if (cancelled) return;
        if (attempt.status === "in_progress") {
          setActiveAttempt(attempt);
        } else {
          setActiveAttempt(null);
          const results =
            await workspace.workspaceApi.quizzes.results(attemptId);
          if (!cancelled) setResult(results);
        }
      })
      .catch((error) => {
        if (!cancelled)
          setActiveError(error?.message || "This quiz could not be opened.");
      })
      .finally(() => {
        if (!cancelled) setActiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attemptId, workspace.workspaceApi.quizzes]);

  const [serverActive, setServerActive] = useState(null);
  const [serverActiveLoading, setServerActiveLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    workspace.workspaceApi.quizzes
      .active()
      .then((attempt) => {
        if (!cancelled) setServerActive(attempt);
      })
      .catch(() => {
        if (!cancelled) setServerActive(null);
      })
      .finally(() => {
        if (!cancelled) setServerActiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.workspaceApi.quizzes, attemptId]);

  const openAttempt = (id) => navigate(`/quiz-lab/${encodeURIComponent(id)}`);
  const openHistory = () => {
    setResult(null);
    setActiveAttempt(null);
    navigate("/quiz-lab");
    void reloadHistory();
  };
  const handleResult = (payload) => {
    setResult(payload);
    setActiveAttempt(null);
    setServerActive(null);
    void reloadHistory();
  };

  return (
    <div
      className="fresh-workspace fresh-quiz-workspace"
      data-workspace="quiz-lab"
    >
      <WorkspaceHeading
        eyebrow="PRACTICE / ASSESSMENTS"
        title={
          result
            ? "Quiz results"
            : activeAttempt
              ? "Quiz in progress"
              : PAGE_LABELS["quiz-lab"]
        }
        description={
          result
            ? "Review your answers and decide what to practise next."
            : activeAttempt
              ? "Work through each question. Your answers save as you go."
              : "Build a focused test from your course questions."
        }
        actions={
          (result || activeAttempt) && (
            <button
              type="button"
              className="fresh-quiz-button is-outline"
              onClick={() => {
                setResult(null);
                setActiveAttempt(null);
                navigate("/quiz-lab");
              }}
            >
              <ArrowLeft size={15} /> Quiz home
            </button>
          )
        }
      />
      {activeLoading && (
        <WorkspaceLoading variant="questions" label="Restoring your quiz session" />
      )}
      {activeError && (
        <section className="fresh-quiz-inline-error" role="alert">
          <CircleAlert size={17} />
          {activeError}
          <button type="button" onClick={() => navigate("/quiz-lab")}>
            Return to practice quizzes
          </button>
        </section>
      )}
      {!activeLoading && !activeError && result && (
        <QuizResults
          result={result}
          workspace={workspace}
          onNewQuiz={() => {
            setResult(null);
            navigate("/quiz-lab");
          }}
          onOpenHistory={openHistory}
        />
      )}
      {!activeLoading &&
        !activeError &&
        activeAttempt &&
        activeAttempt.status === "in_progress" && (
          <QuizTaking
            key={activeAttempt.id}
            attempt={activeAttempt}
            workspace={workspace}
            onResult={handleResult}
            onBackToBuilder={() => navigate("/quiz-lab")}
          />
        )}
      {!activeLoading && !activeError && !result && !activeAttempt && (
        <QuizBuilder
          workspace={workspace}
          attempt={serverActiveLoading ? null : serverActive}
          onResume={openAttempt}
          history={history}
          historyLoading={historyLoading || serverActiveLoading}
          historyError={historyError}
          onOpenHistory={openAttempt}
        />
      )}
    </div>
  );
}
