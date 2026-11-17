import { PAGE_LABELS } from "@/app/navigation.js";
import {
  WorkspaceHeading,
  EmptyState,
  WorkspaceButton,
  WorkspacePanel,
  WorkspaceField,
} from "@/components/ui/WorkspacePrimitives.jsx";
import { RefreshCw } from "lucide-react";

const PAGE_META = {
  home: [
    "Overview",
    "Your courses and upcoming academic work.",
    "01 / OVERVIEW",
  ],
  subjects: [
    "Syllabus",
    "Browse your curriculum and track topic progress.",
    "02 / LEARNING",
  ],
  papers: [
    "Question Bank",
    "Practice with questions from your course materials.",
    "03 / PRACTICE",
  ],
  deadlines: [
    "Deadlines",
    "Review upcoming due dates and commitments.",
    "04 / PLANNING",
  ],
  planner: [
    "Study Planner",
    "Schedule focused study sessions around your week.",
    "05 / PLANNING",
  ],
  announcements: [
    "Announcements",
    "Course updates and academic notices.",
    "06 / UPDATES",
  ],
  ai: [
    "Study Assistant",
    "Work through concepts with your course context.",
    "07 / STUDY TOOLS",
  ],
  imports: [
    "Paper Imports",
    "Review extracted questions before adding them to the bank.",
    "08 / CONTENT",
  ],
  "quiz-lab": [
    "Quiz Lab",
    "Build and review assessments from the question bank.",
    "09 / ASSESSMENTS",
  ],
  bookmarks: [
    "Saved Questions",
    "Return to questions you want to review.",
    "10 / STUDY TOOLS",
  ],
  settings: [
    "Settings",
    "Manage your account and academic context.",
    "11 / ACCOUNT",
  ],
  admin: [
    "Administration",
    "Manage access, institutions and academic content.",
    "12 / ADMINISTRATION",
  ],
  "question-bank": [
    "Question Bank",
    "Maintain questions, answers and source records.",
    "13 / CONTENT",
  ],
};

export function PageHeader({
  page,
  eyebrow,
  title,
  description,
  actions,
  compact = false,
}) {
  const meta = PAGE_META[page] || ["Workspace", "", "ACADBUD"];
  return (
    <WorkspaceHeading
      eyebrow={eyebrow || meta[2]}
      title={title || PAGE_LABELS[page] || meta[0]}
      description={description || meta[1]}
      actions={actions}
      compact={compact}
    />
  );
}
export function Action({
  children,
  onClick,
  type = "button",
  variant = "solid",
  disabled = false,
  title,
  ariaLabel,
  ariaExpanded,
  ariaControls,
  className = "",
}) {
  return (
    <WorkspaceButton
      variant={variant}
      type={type}
      title={title}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      className={className}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </WorkspaceButton>
  );
}
export function Surface({
  children,
  className = "",
  as: Element = "section",
  ...props
}) {
  return (
    <WorkspacePanel as={Element} className={className} {...props}>
      {children}
    </WorkspacePanel>
  );
}
export function Eyebrow({ children }) {
  return <span className="fresh-overline">{children}</span>;
}
export function Metric({ label, value, note, icon: Icon, tone = "sage" }) {
  return (
    <div className={`fresh-metric tone-${tone}`}>
      <div className="fresh-metric-top">
        <span>{label}</span>
        {Icon ? <Icon size={17} /> : null}
      </div>
      <strong>{value}</strong>
      {note ? <small>{note}</small> : null}
    </div>
  );
}
export function ProgressLine({ value = 0, label = "Progress" }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div
      className="fresh-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={safe}
      aria-valuetext={`${safe}% complete`}
    >
      <span style={{ width: `${safe}%` }} />
    </div>
  );
}
export function BlankSlate(props) {
  return <EmptyState {...props} />;
}
export function StaleNotice({ label, onRetry }) {
  return (
    <div className="fresh-message fresh-stale-notice" role="status">
      <span>
        The latest refresh for {label} failed. Showing the last successfully
        loaded data, which may be out of date.
      </span>
      {onRetry && (
        <Action
          variant="outline"
          onClick={() => {
            void Promise.resolve()
              .then(onRetry)
              .catch(() => {});
          }}
        >
          <RefreshCw size={14} /> Retry
        </Action>
      )}
    </div>
  );
}
export function StaleDataNotices({ items = [] }) {
  const staleItems = items.filter((item) => item.stale);
  if (!staleItems.length) return null;
  return (
    <div className="fresh-stale-stack" aria-label="Data freshness notices">
      {staleItems.map((item) => (
        <StaleNotice key={item.label} label={item.label} onRetry={item.retry} />
      ))}
    </div>
  );
}
export function Field({ label, children, hint }) {
  return (
    <WorkspaceField label={label} hint={hint}>
      {children}
    </WorkspaceField>
  );
}
export function Tag({ children, tone = "default" }) {
  return <span className={`fresh-tag tag-${tone}`}>{children}</span>;
}
