import { useCallback, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { accountQueryKey } from "../lib/accountQueryKey.js";

const EMPTY = [];

async function refresh(query) {
  const result = await query.refetch();
  if (result.error) throw result.error;
  return result.data;
}

/** Owns cached server collections used by workspace routes. */
export function useWorkspaceCollections({
  token,
  user,
  page,
  context,
  workspaceApi,
  setError,
}) {
  const queryClient = useQueryClient();
  const workspaceKey = useCallback((name, scope = "") => accountQueryKey("workspace", user?.id, name, scope), [user?.id]);
  const enabled = Boolean(token && user);
  const isHome = page === "home";
  const proposalScope = useMemo(
    () =>
      (context?.classes || [])
        .map((item) => item.cohort_id)
        .sort()
        .join(","),
    [context?.classes],
  );

  const dashboardQuery = useQuery({
    queryKey: workspaceKey("dashboard"),
    queryFn: workspaceApi.dashboard.get,
    enabled: enabled && isHome,
  });
  const deadlinesQuery = useQuery({
    queryKey: workspaceKey("deadlines", proposalScope),
    enabled: enabled && (isHome || page === "deadlines"),
    queryFn: async () => {
      const [personalResult, officialResult] = await Promise.allSettled([
        workspaceApi.deadlines.list(),
        workspaceApi.deadlines.listClass(),
      ]);
      if (personalResult.status === "rejected") throw personalResult.reason;
      const personalAndShared = personalResult.value || [];
      const officialUnavailable = officialResult.status === "rejected";
      const official = officialUnavailable ? [] : (officialResult.value || []);
      const mappedOfficial = official.map((item) => ({
        ...item,
        source: "class",
        owner_id: null,
      }));
      const uniqueById = new Map();
      for (const item of [...personalAndShared, ...mappedOfficial]) {
        const key = String(item.id);
        const existing = uniqueById.get(key);
        if (!existing || item.source === "class" || item.cohort_id != null)
          uniqueById.set(key, item);
      }
      return {
        items: [...uniqueById.values()].sort((a, b) =>
          String(a.due_date).localeCompare(String(b.due_date)),
        ),
        officialUnavailable,
        officialError: officialUnavailable
          ? (officialResult.reason?.message || "Official class deadlines could not be loaded.")
          : "",
      };
    },
  });
  const pendingProposalsQuery = useQuery({
    queryKey: workspaceKey("pending-deadline-proposals", proposalScope),
    queryFn: workspaceApi.deadlines.listPendingProposals,
    enabled:
      enabled &&
      page === "deadlines" &&
      (context?.is_platform_admin ||
        (context?.faculty_assignments || []).length > 0),
  });
  const studyPlanQuery = useQuery({
    queryKey: workspaceKey("study-plan"),
    queryFn: workspaceApi.studyPlan.list,
    enabled: enabled && (isHome || page === "planner"),
  });
  const announcementsQuery = useQuery({
    queryKey: workspaceKey("announcements"),
    queryFn: workspaceApi.announcements.list,
    enabled: enabled && (isHome || page === "announcements"),
  });
  const notificationsQuery = useQuery({
    queryKey: workspaceKey("notifications"),
    queryFn: workspaceApi.notifications.list,
    enabled: enabled && (isHome || page === "announcements"),
  });
  const bookmarksQuery = useQuery({
    queryKey: workspaceKey("bookmarks"),
    queryFn: workspaceApi.bookmarks.list,
    enabled: enabled && ["papers", "bookmarks"].includes(page),
  });
  const practiceSummaryQuery = useQuery({
    queryKey: workspaceKey("practice-summary", "14-days"),
    queryFn: () => workspaceApi.practiceAttempts.summary({ days: 14 }),
    enabled: enabled && ["home", "papers", "bookmarks"].includes(page),
  });
  const importsQuery = useQuery({
    queryKey: workspaceKey(
      "imports",
      context?.is_platform_admin ? "admin" : "student",
    ),
    queryFn: () => workspaceApi.imports.list(context?.is_platform_admin),
    enabled: enabled && page === "imports",
  });

  const currentQueryError =
    page === "home"
      ? dashboardQuery.error || deadlinesQuery.error || studyPlanQuery.error || announcementsQuery.error
      : page === "deadlines"
        ? deadlinesQuery.error || pendingProposalsQuery.error
        : page === "planner"
          ? studyPlanQuery.error
          : page === "announcements"
            ? announcementsQuery.error || notificationsQuery.error
            : page === "bookmarks"
              ? bookmarksQuery.error
              : page === "imports"
                ? importsQuery.error
                : null;
  useEffect(() => {
    if (currentQueryError) setError(currentQueryError.message);
  }, [currentQueryError, setError]);

  const isFetching =
    page === "home"
      ? dashboardQuery.isFetching ||
        deadlinesQuery.isFetching ||
        studyPlanQuery.isFetching ||
        notificationsQuery.isFetching ||
        announcementsQuery.isFetching ||
        practiceSummaryQuery.isFetching
      : page === "deadlines"
        ? deadlinesQuery.isFetching || pendingProposalsQuery.isFetching
        : page === "planner"
          ? studyPlanQuery.isFetching
          : page === "announcements"
            ? announcementsQuery.isFetching || notificationsQuery.isFetching
            : page === "bookmarks"
              ? bookmarksQuery.isFetching
              : page === "imports"
                ? importsQuery.isFetching
                : false;

  const loadDashboard = useCallback(
    () => refresh({ refetch: dashboardQuery.refetch }),
    [dashboardQuery.refetch],
  );
  const loadPendingProposals = useCallback(
    () => refresh({ refetch: pendingProposalsQuery.refetch }),
    [pendingProposalsQuery.refetch],
  );
  const loadDeadlines = useCallback(
    () => refresh({ refetch: deadlinesQuery.refetch }),
    [deadlinesQuery.refetch],
  );
  const loadPlan = useCallback(
    () => refresh({ refetch: studyPlanQuery.refetch }),
    [studyPlanQuery.refetch],
  );
  const loadAnnouncements = useCallback(
    () => refresh({ refetch: announcementsQuery.refetch }),
    [announcementsQuery.refetch],
  );
  const loadNotifications = useCallback(
    () => refresh({ refetch: notificationsQuery.refetch }),
    [notificationsQuery.refetch],
  );
  const loadBookmarks = useCallback(
    () => refresh({ refetch: bookmarksQuery.refetch }),
    [bookmarksQuery.refetch],
  );
  const loadPracticeSummary = useCallback(
    () => refresh({ refetch: practiceSummaryQuery.refetch }),
    [practiceSummaryQuery.refetch],
  );
  const loadImports = useCallback(
    () => refresh({ refetch: importsQuery.refetch }),
    [importsQuery.refetch],
  );
  const reset = useCallback(() => {
    queryClient.removeQueries({ queryKey: ["workspace"] });
    queryClient.removeQueries({ queryKey: ["study"] });
  }, [queryClient]);

  return {
    announcements: announcementsQuery.data ?? EMPTY,
    announcementsLoading: announcementsQuery.isLoading,
    announcementsError: Boolean(announcementsQuery.isError && announcementsQuery.data === undefined),
    announcementsStale: Boolean(announcementsQuery.error && announcementsQuery.data !== undefined),
    retryAnnouncements: loadAnnouncements,
    notificationsLoading: notificationsQuery.isLoading,
    notificationsError: Boolean(notificationsQuery.isError && notificationsQuery.data === undefined),
    notificationsStale: Boolean(notificationsQuery.error && notificationsQuery.data !== undefined),
    retryNotifications: loadNotifications,
    bookmarks: bookmarksQuery.data ?? EMPTY,
    bookmarksLoading: bookmarksQuery.isLoading,
    practiceSummary: practiceSummaryQuery.data ?? null,
    practiceSummaryLoading: practiceSummaryQuery.isLoading,
    practiceSummaryError: Boolean(practiceSummaryQuery.isError && practiceSummaryQuery.data === undefined),
    practiceSummaryStale: Boolean(practiceSummaryQuery.error && practiceSummaryQuery.data !== undefined),
    retryPracticeSummary: loadPracticeSummary,
    bookmarksError: Boolean(bookmarksQuery.isError && bookmarksQuery.data === undefined),
    bookmarksStale: Boolean(bookmarksQuery.error && bookmarksQuery.data !== undefined),
    retryBookmarks: loadBookmarks,
    dashboard: dashboardQuery.data ?? null,
    dashboardLoading: dashboardQuery.isLoading,
    dashboardError: Boolean(dashboardQuery.isError && dashboardQuery.data === undefined),
    dashboardStale: Boolean(dashboardQuery.error && dashboardQuery.data !== undefined),
    retryDashboard: loadDashboard,
    deadlines: deadlinesQuery.data?.items ?? EMPTY,
    deadlinesLoading: deadlinesQuery.isLoading,
    deadlinesError: Boolean(deadlinesQuery.isError && deadlinesQuery.data === undefined),
    deadlinesStale: Boolean(deadlinesQuery.error && deadlinesQuery.data !== undefined),
    officialDeadlinesUnavailable: Boolean(deadlinesQuery.data?.officialUnavailable),
    officialDeadlinesError: deadlinesQuery.data?.officialError || "",
    retryDeadlines: loadDeadlines,
    studyPlanLoading: studyPlanQuery.isLoading,
    studyPlanError: Boolean(studyPlanQuery.isError && studyPlanQuery.data === undefined),
    studyPlanStale: Boolean(studyPlanQuery.error && studyPlanQuery.data !== undefined),
    retryPlan: loadPlan,
    imports: importsQuery.data ?? EMPTY,
    importsLoading: importsQuery.isLoading,
    importsError: Boolean(importsQuery.isError && importsQuery.data === undefined),
    importsStale: Boolean(importsQuery.error && importsQuery.data !== undefined),
    retryImports: loadImports,
    isFetching,
    loadAnnouncements,
    loadBookmarks,
    loadDashboard,
    loadDeadlines,
    loadImports,
    loadNotifications,
    loadPendingProposals,
    loadPlan,
    notifications: notificationsQuery.data ?? EMPTY,
    pendingProposals: pendingProposalsQuery.data ?? EMPTY,
    pendingProposalsLoading: pendingProposalsQuery.isLoading,
    pendingProposalsError: Boolean(pendingProposalsQuery.isError && pendingProposalsQuery.data === undefined),
    pendingProposalsStale: Boolean(pendingProposalsQuery.error && pendingProposalsQuery.data !== undefined),
    retryPendingProposals: loadPendingProposals,
    reset,
    studyPlan: studyPlanQuery.data ?? EMPTY,
  };
}
