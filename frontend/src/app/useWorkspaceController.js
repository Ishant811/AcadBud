import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { createApiClient } from "../lib/api/client.js";
import { FRONTEND_AUTH_MODE } from "../lib/auth/config.js";
import { supabaseAuth } from "../lib/auth/supabaseAuthInstance.js";
import { createAccountApi } from "../lib/api/account.js";
import { createAdminApi } from "../lib/api/admin.js";
import { createAuthApi } from "../lib/api/auth.js";
import { createOnboardingApi } from "../lib/api/onboarding.js";
import { createQuestionBankApi } from "../lib/api/questionBank.js";
import { createSearchApi } from "../lib/api/search.js";
import { createStudyApi } from "../lib/api/study.js";
import { createWorkspaceApi } from "../lib/api/workspace.js";
import { useStudyWorkspace } from "../features/syllabus/useStudyWorkspace.js";
import { useWorkspaceCollections } from "./useWorkspaceCollections.js";
import { useWorkspaceSearch } from "./useWorkspaceSearch.js";
import { useWorkspaceShell } from "./useWorkspaceShell.js";
import {
  locationForPage,
  pageFromPath,
  pathForPage,
  studySelectionFromLocation,
} from "./routes.js";
import { createWorkspaceActions } from "./workspaceActions.js";
import { readSessionValue, removeSessionValue, writeSessionValue } from "../lib/sessionStorage.js";

function readToken() {
  return readSessionValue("acadbud_token", "") || "";
}

