import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Navigate, Outlet, useRoutes } from "react-router-dom";

const OverviewPage = lazy(() => import("@/features/overview/OverviewPage.jsx"));
const DeadlinesPage = lazy(() => import("@/features/planning/DeadlinesPage.jsx"));
const StudyPlannerPage = lazy(() => import("@/features/planning/StudyPlannerPage.jsx"));
const SavedQuestionsPage = lazy(() => import("@/features/revision/SavedQuestionsPage.jsx"));
const StudyAssistantPage = lazy(() => import("@/features/study-assistant/StudyAssistantPage.jsx"));
const PaperImportsPage = lazy(() => import("@/features/pdf-imports/PaperImportsPage.jsx"));
const UpdatesPage = lazy(() => import("@/features/updates/UpdatesPage.jsx"));
const SyllabusPage = lazy(() => import("@/features/syllabus/SyllabusPage.jsx"));
const QuestionLabPage = lazy(() => import("@/features/practice/QuestionLabPage.jsx"));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage.jsx"));
const QuestionBankManagement = lazy(() => import("@/features/question-bank/QuestionBankManagement.jsx"));
const PlatformAdminPage = lazy(() => import("@/features/admin/PlatformAdminPage.jsx"));
const CollegeAdminPage = lazy(() => import("@/features/admin/CollegeAdminPage.jsx"));
const QuizLab = lazy(() => import("@/features/quiz/QuizLab.jsx"));
const ClassroomPage = lazy(() => import("@/features/classroom/ClassroomPage.jsx"));
const FlashcardsPage = lazy(() => import("@/features/flashcards/FlashcardsPage.jsx"));

function RouteSurface({ page, children }) {
  const surface = useRef(null);
  useEffect(() => {
    const heading = surface.current?.querySelector("h1");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }, [page]);
  return <div ref={surface} className="ab-route-surface">{children}</div>;
}

/**
 * Route adapter for the AcadBud workspace. URL/selection state and
 * API state still come from the existing workspace controller; all in-app
 * pages are rendered by the workspace feature modules.
 */
export default function WorkspacePageRoutes({ workspace }) {
  const page = useRoutes([
    {
      path: "/",
      element: <Outlet />,
      children: [
        { index: true, element: <Navigate to="/home" replace /> },
        { path: "home", element: <OverviewPage workspace={workspace} /> },
        { path: "subjects", children: [{ index: true, element: <SyllabusPage workspace={workspace} /> }, { path: ":subjectId", element: <SyllabusPage workspace={workspace} /> }] },
        { path: "papers", children: [{ index: true, element: <QuestionLabPage workspace={workspace} /> }, { path: ":subjectId", children: [{ index: true, element: <QuestionLabPage workspace={workspace} /> }, { path: ":topicId", element: <QuestionLabPage workspace={workspace} /> }] }] },
        { path: "deadlines", element: <DeadlinesPage workspace={workspace} /> },
        { path: "planner", children: [{ index: true, element: <StudyPlannerPage workspace={workspace} /> }, { path: ":subjectId", element: <StudyPlannerPage workspace={workspace} /> }] },
        { path: "announcements", element: <UpdatesPage workspace={workspace} /> },
        { path: "ai", element: <StudyAssistantPage workspace={workspace} /> },
        { path: "imports", element: <PaperImportsPage workspace={workspace} /> },
        { path: "bookmarks", element: <SavedQuestionsPage workspace={workspace} /> },
        { path: "flashcards", element: <FlashcardsPage workspace={workspace} /> },
        { path: "quiz-lab", element: <QuizLab workspace={workspace} /> },
        { path: "quiz-lab/:attemptId", element: <QuizLab workspace={workspace} /> },
        { path: "classroom", element: <ClassroomPage workspace={workspace} /> },
        { path: "settings", element: <SettingsPage workspace={workspace} /> },
        { path: "question-bank", element: (workspace.context?.can_manage_question_bank || workspace.context?.is_platform_admin) ? <QuestionBankManagement workspace={workspace} /> : <Navigate to="/home" replace /> },
        { path: "admin", element: workspace.context?.is_platform_admin ? <PlatformAdminPage workspace={workspace} /> : workspace.context?.is_college_admin ? <CollegeAdminPage workspace={workspace} /> : <Navigate to="/home" replace /> },
        { path: "*", element: <Navigate to="/home" replace /> },
      ],
    },
  ]);

  const loadingVariant = ({ home: "dashboard", subjects: "syllabus", papers: "questions", bookmarks: "questions", settings: "form", admin: "table", "question-bank": "table", imports: "table", ai: "reading", "quiz-lab": "questions", flashcards: "cards" })[workspace.page] || "list";
  return <Suspense fallback={<WorkspaceLoading variant={loadingVariant} label="Opening your workspace" />}><RouteSurface key={workspace.page} page={workspace.page}>{page}</RouteSurface></Suspense>;
}
