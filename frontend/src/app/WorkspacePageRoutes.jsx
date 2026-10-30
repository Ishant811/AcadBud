import { lazy, Suspense } from "react";
import { Navigate, Outlet, useRoutes } from "react-router-dom";
import FreshWorkspacePages from "@/features/fresh/FreshWorkspacePages.jsx";

const FreshQuestionBank = lazy(() => import("@/features/fresh/FreshQuestionBank.jsx"));
const FreshAdmin = lazy(() => import("@/features/fresh/FreshAdmin.jsx"));
const FreshCollegeAdmin = lazy(() => import("@/features/fresh/FreshCollegeAdmin.jsx"));
const QuizLab = lazy(() => import("@/features/quiz/QuizLab.jsx"));
const ClassroomPage = lazy(() => import("@/features/classroom/ClassroomPage.jsx"));

/**
 * Route adapter for the fresh Study Nook experience. URL/selection state and
 * API state still come from the existing workspace controller; all in-app
 * presentation is rendered by the new workspace family.
 */
export default function WorkspacePageRoutes({ workspace }) {
  const freshPage = <FreshWorkspacePages workspace={workspace} />;
  const page = useRoutes([
    {
      path: "/",
      element: <Outlet />,
      children: [
        { index: true, element: <Navigate to="/home" replace /> },
        { path: "home", element: freshPage },
        { path: "subjects", children: [{ index: true, element: freshPage }, { path: ":subjectId", element: freshPage }] },
        { path: "papers", children: [{ index: true, element: freshPage }, { path: ":subjectId", children: [{ index: true, element: freshPage }, { path: ":topicId", element: freshPage }] }] },
        { path: "deadlines", element: freshPage },
        { path: "planner", children: [{ index: true, element: freshPage }, { path: ":subjectId", element: freshPage }] },
        { path: "announcements", element: freshPage },
        { path: "ai", element: freshPage },
        { path: "imports", element: freshPage },
        { path: "bookmarks", element: freshPage },
        { path: "quiz-lab", element: <QuizLab workspace={workspace} /> },
        { path: "quiz-lab/:attemptId", element: <QuizLab workspace={workspace} /> },
        { path: "classroom", element: <ClassroomPage workspace={workspace} /> },
        { path: "settings", element: freshPage },
        { path: "question-bank", element: (workspace.context?.can_manage_question_bank || workspace.context?.is_platform_admin) ? <FreshQuestionBank workspace={workspace} /> : <Navigate to="/home" replace /> },
        { path: "admin", element: workspace.context?.is_platform_admin ? <FreshAdmin workspace={workspace} /> : workspace.context?.is_college_admin ? <FreshCollegeAdmin workspace={workspace} /> : <Navigate to="/home" replace /> },
        { path: "*", element: <Navigate to="/home" replace /> },
      ],
    },
  ]);

  return <Suspense fallback={<div className="fresh-loading-page" aria-live="polite" aria-busy="true"><span className="fresh-loading-glyph" /><span>Opening your workspace…</span></div>}>{page}</Suspense>;
}
