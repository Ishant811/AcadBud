import { lazy, Suspense } from "react";
import { Navigate, Outlet, useRoutes } from "react-router-dom";
import Skeleton from "@/components/ui/Skeleton.jsx";
import { API } from "@/lib/config.js";

const lazyNamed = (load, name) =>
  lazy(() => load().then((module) => ({ default: module[name] })));

const HomePage = lazy(() => import("@/features/dashboard/HomePage.jsx"));
const SubjectsPage = lazyNamed(
  () => import("@/features/syllabus/SubjectsPage.jsx"),
  "SubjectsPage",
);
const PapersPage = lazyNamed(
  () => import("@/features/pyqs/PapersPage.jsx"),
  "PapersPage",
);
const DeadlinesPage = lazyNamed(
  () => import("@/features/deadlines/DeadlinesPage.jsx"),
  "DeadlinesPage",
);
const PlannerPage = lazyNamed(
  () => import("@/features/planner/PlannerPage.jsx"),
  "PlannerPage",
);
const AnnouncementsPage = lazyNamed(
  () => import("@/features/announcements/AnnouncementsPage.jsx"),
  "AnnouncementsPage",
);
const AIPage = lazyNamed(() => import("@/features/ai/AIPage.jsx"), "AIPage");
const ImportsPage = lazyNamed(
  () => import("@/features/imports/ImportsPage.jsx"),
  "ImportsPage",
);
const BookmarksPage = lazyNamed(
  () => import("@/features/bookmarks/BookmarksPage.jsx"),
  "BookmarksPage",
);
const SettingsPage = lazyNamed(
  () => import("@/features/admin/SettingsPage.jsx"),
  "SettingsPage",
);
const AdminQuestionBank = lazy(
  () => import("@/components/AdminQuestionBank.jsx"),
);

