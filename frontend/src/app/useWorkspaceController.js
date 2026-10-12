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

function readToken() {
  try {
    return sessionStorage.getItem("acadbud_token") || "";
  } catch {
    return "";
  }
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

  const [token, setToken] = useState(readToken);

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
    setSidebarCollapsed,
    setTheme,
    sidebarCollapsed,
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

  const [aiResult, setAiResult] = useState(null);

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
          sessionStorage.removeItem("acadbud_token");
          if (FRONTEND_AUTH_MODE === "supabase") supabaseAuth.clearSession();
          setToken("");
          setUser(null);
          setContext(null);
        },
      }),
    [token],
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
    bookmarks,
    dashboard,
    deadlines,
    imports,
    isFetching: collectionsFetching,
    loadAnnouncements,
    loadBookmarks,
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
        setError("");
        return;
      }

      setBusy(true);
      setError("");
      return refreshContext()
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          if (active) setBusy(false);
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
    progress,
    loadProgress,
    reset: resetStudyWorkspace,
    versionedSyllabus,
    syllabusMessage,
    setSyllabusMessage,
    syllabus,
    frequency,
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
    sessionStorage.removeItem("acadbud_token");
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
      sessionStorage.setItem("acadbud_token", session.access_token);
      setToken(session.access_token);
      setNotice("Your AcadBud account is ready.");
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
    setBusy,
    setConsent,
    setError,
    setNotice,
    setToken,
  });

  return {
    activeCohortId,
    addDeadline,
    addStudyItem,
    aiContent,
    aiResult,
    aiTask,
    announcements,
    adminApi,
    questionBankApi,
    workspaceApi,
    askAI,
    authSubmit,
    completeSupabaseAuth,
    bookmarks,
    busy: busy || collectionsFetching || studyLoading,
    cohortOptions,
    consent,
    context,
    createClassDeadline,
    deadlines,
    dashboard,
    decideDeadlineProposal,
    deleteStudyItem,
    error,
    filteredSubjects,
    frequency,
    generatePlan,
    imports,
    loadBookmarks,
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
    openSearchResult,
    page,
    paperCategory,
    practiceColleges,
    pendingProposals,
    progress,
    proposeOfficialDeadline,
    refreshContext,
    publishAnnouncement,
    questions,
    runAction,
    search,
    searchInputRef,
    searchLoading,
    searchResults,
    selectedSubjectId,
    selectedTopicId,
    setAiContent,
    setAiTask,
    setConsent,
    setError,
    setMobileDrawerOpen,
    setMobileSearchOpen,
    setOnboardingOpen,
    setNotice,
    setPage,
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
