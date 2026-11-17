import { useEffect, useState } from "react";
import {
  DASHBOARD_SUBJECT_LIMIT,
  summarizeDashboardFrequency,
} from "./dashboardFrequency.js";

const EMPTY_SUBJECTS = [];

export function useDashboardFrequency({
  accountId,
  subjects = EMPTY_SUBJECTS,
  loadDashboardFrequency,
  enabled = true,
}) {
  const [retryToken, setRetryToken] = useState(0);
  const [state, setState] = useState({
    key: "",
    topics: [],
    loading: false,
    failed: 0,
    requested: 0,
  });
  const canLoad = Boolean(enabled && subjects.length && loadDashboardFrequency);
  // Exclude the previous account/scope synchronously, before the next effect runs.
  const key = JSON.stringify([
    accountId ?? null,
    canLoad,
    subjects.map((subject) => [subject.id, subject.name]),
  ]);
  useEffect(() => {
    if (!canLoad) return undefined;
    const empty = {
      key,
      topics: [],
      loading: canLoad,
      failed: 0,
      requested: canLoad
        ? Math.min(subjects.length, DASHBOARD_SUBJECT_LIMIT)
        : 0,
    };
    setState(empty);
    let live = true;
    const frequencySubjects = subjects.slice(0, DASHBOARD_SUBJECT_LIMIT);
    Promise.allSettled(
      frequencySubjects.map(async (subject) => ({
        subject,
        result: await loadDashboardFrequency(subject.id),
      })),
    ).then((results) => {
      if (live)
        setState({
          key,
          ...summarizeDashboardFrequency(results),
          loading: false,
        });
    });
    return () => {
      live = false;
    };
  }, [key, canLoad, subjects, loadDashboardFrequency, retryToken]);
  const currentFrequency =
    state.key === key
      ? state
      : {
          key,
          topics: [],
          loading: canLoad,
          failed: 0,
          requested: canLoad
            ? Math.min(subjects.length, DASHBOARD_SUBJECT_LIMIT)
            : 0,
        };
  return {
    currentFrequency,
    retryFrequency: () => setRetryToken((value) => value + 1),
  };
}
