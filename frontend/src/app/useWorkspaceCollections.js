import { useCallback, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const EMPTY = [];
const workspaceKey = (name, scope = "") => ["workspace", name, scope];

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
      const [personalAndShared, official] = await Promise.all([
        workspaceApi.deadlines.list(),
        workspaceApi.deadlines.listClass().catch(() => []),
      ]);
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
      return [...uniqueById.values()].sort((a, b) =>
        String(a.due_date).localeCompare(String(b.due_date)),
      );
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
    enabled: enabled && page === "announcements",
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
      ? dashboardQuery.error || deadlinesQuery.error || studyPlanQuery.error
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
        notificationsQuery.isFetching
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

  const loadPendingProposals = () => refresh(pendingProposalsQuery);
  const loadDeadlines = () => refresh(deadlinesQuery);
  const loadPlan = () => refresh(studyPlanQuery);
  const loadAnnouncements = () => refresh(announcementsQuery);
  const loadNotifications = () => refresh(notificationsQuery);
  const loadBookmarks = () => refresh(bookmarksQuery);
  const loadImports = () => refresh(importsQuery);
  const reset = useCallback(() => {
    queryClient.removeQueries({ queryKey: ["workspace"] });
    queryClient.removeQueries({ queryKey: ["study"] });
  }, [queryClient]);

  return {
    announcements: announcementsQuery.data ?? EMPTY,
    bookmarks: bookmarksQuery.data ?? EMPTY,
    dashboard: dashboardQuery.data ?? null,
    deadlines: deadlinesQuery.data ?? EMPTY,
    imports: importsQuery.data ?? EMPTY,
    isFetching,
    loadAnnouncements,
    loadBookmarks,
    loadDeadlines,
    loadImports,
    loadNotifications,
    loadPendingProposals,
    loadPlan,
    notifications: notificationsQuery.data ?? EMPTY,
    pendingProposals: pendingProposalsQuery.data ?? EMPTY,
    reset,
    studyPlan: studyPlanQuery.data ?? EMPTY,
  };
}