export default function WorkspacePageRoutes({ workspace }) {
  const {
    busy,
    addDeadline,
    addStudyItem,
    aiContent,
    aiResult,
    aiTask,
    adminApi,
    announcements,
    askAI,
    bookmarks,
    context,
    createClassDeadline,
    deadlines,
    decideDeadlineProposal,
    deleteStudyItem,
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
    notifications,
    paperCategory,
    pendingProposals,
    progress,
    proposeOfficialDeadline,
    publishAnnouncement,
    practiceColleges,
    questions,
    questionBankApi,
    runAction,
    selectedPracticeCollege,
    selectedSubjectId,
    selectedTopicId,
    studyLoading,
    setAiContent,
    setAiTask,
    setConsent,
    setOnboardingOpen,
    setPaperCategory,
    setSelectedPracticeCollege,
    setSelectedSubjectId,
    setSelectedTopicId,
    setTheme,
    studyPlan,
    subjects,
    syllabus,
    theme,
    toggleBookmark,
    toggleDeadline,
    toggleProgress,
    topicRows,
    uploadPDF,
    user,
    versionedSyllabus,
    workspaceApi,
    consent,
    filteredSubjects,
    dashboard,
  } = workspace;

  const subjectsPage = (
    <SubjectsPage
      subjects={filteredSubjects}
      selectedSubjectId={selectedSubjectId}
      setSelectedSubjectId={(value) => {
        if (String(value) === String(selectedSubjectId)) return;
        setSelectedSubjectId(value);
      }}
      syllabus={syllabus}
      frequency={frequency}
      progress={progress}
      onToggleProgress={toggleProgress}
      isLoading={busy || studyLoading}
      onOpenPapers={(topicId) =>
        workspace.setPage("papers", { topic_id: String(topicId) })
      }
    />
  );
  const papersPage = (
    <PapersPage
      key={`${selectedTopicId}:${paperCategory}`}
      subjects={subjects}
      selectedSubjectId={selectedSubjectId}
      setSelectedSubjectId={setSelectedSubjectId}
      syllabus={syllabus}
      frequency={frequency}
      topicRows={topicRows}
      selectedTopicId={selectedTopicId}
      setSelectedTopicId={setSelectedTopicId}
      category={paperCategory}
      setCategory={setPaperCategory}
      practiceColleges={practiceColleges}
      selectedPracticeCollege={selectedPracticeCollege}
      setSelectedPracticeCollege={setSelectedPracticeCollege}
      questions={questions}
      bookmarks={bookmarks}
      onBookmark={toggleBookmark}
    />
  );
  const plannerPage = (
    <PlannerPage
      items={studyPlan}
      topics={topicRows}
      onAdd={addStudyItem}
      onGenerate={generatePlan}
      onUpdate={(item, status) =>
        runAction(async () => {
          await workspaceApi.studyPlan.update(item.id, { status });
          await loadPlan();
        })
      }
      onDelete={deleteStudyItem}
    />
  );

  const page = useRoutes([
    {
      path: "/",
      element: <Outlet />,
      children: [
        { index: true, element: <Navigate to="/home" replace /> },
        {
          path: "home",
          element: (
            <HomePage
              user={user}
              context={context}
              subjects={subjects}
              dashboard={dashboard}
              progress={progress}
              versionedSyllabus={versionedSyllabus}
              deadlines={deadlines}
              studyPlan={studyPlan}
              onNavigate={workspace.setPage}
              onToggleDeadline={toggleDeadline}
              loadDashboardFrequency={loadDashboardFrequency}
            />
          ),
        },
        {
          path: "subjects",
          children: [
            { index: true, element: subjectsPage },
            { path: ":subjectId", element: subjectsPage },
          ],
        },
        {
          path: "papers",
          children: [
            { index: true, element: papersPage },
            {
              path: ":subjectId",
              children: [
                { index: true, element: papersPage },
                { path: ":topicId", element: papersPage },
              ],
            },
          ],
        },
        {
          path: "deadlines",
          element: (
            <DeadlinesPage
              deadlines={deadlines}
              subjects={subjects}
              context={context}
              pendingProposals={pendingProposals}
              onAdd={addDeadline}
              onToggle={toggleDeadline}
              onPropose={proposeOfficialDeadline}
              onCreateClassDeadline={createClassDeadline}
              onDecision={decideDeadlineProposal}
            />
          ),
        },
        {
          path: "planner",
          children: [
            { index: true, element: plannerPage },
            { path: ":subjectId", element: plannerPage },
          ],
        },
        {
          path: "announcements",
          element: (
            <AnnouncementsPage
              announcements={announcements}
              notifications={notifications}
              context={context}
              onPublish={publishAnnouncement}
              onRead={markRead}
              onReadAll={() =>
                runAction(async () => {
                  await workspaceApi.notifications.markAllRead();
                  await loadNotifications();
                }, "All notifications marked as read.")
              }
            />
          ),
        },
        {
          path: "ai",
          element: (
            <AIPage
              task={aiTask}
              setTask={setAiTask}
              content={aiContent}
              setContent={setAiContent}
              result={aiResult}
              onSubmit={askAI}
            />
          ),
        },
        {
          path: "imports",
          element: (
            <ImportsPage
              jobs={imports}
              consent={consent}
              setConsent={setConsent}
              onUpload={uploadPDF}
              onRefresh={loadImports}
              isAdmin={Boolean(context?.is_platform_admin)}
              onReview={(job, decision) =>
                runAction(
                  async () => {
                    await workspaceApi.imports.review(job.id, decision);
                    await loadImports();
                  },
                  decision.accepted
                    ? "Question added to the shared bank after review."
                    : "Candidate rejected.",
                )
              }
            />
          ),
        },
        {
          path: "question-bank",
          element: context?.can_manage_question_bank ? (
            <AdminQuestionBank
              questionBankApi={questionBankApi}
              subjects={subjects}
            />
          ) : (
            <Navigate to="/home" replace />
          ),
        },
        {
          path: "bookmarks",
          element: (
            <BookmarksPage
              bookmarks={bookmarks}
              onRemove={(item) =>
                runAction(async () => {
                  await workspaceApi.bookmarks.remove(item.id);
                  await loadBookmarks();
                }, "Bookmark removed.")
              }
            />
          ),
        },
        {
          path: "settings",
          element: (
            <SettingsPage
              mode="settings"
              user={user}
              context={context}
              apiBase={API}
              adminApi={adminApi}
              theme={theme}
              onTheme={setTheme}
              onLogout={logout}
              onEditStudyProfile={() => setOnboardingOpen(true)}
            />
          ),
        },
        {
          path: "admin",
          element: context?.is_platform_admin ? (
            <SettingsPage
              mode="admin"
              user={user}
              context={context}
              apiBase={API}
              adminApi={adminApi}
              theme={theme}
              onTheme={setTheme}
              onLogout={logout}
              onEditStudyProfile={() => setOnboardingOpen(true)}
            />
          ) : (
            <Navigate to="/home" replace />
          ),
        },
        { path: "*", element: <Navigate to="/home" replace /> },
      ],
    },
  ]);

  return (
    <Suspense
      fallback={
        <div className="page-stack" aria-live="polite" aria-busy="true">
          <Skeleton className="page-loading-skeleton" />
          <span className="sr-only">Loading page</span>
        </div>
      }
    >
      {page}
    </Suspense>
  );
}
