import { PAGE_LABELS } from "@/app/navigation.js";

import { useNavigate } from "react-router-dom";
import { BookOpenCheck } from "lucide-react";
import { ClassroomAction, PageHeading, Message } from "./ClassroomUI.jsx";

import StudentAssessments from "./StudentAssessments.jsx";
import FacultyAssessments from "./FacultyAssessments.jsx";
export default function ClassroomPage({ workspace }) {
  const navigate = useNavigate();
  const context = workspace?.context || {};
  const api = workspace?.workspaceApi?.classroom;
  const isFaculty = Boolean(context.is_platform_admin || (context.faculty_assignments || []).length);

  if (!api) {
    return <div className="fresh-workspace" data-workspace="classroom-assessments"><PageHeading eyebrow="TEACH / ASSESS" title={PAGE_LABELS.classroom} description="A scoped classroom assessment workflow." /><Message kind="error">The classroom API is not available in this workspace. Refresh the application and try again.</Message></div>;
  }

  if (!isFaculty) return <div className="fresh-workspace" data-workspace="classroom-assessments">
    <>
      <PageHeading eyebrow="LEARN / ASSESS" title={PAGE_LABELS.classroom} description="Take quizzes published by your faculty, review your results, and use feedback to decide what to revise next." actions={<ClassroomAction variant="outline" onClick={() => navigate("/quiz-lab")}><BookOpenCheck size={15} /> Open practice quizzes</ClassroomAction>} />
      <StudentAssessments api={api} navigate={navigate} />
    </>
  </div>;

  return <FacultyAssessments preferences={workspace.preferences} api={api} context={context} />;
}