export function useWorkspaceController() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const page = pageFromPath(location.pathname) || "home";

  const setPage = useCallback(
    (nextPage, queryPatch) =>
      navigate(
        locationForPage(
          nextPage,
          location.search,
          queryPatch,
          location.pathname,
        ),
      ),
    [location.pathname, location.search, navigate],
  );

  const updateStudyQuery = useCallback(
    (patch) =>
      navigate(
        locationForPage(page, location.search, patch, location.pathname),
        { replace: true },
      ),
    [location.pathname, location.search, navigate, page],
  );

  const {
    subjectId: selectedSubjectId,
    topicId: selectedTopicId,
    category: paperCategory,
  } = studySelectionFromLocation(location.pathname, location.search);
  const setSelectedSubjectId = useCallback(
    (value) => updateStudyQuery({ subject_id: value, topic_id: null }),
    [updateStudyQuery],
  );
  const setSelectedTopicId = useCallback(
    (value) => updateStudyQuery({ topic_id: value }),
    [updateStudyQuery],
  );
  const setPaperCategory = useCallback(
    (value) => updateStudyQuery({ category: value === "pyq" ? null : value }),
    [updateStudyQuery],
  );

  const [sessionRestoring, setSessionRestoring] = useState(() => Boolean(readToken()));
  const [token, setTokenState] = useState(readToken);
  // Keep the restore screen synchronous with token changes so a saved session
  // never flashes the sign-in form while its identity is being revalidated.
  const setToken = useCallback((nextToken) => {
    setSessionRestoring(Boolean(nextToken));
    setTokenState(nextToken);
  }, []);

  useEffect(() => {
    if (!token) queryClient.clear();
  }, [queryClient, token]);

  const [user, setUser] = useState(null);

  const shell = useWorkspaceShell();
  const {
    mobileDrawerOpen,
    mobileDrawerRef,
    mobileSearchOpen,
    searchInputRef,
    setMobileDrawerOpen,
    setMobileSearchOpen,
    setPalette,
    setSidebarCollapsed,
    setTheme,
    sidebarCollapsed,
    palette,
    theme,
  } = shell;

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [notice, setNotice] = useState("");

  const [selectedCohortId, setSelectedCohortId] = useState("");

  const [context, setContext] = useState(null);

  const [onboardingOpen, setOnboardingOpen] = useState(false);

  const [selectedPracticeCollege, setSelectedPracticeCollege] = useState("");

  const [aiTask, setAiTask] = useState("explain");

  const [aiContent, setAiContent] = useState("");
  const [aiContext, setAiContext] = useState(null);
  const [aiResultContext, setAiResultContext] = useState(null);

  const [aiResult, setAiResult] = useState(null);

  const openStudyCompanionWithContext = useCallback((nextContext) => {
    setAiContext(nextContext || null);
    setAiTask("explain");
    setAiContent(nextContext?.initialInstruction || "");
    setAiResult(null);
    setAiResultContext(null);
    setPage("ai");
  }, [setPage]);

  const [consent, setConsent] = useState(false);

  useEffect(() => {
    if (!pageFromPath(location.pathname))
      navigate(pathForPage("home"), { replace: true });
  }, [location.pathname, navigate]);

  const api = useMemo(
    () =>
      createApiClient({
        token,
        // Only attach provider credentials once the workspace has been linked
        // to an AcadBud user. The explicit bootstrap call supplies its token in
        // the request headers before that point.
        getToken: FRONTEND_AUTH_MODE === "supabase" && token
          ? () => supabaseAuth.getAccessToken()
          : undefined,
        onUnauthorized: () => {
          // Storage can be blocked in privacy-restricted contexts. Clear the
          // in-memory identity regardless; persistence must not block logout.
          removeSessionValue("acadbud_token");
          if (FRONTEND_AUTH_MODE === "supabase") supabaseAuth.clearSession();
          setToken("");
          setUser(null);
          setContext(null);
        },
      }),
    [token, setToken],
  );
  const studyApi = useMemo(() => createStudyApi(api), [api]);
  const loadDashboardFrequency = useCallback(
    (subjectId) => studyApi.getPyqFrequency(subjectId, 5),
    [studyApi],
  );
  const accountApi = useMemo(() => createAccountApi(api), [api]);
  const adminApi = useMemo(() => createAdminApi(api), [api]);
  const authApi = useMemo(() => createAuthApi(api), [api]);
  const onboardingApi = useMemo(() => createOnboardingApi(api), [api]);
  const questionBankApi = useMemo(() => createQuestionBankApi(api), [api]);
  const searchApi = useMemo(() => createSearchApi(api), [api]);
  const workspaceApi = useMemo(() => createWorkspaceApi(api), [api]);
  const collections = useWorkspaceCollections({
    token,
    user,
    page,
    context,
    workspaceApi,
    setError,
  });
  const {
    announcements,
    announcementsLoading,
    announcementsError,
    retryAnnouncements,
    notificationsLoading,
    notificationsError,
    retryNotifications,
    bookmarks,
    bookmarksLoading,
    bookmarksError,
    retryBookmarks,
    practiceSummary,
    practiceSummaryLoading,
    practiceSummaryError,
    practiceSummaryStale,
    retryPracticeSummary,
    dashboard,
    dashboardLoading,
    dashboardError,
    retryDashboard,
    deadlines,
    deadlinesLoading,
    deadlinesError,
    officialDeadlinesUnavailable,
    officialDeadlinesError,
    retryDeadlines,
    pendingProposalsLoading,
    pendingProposalsError,
    retryPendingProposals,
    studyPlanLoading,
    studyPlanError,
    retryPlan,
    imports,
    importsLoading,
    importsError,
    retryImports,
    isFetching: collectionsFetching,
    loadAnnouncements,
    loadBookmarks,
    loadDashboard,
    loadDeadlines,
    loadImports,
    loadNotifications,
    loadPendingProposals,
    loadPlan,
    notifications,
    pendingProposals,
    reset: resetCollections,
    studyPlan,
  } = collections;
  const {
    clearSearch,
    openSearchResult,
    search,
    searchLoading,
    searchError,
    retrySearch,
    searchResults,
    setSearch,
  } = useWorkspaceSearch({
    searchApi,
    token,
    user,
    paperCategory,
    navigate,
    locationSearch: location.search,
    setMobileSearchOpen,
  });

  const refreshContext = useCallback(async () => {
    const [me, ctx] = await Promise.all([
      authApi.currentUser(),
      accountApi.getContext(),
    ]);
    setUser(me);
    setContext(ctx);
    return ctx;
  }, [accountApi, authApi]);

  useEffect(() => {
    let active = true;

    // Defer state updates to the promise callback so the effect itself only
    // starts synchronization work. This also resets loading state after logout.
    Promise.resolve().then(() => {
      if (!active) return;
      if (!token) {
        setBusy(false);
        setSessionRestoring(false);
        setError("");
        return;
      }

      setSessionRestoring(true);
      setBusy(true);
      setError("");
      return refreshContext()
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          if (active) {
            setBusy(false);
            setSessionRestoring(false);
          }
        });
    });

    return () => {
      active = false;
    };
  }, [token, refreshContext]);

  const cohortOptions = useMemo(() => {
    const all = [
      ...(context?.classes || []),
      ...(context?.faculty_assignments || []),
    ];
    if (!all.length && context?.student_selection?.cohort_id) {
      all.push({
        cohort_id: context.student_selection.cohort_id,
        college_name: context.student_selection.college_name,
        branch: context.student_selection.branch,
        admission_year: context.student_selection.admission_year,
        is_discovery_selection: true,
      });
    }
    return [
      ...new Map(all.map((item) => [String(item.cohort_id), item])).values(),
    ];
  }, [context]);

  const activeCohortId = cohortOptions.some(
    (item) => String(item.cohort_id) === String(selectedCohortId),
  )
    ? selectedCohortId
    : String(cohortOptions[0]?.cohort_id || "");

  const studyWorkspace = useStudyWorkspace({
    token,
    user,
    page,
    studyApi,
    workspaceApi,
    activeCohortId,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedTopicId,
    paperCategory,
    selectedPracticeCollege,
    setSelectedPracticeCollege,
    setError,
  });
  const {
    subjects,
    studyLoading,
    catalogueLoading,
    catalogueError,
    retryCatalogue,
    progress,
    progressLoading,
    progressError,
    loadProgress,
    revealAnswer,
    syllabusLoading,
    syllabusError,
    retrySyllabus,
    frequencyLoading,
    frequencyError,
    retryFrequency,
    questionsLoading,
    questionsError,
    retryQuestions,
    practiceCollegesLoading,
    practiceCollegesError,
    retryPracticeColleges,
    reset: resetStudyWorkspace,
    versionedSyllabus,
    syllabusMessage,
    setSyllabusMessage,
    syllabus,
    frequency,
    frequencyYears,
    setFrequencyYears,
    questions,
    practiceColleges,
    topicRows,
  } = studyWorkspace;

  const resetUserData = useCallback(() => {
    setUser(null);
    setContext(null);
    setBusy(false);
    setError("");
    setNotice("");
    setSelectedCohortId("");
    resetCollections();
    setOnboardingOpen(false);
    setSelectedSubjectId("");
    setSelectedTopicId("");
    setPaperCategory("pyq");
    setSelectedPracticeCollege("");
    setAiTask("explain");
    setAiContent("");
    setAiContext(null);
    setAiResultContext(null);
    setAiResult(null);
    setConsent(false);
    clearSearch();
    setMobileDrawerOpen(false);
    setMobileSearchOpen(false);
    resetStudyWorkspace();
  }, [
    setPaperCategory,
    setSelectedSubjectId,
    setSelectedTopicId,
    setSelectedPracticeCollege,
    resetStudyWorkspace,
    resetCollections,
    clearSearch,
    setMobileDrawerOpen,
    setMobileSearchOpen,
  ]);

  const logout = useCallback(() => {
    removeSessionValue("acadbud_token");
    if (FRONTEND_AUTH_MODE === "supabase") {
      void supabaseAuth.signOut({ scope: "local" }).catch(() => supabaseAuth.clearSession());
    }
    setToken("");
    resetUserData();
    setPage("home");
  }, [resetUserData, setPage]);

  const completeSupabaseAuth = useCallback(async ({ session, legacyPassword, invitationToken }) => {
    setBusy(true);
    setError("");
    try {
      if (!session?.access_token) throw new Error("Supabase did not return an authenticated session.");
      const userData = await authApi.bootstrapSupabaseIdentity(
        session.access_token,
        legacyPassword,
        invitationToken,
      );
      // Only mark the workspace as authenticated after the provider identity has
      // been linked to a real AcadBud account by the backend.
      const savedForRestore = writeSessionValue("acadbud_token", session.access_token);
      setToken(session.access_token);
      setNotice(savedForRestore
        ? "Your AcadBud account is ready."
        : "Your AcadBud session is active in this tab, but browser storage prevented session restoration. Refreshing may require signing in again.");
      return userData;
    } finally {
      setBusy(false);
    }
  }, [authApi]);

  useEffect(() => {
    if (token) return undefined;
    const resetId = window.setTimeout(resetUserData, 0);
    return () => window.clearTimeout(resetId);
  }, [token, resetUserData]);

  const recordPracticeAttempt = useCallback(async (body) => {
    const attempt = await workspaceApi.practiceAttempts.record(body);
    await Promise.allSettled([retryPracticeSummary(), loadBookmarks()]);
    return attempt;
  }, [workspaceApi, retryPracticeSummary, loadBookmarks]);

  const filteredSubjects = useMemo(
    () =>
      subjects.filter((s) =>
        `${s.code} ${s.name}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [subjects, search],
  );

  const {
    authSubmit,
    runAction,
    addDeadline,
    proposeOfficialDeadline,
    createClassDeadline,
    decideDeadlineProposal,
    publishAnnouncement,
    toggleDeadline,
    addStudyItem,
    deleteStudyItem,
    generatePlan,
    askAI,
    uploadPDF,
    toggleProgress,
    toggleBookmark,
    markRead,
  } = createWorkspaceActions({
    aiContent,
    aiTask,
    aiContext,
    authApi,
    workspaceApi,
    bookmarks,
    consent,
    context,
    loadAnnouncements,
    loadBookmarks,
    loadDeadlines,
    loadImports,
    loadNotifications,
    loadPendingProposals,
    loadPlan,
    loadProgress,
    setAiResult,
    setAiResultContext,
    setBusy,
    setConsent,
    setError,
    setNotice,
    setToken,
  });

  return {
    activeCohortId,
    sessionRestoring,
    catalogueLoading,
    catalogueError,
    retryCatalogue,
    progressLoading,
    progressError,
    syllabusLoading,
    syllabusError,
    retrySyllabus,
    frequencyLoading,
    frequencyError,
    retryFrequency,
    questionsLoading,
    questionsError,
    retryQuestions,
    practiceCollegesLoading,
    practiceCollegesError,
    retryPracticeColleges,
    addDeadline,
    addStudyItem,
    aiContent,
    aiContext,
    aiResult,
    aiResultContext,
    aiTask,
    openStudyCompanionWithContext,
    announcements,
    announcementsLoading,
    announcementsError,
    retryAnnouncements,
    notificationsLoading,
    notificationsError,
    retryNotifications,
    adminApi,
    questionBankApi,
    workspaceApi,
    askAI,
    authSubmit,
    completeSupabaseAuth,
    bookmarks,
    bookmarksLoading,
    bookmarksError,
    retryBookmarks,
    practiceSummary,
    practiceSummaryLoading,
    practiceSummaryError,
    practiceSummaryStale,
    retryPracticeSummary,
    recordPracticeAttempt,
    busy: busy || collectionsFetching || studyLoading,
    cohortOptions,
    consent,
    context,
    createClassDeadline,
    deadlines,
    deadlinesLoading,
    deadlinesError,
    officialDeadlinesUnavailable,
    officialDeadlinesError,
    retryDeadlines,
    dashboard,
    dashboardLoading,
    dashboardError,
    retryDashboard,
    decideDeadlineProposal,
    deleteStudyItem,
    error,
    filteredSubjects,
    frequency,
    frequencyYears,
    setFrequencyYears,
    generatePlan,
    imports,
    importsLoading,
    importsError,
    retryImports,
    loadBookmarks,
    loadDashboard,
    loadDashboardFrequency,
    loadImports,
    loadNotifications,
    loadPlan,
    logout,
    markRead,
    mobileDrawerOpen,
    mobileDrawerRef,
    mobileSearchOpen,
    onboardingOpen,
    notice,
    notifications,
    onboardingApi,
    removeBookmark: (item) => runAction(async () => { await workspaceApi.bookmarks.remove(item.id); await loadBookmarks(); }, "Bookmark removed."),
    openSearchResult,
    page,
    paperCategory,
    palette,
    practiceColleges,
    pendingProposals,
    pendingProposalsLoading,
    pendingProposalsError,
    retryPendingProposals,
    progress,
    revealAnswer,
    proposeOfficialDeadline,
    refreshContext,
    publishAnnouncement,
    questions,
    runAction,
    search,
    searchInputRef,
    searchLoading,
    searchError,
    retrySearch,
    searchResults,
    selectedSubjectId,
    selectedTopicId,
    setAiContent,
    setAiContext,
    setAiTask,
    setConsent,
    setError,
    setMobileDrawerOpen,
    setMobileSearchOpen,
    setOnboardingOpen,
    setNotice,
    setPage,
    setPalette,
    setPaperCategory,
    setSelectedPracticeCollege,
    setSearch,
    setSelectedCohortId,
    setSelectedSubjectId,
    setSelectedTopicId,
    setSidebarCollapsed,
    setBusy,
    setSyllabusMessage,
    setTheme,
    sidebarCollapsed,
    studyLoading,
    studyPlan,
    studyPlanLoading,
    studyPlanError,
    retryPlan,
    subjects,
    syllabus,
    syllabusMessage,
    theme,
    toggleBookmark,
    toggleDeadline,
    toggleProgress,
    token,
    topicRows,
    uploadPDF,
    user,
    versionedSyllabus,
  };
}
