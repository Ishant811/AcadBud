import { useCallback, useEffect, useRef, useState } from "react";

export function useRevisionSignals(workspaceApi) {
  const [revisionDashboard, setRevisionDashboard] = useState(null);
  const [revisionLoading, setRevisionLoading] = useState(true);
  const [revisionError, setRevisionError] = useState("");
  const [revisionBusy, setRevisionBusy] = useState({});
  const [revisionNotice, setRevisionNotice] = useState("");
  const generation = useRef(0);
  const pendingRatings = useRef(new Set());

  const loadRevisionDashboard = useCallback(async () => {
    const request = ++generation.current;
    setRevisionLoading(true);
    setRevisionError("");
    try {
      const payload = await workspaceApi.revision.dashboard({ limit: 40 });
      const metrics = ["due_count", "upcoming_count", "reviewed_last_7_days"];
      if (
        !payload ||
        !Array.isArray(payload.due_items) ||
        !Array.isArray(payload.topic_recommendations) ||
        metrics.some(
          (name) =>
            !Number.isFinite(payload.summary?.[name]) ||
            payload.summary[name] < 0,
        )
      ) {
        throw new Error(
          "Revision signals returned an unexpected response. Please retry.",
        );
      }
      if (request === generation.current) {
        setRevisionDashboard(payload);
        setRevisionNotice("");
      }
      return payload;
    } catch (error) {
      if (request === generation.current)
        setRevisionError(
          error?.message || "Smart revision could not be loaded.",
        );
      throw error;
    } finally {
      if (request === generation.current) setRevisionLoading(false);
    }
  }, [workspaceApi]);

  useEffect(() => {
    void loadRevisionDashboard().catch(() => {});
    return () => {
      generation.current++;
    };
  }, [loadRevisionDashboard]);

  async function rateRevision(item, rating) {
    const key = String(item.question_id);
    if (pendingRatings.current.has(key) || revisionLoading || revisionError)
      return;
    pendingRatings.current.add(key);
    setRevisionBusy((state) => ({ ...state, [key]: true }));
    setRevisionNotice("");
    let saved = false;
    try {
      await workspaceApi.revision.review(item.question_id, rating);
      saved = true;
      await loadRevisionDashboard();
      setRevisionNotice(
        rating === "again"
          ? "This question is scheduled for another look tomorrow."
          : "Revision interval updated.",
      );
    } catch (error) {
      setRevisionNotice(
        saved
          ? "Your rating was saved, but revision signals could not refresh. Retry the refresh before rating again."
          : error?.message || "Your revision schedule could not be updated.",
      );
    } finally {
      pendingRatings.current.delete(key);
      setRevisionBusy((state) => ({ ...state, [key]: false }));
    }
  }

  return {
    revisionDashboard,
    revisionLoading,
    revisionError,
    revisionBusy,
    revisionNotice,
    loadRevisionDashboard,
    rateRevision,
  };
}
