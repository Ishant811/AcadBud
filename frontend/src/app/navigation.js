import {
  House,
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

export const NAV = [
  { id: "home", label: "Home", icon: House, group: "STUDY" },
  { id: "subjects", label: "Syllabus", icon: BookOpen, group: "STUDY" },
  {
    id: "papers",
    label: "PYQs & practice",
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
    label: "Announcements",
    icon: Megaphone,
    group: "ORGANIZE",
  },
  { id: "ai", label: "AI study buddy", icon: Sparkles, group: "TOOLS" },
  { id: "imports", label: "PDF imports", icon: FileUp, group: "TOOLS" },
  {
    id: "question-bank",
    label: "Question bank",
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
  { id: "bookmarks", label: "Bookmarks", icon: Bookmark },
];

export const ACCOUNT_NAV = [
  { id: "settings", label: "Settings", icon: Settings2 },
];

export const MOBILE_NAV = [
  { id: "home", label: "Home", icon: House },
  { id: "subjects", label: "Syllabus", icon: BookOpen },
  { id: "papers", label: "PYQs", icon: FileQuestion },
  { id: "deadlines", label: "Deadlines", icon: CalendarClock },
  { id: "more", label: "More", icon: MoreHorizontal },
];
