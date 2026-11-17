import {
  ArrowUpRight,
  CalendarClock,
  FileQuestion,
  MessageSquareText,
  Upload,
} from "lucide-react";
import { Surface, Eyebrow } from "@/components/workspace/WorkspacePageUI.jsx";

export default function ContentWorkflow({ w }) {
  const actions = [
    ...(w.context?.can_manage_question_bank || w.context?.is_platform_admin
      ? [
          {
            page: "question-bank",
            label: "Question studio",
            detail: "Write questions and verify answers.",
            icon: FileQuestion,
          },
        ]
      : []),
    {
      page: "imports",
      label: "Review paper imports",
      detail: "Check extracted questions before adding them.",
      icon: Upload,
    },
    {
      page: "deadlines",
      label: "Class deadlines",
      detail: "Manage due dates for your assigned classes.",
      icon: CalendarClock,
    },
    {
      page: "announcements",
      label: "Publish an announcement",
      detail: "Keep your classes informed.",
      icon: MessageSquareText,
    },
  ];
  return (
    <Surface className="ab-content-workflow">
      <header>
        <Eyebrow>CONTENT WORKFLOW</Eyebrow>
        <h2>Course material & updates</h2>
        <p>The tools for your teaching workspace.</p>
      </header>
      <div className="ab-workflow-actions">
        {actions.map(({ page, label, detail, icon: Icon }) => (
          <button type="button" key={page} onClick={() => w.setPage(page)}>
            <span className="ab-workflow-icon">
              <Icon size={19} />
            </span>
            <span className="ab-workflow-copy">
              <b>{label}</b>
              <small>{detail}</small>
            </span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
    </Surface>
  );
}
