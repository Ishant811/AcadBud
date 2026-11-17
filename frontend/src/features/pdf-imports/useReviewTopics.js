import { useCallback, useEffect, useRef, useState } from "react";

export function useReviewTopics({ questionBankApi, isAdmin }) {
  const [reviewTopics, setReviewTopics] = useState([]);
  const [reviewTopicsLoading, setReviewTopicsLoading] = useState(false);
  const [reviewTopicsError, setReviewTopicsError] = useState("");
  const topicRequestRef = useRef(0);

  const loadReviewTopics = useCallback(async () => {
    const requestId = ++topicRequestRef.current;
    setReviewTopicsLoading(true);
    setReviewTopicsError("");
    try {
      if (
        typeof questionBankApi?.listSubjects !== "function" ||
        typeof questionBankApi?.getSubjectSyllabus !== "function"
      ) {
        throw new Error(
          "Canonical topic lookup is unavailable in this workspace.",
        );
      }
      const subjectResult = await questionBankApi.listSubjects();
      const availableSubjects = Array.isArray(subjectResult)
        ? subjectResult
        : Array.isArray(subjectResult?.items)
          ? subjectResult.items
          : null;
      if (!availableSubjects)
        throw new Error(
          "The subject catalogue returned an unexpected response.",
        );

      const outcomes = await Promise.allSettled(
        availableSubjects.map(async (subject) => {
          const detail = await questionBankApi.getSubjectSyllabus(subject.id);
          return (detail.units || []).flatMap((unit) =>
            (unit.topics || []).map((topic) => ({
              id: topic.id,
              name: topic.name,
              code: topic.code,
              unit: unit.title,
              unitNumber: unit.number,
              subjectCode: subject.code,
              subjectName: subject.name,
            })),
          );
        }),
      );
      const failedCount = outcomes.filter(
        (outcome) => outcome.status === "rejected",
      ).length;
      if (failedCount) {
        throw new Error(
          `Canonical topics could not be refreshed for ${failedCount} subject${failedCount === 1 ? "" : "s"}. Retry before approving a question.`,
        );
      }
      const topics = outcomes
        .flatMap((outcome) => outcome.value)
        .filter((topic) => topic.id != null && String(topic.name || "").trim());
      if (requestId === topicRequestRef.current) setReviewTopics(topics);
      return topics;
    } catch (error) {
      if (requestId === topicRequestRef.current) {
        setReviewTopicsError(
          error?.message || "Canonical topics could not be loaded.",
        );
        setReviewTopics([]);
      }
      throw error;
    } finally {
      if (requestId === topicRequestRef.current) setReviewTopicsLoading(false);
    }
  }, [questionBankApi]);

  useEffect(() => {
    if (isAdmin) void loadReviewTopics().catch(() => {});
    return () => {
      topicRequestRef.current += 1;
    };
  }, [isAdmin, loadReviewTopics]);

  return {
    reviewTopics,
    reviewTopicsLoading,
    reviewTopicsError,
    loadReviewTopics,
  };
}
