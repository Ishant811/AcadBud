import {
  House,
  CalendarDays,
  ClipboardCheck,
  Layers3,
  BookOpen,
  FileQuestion,
  CalendarClock,
  ListTodo,
  Megaphone,
  Sparkles,
  FileUp,
  Bookmark,
  Settings2,
  MoreHorizontal,
  LibraryBig,
  ShieldCheck,
} from "lucide-react";

const STUDENT_GROUPS = [
  {
    label: "Study",
    items: [
      { id: "home", label: "Overview", icon: House },
      { id: "subjects", label: "Syllabus", icon: BookOpen },
      { id: "papers", label: "Question bank", icon: FileQuestion },
      { id: "quiz-lab", label: "Practice quizzes", icon: ClipboardCheck },
      { id: "classroom", label: "Class assessments", icon: Layers3 },
    ],
  },
  {
    label: "Organise",
    items: [
      { id: "planner", label: "Study planner", icon: CalendarDays },
      { id: "deadlines", label: "Deadlines", icon: CalendarClock },
      { id: "announcements", label: "Updates & inbox", icon: Megaphone },
    ],
  },
  {
    label: "Your tools",
    items: [
      { id: "bookmarks", label: "Saved questions", icon: Bookmark },
      { id: "flashcards", label: "Flashcards", icon: Layers3 },
      { id: "ai", label: "Study assistant", icon: Sparkles },
      { id: "imports", label: "Paper imports", icon: FileUp },
    ],
  },
];
const FACULTY_GROUPS = [
  {
    label: "Teaching",
    items: [
      { id: "home", label: "Overview", icon: House },
      { id: "subjects", label: "Syllabus", icon: BookOpen },
      { id: "classroom", label: "Class assessments", icon: ClipboardCheck },
      {
        id: "question-bank",
        label: "Question studio",
        icon: FileQuestion,
        capability: "can_manage_question_bank",
      },
      { id: "imports", label: "Paper imports", icon: FileUp },
    ],
  },
  {
    label: "Class workspace",
    items: [
      { id: "deadlines", label: "Deadlines", icon: CalendarClock },
      { id: "planner", label: "Study planner", icon: CalendarDays },
      { id: "announcements", label: "Updates & inbox", icon: Megaphone },
      { id: "ai", label: "Study assistant", icon: Sparkles },
      { id: "bookmarks", label: "Saved questions", icon: Bookmark },
    ],
  },
];
const COLLEGE_ADMIN_GROUPS = [
  {
    label: "Institution",
    items: [
      { id: "home", label: "Overview", icon: House },
      { id: "admin", label: "College management", icon: ShieldCheck },
      { id: "subjects", label: "Syllabus", icon: BookOpen },
      { id: "papers", label: "Question bank", icon: FileQuestion },
    ],
  },
  {
    label: "Academic work",
    items: [
      { id: "deadlines", label: "Deadlines", icon: CalendarClock },
      { id: "announcements", label: "Updates & inbox", icon: Megaphone },
      { id: "planner", label: "Study planner", icon: CalendarDays },
    ],
  },
];
const PLATFORM_GROUPS = [
  {
    label: "Manage",
    items: [
      { id: "home", label: "Overview", icon: House },
      { id: "admin", label: "Platform management", icon: ShieldCheck },
      { id: "question-bank", label: "Question studio", icon: FileQuestion },
      { id: "imports", label: "Paper imports", icon: FileUp },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { id: "subjects", label: "Syllabus", icon: BookOpen },
      { id: "papers", label: "Question bank", icon: Layers3 },
    ],
  },
];
const ACCOUNT_GROUP = {
  label: "Account",
  items: [{ id: "settings", label: "Settings", icon: Settings2 }],
};
export const PAGE_LABELS = {
  home: "Overview",
  subjects: "Syllabus",
  papers: "Question bank",
  deadlines: "Deadlines",
  planner: "Study planner",
  announcements: "Updates & inbox",
  ai: "Study assistant",
  imports: "Paper imports",
  bookmarks: "Saved questions",
  flashcards: "Flashcards",
  "quiz-lab": "Practice quizzes",
  classroom: "Class assessments",
  settings: "Settings",
  admin: "Management",
  "question-bank": "Question studio",
};
export function roleFor(context) {
  return context?.is_platform_admin
    ? "platform"
    : context?.is_college_admin
      ? "college"
      : context?.faculty_assignments?.length
        ? "faculty"
        : "student";
}
export function groupsFor(role, context) {
  const base = {
    student: STUDENT_GROUPS,
    faculty: FACULTY_GROUPS,
    college: COLLEGE_ADMIN_GROUPS,
    platform: PLATFORM_GROUPS,
  }[role];
  return [
    ...base.map((group) => ({
      ...group,
      items: group.items
        .map((item) => ({
          ...item,
          label:
            item.id === "admin"
              ? item.label
              : PAGE_LABELS[item.id] || item.label,
        }))
        .filter((item) => !item.capability || context?.[item.capability]),
    })),
    ACCOUNT_GROUP,
  ];
}

export const NAV = [
  { id: "home", label: "Overview", icon: House, group: "STUDY" },
  { id: "subjects", label: "Syllabus", icon: BookOpen, group: "STUDY" },
  {
    id: "papers",
    label: "Question bank",
    icon: FileQuestion,
    group: "STUDY",
  },
  {
    id: "deadlines",
    label: "Deadlines",
    icon: CalendarClock,
    group: "ORGANIZE",
  },
  { id: "planner", label: "Study planner", icon: ListTodo, group: "ORGANIZE" },
  {
    id: "announcements",
    label: "Updates & inbox",
    icon: Megaphone,
    group: "ORGANIZE",
  },
  { id: "ai", label: "Study assistant", icon: Sparkles, group: "TOOLS" },
  { id: "imports", label: "Paper imports", icon: FileUp, group: "TOOLS" },
  {
    id: "question-bank",
    label: "Question studio",
    icon: LibraryBig,
    group: "ADMIN",
    capability: "can_manage_question_bank",
  },
  {
    id: "admin",
    label: "Admin panel",
    icon: ShieldCheck,
    group: "ADMIN",
    capability: "is_platform_admin",
  },
];

export const LIBRARY_NAV = [
  { id: "bookmarks", label: "Saved questions", icon: Bookmark },
];

export const ACCOUNT_NAV = [
  { id: "settings", label: "Settings", icon: Settings2 },
];

export const MOBILE_NAV = [
  { id: "home", label: "Overview", icon: House },
  { id: "subjects", label: "Syllabus", icon: BookOpen },
  { id: "papers", label: "Question bank", icon: FileQuestion },
  { id: "deadlines", label: "Deadlines", icon: CalendarClock },
  { id: "more", label: "More", icon: MoreHorizontal },
];
