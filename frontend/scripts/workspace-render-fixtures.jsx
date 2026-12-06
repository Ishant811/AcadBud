import OverviewPage from "../src/features/overview/OverviewPage.jsx";
import DeadlinesPage from "../src/features/planning/DeadlinesPage.jsx";
import StudyPlannerPage from "../src/features/planning/StudyPlannerPage.jsx";
import AccountSecurityPanel from "../src/features/settings/AccountSecurityPanel.jsx";
import LegalPage from "../src/features/legal/LegalPages.jsx";
import assert from "node:assert/strict";
import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SavedQuestionsPage from "../src/features/revision/SavedQuestionsPage.jsx";
import StudyAssistantPage from "../src/features/study-assistant/StudyAssistantPage.jsx";
import PaperImportsPage from "../src/features/pdf-imports/PaperImportsPage.jsx";
import UpdatesPage from "../src/features/updates/UpdatesPage.jsx";
import SyllabusPage from "../src/features/syllabus/SyllabusPage.jsx";
import QuestionLabPage from "../src/features/practice/QuestionLabPage.jsx";
import QuestionBankManagement from "../src/features/question-bank/QuestionBankManagement.jsx";
import PlatformAdminPage from "../src/features/admin/PlatformAdminPage.jsx";
import CollegeAdminPage from "../src/features/admin/CollegeAdminPage.jsx";
import QuizLab from "../src/features/quiz/QuizLab.jsx";
import QuizBuilder from "../src/features/quiz/QuizBuilder.jsx";
import QuizTaking from "../src/features/quiz/QuizTaking.jsx";
import QuizResults from "../src/features/quiz/QuizResults.jsx";
import ClassroomPage from "../src/features/classroom/ClassroomPage.jsx";
import FlashcardsPage from "../src/features/flashcards/FlashcardsPage.jsx";
import WorkspaceShell from "../src/components/layout/WorkspaceShell.jsx";
import AuthScreen from "../src/features/auth/AuthScreen.jsx";
import StudentOnboarding from "../src/features/auth/StudentOnboarding.jsx";
import SettingsPage from "../src/features/settings/SettingsPage.jsx";
import { AuditEntry } from "../src/features/admin/AuditLogPage.jsx";

const noop = () => Promise.resolve({ items: [] });
const endpoint = new Proxy({}, { get: () => noop });
const topic = { id: 101, name: "Limits and continuity", code: "MTH-U1-T1" };
const unit = {
  id: 11,
  title: "Differential calculus",
  number: 1,
  topics: [topic],
};
const subject = {
  id: 1,
  code: "MTH101",
  name: "Engineering mathematics",
  type: "theory",
  units: [unit],
};
const quizApi = {
  history: noop,
  active: noop,
  get: noop,
  results: noop,
  create: noop,
};
const workspaceApi = {
  revision: { dashboard: noop },
  flashcards: endpoint,
  quizzes: quizApi,
  classroom: endpoint,
  notifications: endpoint,
  bookmarks: endpoint,
};
const fixture = {
  page: "home",
  user: { id: 1, email: "render@example.test", full_name: "Render Check" },
  context: { classes: [], faculty_assignments: [], student_selection: {} },
  subjects: [subject],
  syllabus: { ...subject, units: [unit] },
  versionedSyllabus: { subjects: [subject] },
  topicRows: [
    {
      ...topic,
      subject_id: 1,
      subjectName: subject.name,
      unitTitle: unit.title,
      unitNumber: 1,
    },
  ],
  selectedSubjectId: "",
  selectedTopicId: "",
  paperCategory: "pyq",
  practiceColleges: [],
  questions: [
    {
      id: 201,
      topic_id: 101,
      question_text: "Define a continuous function.",
      question_type: "descriptive",
      exam_year: 2025,
      question_no: "1a",
      marks: 2,
    },
  ],
  dashboard: {},
  progress: [],
  deadlines: [],
  studyPlan: [],
  announcements: [],
  notifications: [],
  bookmarks: [],
  imports: [],
  pendingProposals: [],
  cohortOptions: [],
  aiTask: "explain",
  aiContent: "",
  search: "",
  searchResults: { subjects: [], topics: [], questions: [] },
  theme: "light",
  workspaceApi,
  questionBankApi: endpoint,
  adminApi: endpoint,
  onboardingApi: endpoint,
  searchInputRef: { current: null },
  mobileDrawerRef: { current: null },
};
for (const name of [
  "setPage",
  "setSelectedSubjectId",
  "setSelectedTopicId",
  "setPaperCategory",
  "setSelectedPracticeCollege",
  "setConsent",
  "setAiTask",
  "setAiContent",
  "setAiContext",
  "setTheme",
  "setOnboardingOpen",
  "setMobileDrawerOpen",
  "setMobileSearchOpen",
  "setSearch",
  "setSelectedCohortId",
  "setSidebarCollapsed",
  "setError",
  "setNotice",
  "openSearchResult",
  "retrySearch",
  "logout",
  "retryDashboard",
  "retryCatalogue",
  "loadProgress",
  "retryDeadlines",
  "retryPlan",
  "retryAnnouncements",
  "retryNotifications",
  "retrySyllabus",
  "retryFrequency",
  "retryQuestions",
  "retryPracticeColleges",
  "retryImports",
  "retryPendingProposals",
  "retryBookmarks",
  "retrySubjectOptions",
  "retryPracticeSummary",
  "loadPlan",
  "runAction",
  "markRead",
])
  fixture[name] = noop;

function render(
  Component,
  props,
  route = "/",
  pattern = "*",
  cacheEntries = [],
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  for (const [key, data] of cacheEntries) client.setQueryData(key, data);
  try {
    return renderToString(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={pattern} element={<Component {...props} />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  } finally {
    client.clear();
  }
}

export function checkWorkspaceRenders() {
  let count = 0;
  const unavailableOverview = render(OverviewPage, { workspace: {
    ...fixture, progressError: true, deadlinesError: true,
    practiceSummaryError: true,
  } }, "/home");
  assert.match(unavailableOverview, /Deadlines unavailable/);
  assert.doesNotMatch(unavailableOverview, /No open deadlines/);
  assert.doesNotMatch(unavailableOverview, /NaN%|undefined%/);
  count++;
  const collegeOverview = render(OverviewPage, { workspace: {
    ...fixture, context: { is_college_admin: true, faculty_assignments: [{ subject_id: 1 }] },
  } }, "/home");
  assert.match(collegeOverview, /data-workspace="college-admin"/);
  assert.match(collegeOverview, /Access scope unavailable/);
  assert.doesNotMatch(collegeOverview, /data-workspace="faculty-dashboard"/);
  count++;
  const failedDeadlines = render(DeadlinesPage, { workspace: {
    ...fixture, page: "deadlines", deadlines: [], deadlinesError: "offline",
  } }, "/deadlines");
  assert.match(failedDeadlines, /Commitments unavailable/);
  assert.match(failedDeadlines, /Calendar unavailable/);
  assert.doesNotMatch(failedDeadlines, /No commitments in this view/);
  count++;
  const failedPlanner = render(StudyPlannerPage, { workspace: {
    ...fixture, page: "planner", studyPlan: [], studyPlanError: "offline",
  } }, "/planner/1");
  assert.match(failedPlanner, /Study plan unavailable/);
  assert.doesNotMatch(failedPlanner, /No sessions planned/);
  count++;
  for (const page of [
    "home",
    "subjects",
    "papers",
    "deadlines",
    "planner",
    "announcements",
    "ai",
    "imports",
    "bookmarks",
    "settings",
  ]) {
    const html = render(
      ({ subjects: SyllabusPage, papers: QuestionLabPage, settings: SettingsPage, home: OverviewPage, deadlines: DeadlinesPage, planner: StudyPlannerPage, announcements: UpdatesPage, ai: StudyAssistantPage, imports: PaperImportsPage, bookmarks: SavedQuestionsPage })[page],
      { workspace: { ...fixture, page } },
      `/${page}`,
    );
    assert.match(html, /<h1[ >]/, `${page} must have a visible page heading`);
    assert.doesNotMatch(
      html,
      /NaN|undefined%/,
      `${page} must not display invalid academic values`,
    );
    count++;
  }
  const library = render(
    QuestionLabPage,
    { workspace: { ...fixture, page: "papers" } },
    "/papers",
  );
  const generatedQuiz = render(StudyAssistantPage, { workspace: {
    ...fixture, page: "ai", aiContent: "Create practice questions",
    aiResult: { task: "make_quiz", result: { questions: ["Fixture quiz question"], answer_key: ["protected key fixture"] } },
  } }, "/ai");
  const savedMath = render(SavedQuestionsPage, { workspace: {
    ...fixture, page: "bookmarks", bookmarks: [{ id: 4, question_id: 27, question_text: "Matrix $x^2$ fixture", options: [{ key: "A", text: "Option fixture", is_correct: true }], matrix_data: [["Matrix cell fixture"]], image_url: "/uploads/fixture.png", answer_text: "Protected answer fixture" }],
  } }, "/bookmarks");
  assert.match(savedMath, /Matrix cell fixture/);
  assert.match(savedMath, /Option fixture/);
  assert.match(savedMath, /fresh-revision-diagram/);
  assert.doesNotMatch(savedMath, /Protected answer fixture|is_correct/);
  assert.doesNotMatch(savedMath, /class="fresh-revision-engine-metrics"/);
  count++;
  assert.match(generatedQuiz, /Fixture quiz question/);
  assert.match(generatedQuiz, /Reveal answer key/);
  assert.doesNotMatch(generatedQuiz, /protected key fixture/);
  count++;
  const overLimit = render(StudyAssistantPage, { workspace: {
    ...fixture, page: "ai", aiContent: "Request", aiContext: { material: "x".repeat(12000), title: "Large source" },
  } }, "/ai");
  assert.match(overLimit, /12,000-character API limit/);
  assert.match(overLimit, /type="submit"[^>]*disabled=""/);
  count++;
  const extractionWarnings = render(PaperImportsPage, { workspace: {
    ...fixture, page: "imports", imports: [{ id: 7, original_filename: "fixture.pdf", status: "needs_review", result_summary: { questions: [], text_truncated: true, warnings: ["Check source formatting"], source_pages: [2, 1, 2] } }],
  } }, "/imports");
  assert.match(extractionWarnings, /Extraction input was truncated/);
  assert.match(extractionWarnings, /Check source formatting/);
  assert.match(extractionWarnings, /No question candidates extracted/);
  assert.doesNotMatch(extractionWarnings, /Approve &amp; add/);
  count++;
  assert.match(library, /Your subjects/);
  assert.match(library, /Engineering mathematics/);
  const reader = render(
    QuestionLabPage,
    {
      workspace: {
        ...fixture,
        page: "papers",
        selectedSubjectId: "1",
        selectedTopicId: "101",
      },
    },
    "/papers/1/101",
    "/papers/:subjectId/:topicId",
    [[["bank-reader", fixture.user?.id, fixture.activeCohortId, "1",
      {subject_id:"1", topic_id:"101", category:"pyq", order:"newest"}, 0],
      {items:fixture.questions,total:fixture.questions.length}]],
  );
  assert.match(reader, /Define a continuous function/);
  assert.match(reader, /Reveal verified answer/);
  assert.doesNotMatch(
    reader,
    /Verified solution<\/b>/,
    "answer content must remain hidden until explicitly requested",
  );
  count++;
  const audit = render(AuditEntry, {
    event: {
      id: 71,
      action: "question.updated",
      title: "Question updated",
      category: "content",
      actor_label: "Content editor",
      target_label: "Question 4a",
      college_name: "Example college",
      resource_type: "question",
      resource_id: "31",
      created_at: "2026-11-15T12:00:00Z",
      record_version: 1,
      changes: [
        { field: "marks", before: 2, after: 5, values_recorded: true },
        { field: "answer_text", values_recorded: false },
      ],
      event_data: { category: "pyq" },
    },
    onCopy: noop,
  });
  assert.match(audit, /Content editor/);
  assert.match(audit, /Question 4a/);
  assert.match(audit, /Before/);
  assert.match(audit, /After/);
  assert.match(audit, /Copy transcript/);
  assert.doesNotMatch(audit, /<pre|&quot;marks&quot;/);
  count++;
  const course = render(
    SyllabusPage,
    { workspace: { ...fixture, page: "subjects", selectedSubjectId: "1" } },
    "/subjects/1",
    "/subjects/:subjectId",
  );
  assert.match(course, /Differential calculus/);
  count++;
  const practicalSyllabus = {
    ...subject,
    type: "lab",
    units: [
      { ...unit, topics: [], catalogue: { unit_kind: "lab_experiment_list" } },
    ],
    lab_activities: [
      {
        activity_code: "LAB-U01-A01",
        activity_title: "Print Your Name",
        activity_type: "Experiment",
        unit_number: "1",
        activity_source_text: "Print your name using a program.",
        source_page: "2",
      },
    ],
    resources: [
      { resource_id: "LAB-R001", display_text: "Official course textbook" },
    ],
    course_details: [
      {
        item_code: "CO1",
        detail_type: "course_outcome",
        detail_text: "Write a simple program.",
      },
    ],
  };
  const practical = render(
    SyllabusPage,
    {
      workspace: {
        ...fixture,
        page: "subjects",
        subjects: [{ ...subject, type: "lab" }],
        selectedSubjectId: "1",
        syllabus: practicalSyllabus,
      },
    },
    "/subjects/1",
    "/subjects/:subjectId",
  );
  assert.match(practical, /Print Your Name/);
  assert.match(practical, /Official course textbook/);
  assert.match(practical, /Write a simple program/);
  assert.doesNotMatch(practical, /Not enough verified papers yet/);
  count++;
  const platform = {
    ...fixture,
    context: {
      ...fixture.context,
      is_platform_admin: true,
      can_manage_question_bank: true,
    },
  };
  const college = {
    ...fixture,
    context: {
      ...fixture.context,
      is_college_admin: true,
      college_admin_grants: [{ college_id: 1, college_name: "Test college" }],
    },
  };
  for (const [Component, workspace] of [
    [QuestionBankManagement, platform],
    [PlatformAdminPage, platform],
    [CollegeAdminPage, college],
    [QuizLab, fixture],
    [ClassroomPage, fixture],
    [FlashcardsPage, fixture],
  ]) {
    const html = render(Component, { workspace });
    assert.match(html, /<h1[ >]/);
    assert.doesNotMatch(html, /NaN|undefined%/);
    count++;
  }
  for (const context of [
    fixture.context,
    {
      ...fixture.context,
      faculty_assignments: [
        { cohort_id: 1, subject_id: 1, subject_name: subject.name },
      ],
    },
    platform.context,
    college.context,
  ]) {
    for (const sidebarCollapsed of [false, true]) {
      const html = render(
        WorkspaceShell,
        { workspace: { ...fixture, context, sidebarCollapsed } },
        "/home",
      );
      assert.match(html, /aria-label="Workspace navigation"/);
      assert.match(html, /aria-label="Settings"/);
      assert.match(html, /aria-label="Syllabus"/);
      assert.equal(html.includes("ab-shell is-compact"), sidebarCollapsed);
      assert.doesNotMatch(
        html,
        /fresh-sidebar|fresh-toast|fresh-progress-line/,
      );
      count++;
    }
  }
  const choice = {
    id: 202,
    question_text: "Which value equals two?",
    question_type: "single_choice",
    marks: 1,
    topic_name: topic.name,
    options: [
      { key: "A", text: "1" },
      { key: "B", text: "2" },
    ],
    selected_option_keys: [],
  };
  const attempt = {
    id: 9,
    status: "in_progress",
    mode: "quick",
    title: "Mathematics quiz",
    total_questions: 1,
    questions: [choice],
  };
  const taking = render(QuizTaking, {
    attempt,
    workspace: fixture,
    onResult: noop,
    onBackToBuilder: noop,
  });
  assert.match(taking, /Submit quiz/);
  assert.match(taking, /Which value equals two/);
  assert.doesNotMatch(taking, /Verified answer/);
  count++;
  const result = {
    ...attempt,
    status: "submitted",
    score_percent: 100,
    correct_count: 1,
    incorrect_count: 0,
    unanswered_count: 0,
    needs_review_count: 0,
    gradable_count: 1,
    elapsed_seconds: 30,
    questions: [
      {
        ...choice,
        outcome: "correct",
        correct_option_keys: ["B"],
        selected_option_keys: ["B"],
        answer_was_verified: true,
      },
    ],
  };
  const reviewed = render(QuizResults, {
    result,
    workspace: fixture,
    onNewQuiz: noop,
    onOpenHistory: noop,
  });
  assert.match(reviewed, /100%/);
  assert.match(reviewed, /Verified answer/);
  count++;
  const faculty = {
    ...fixture,
    context: {
      ...fixture.context,
      faculty_assignments: [
        {
          cohort_id: 1,
          subject_id: 1,
          subject_name: subject.name,
          branch: "CSE",
        },
      ],
    },
  };
  assert.match(
    render(ClassroomPage, { workspace: faculty }),
    /Class assessments/,
  );
  assert.match(
    render(OverviewPage, { workspace: { ...faculty, page: "home" } }),
    /<h1[ >]/,
  );
  assert.match(
    render(OverviewPage, { workspace: { ...platform, page: "home" } }),
    /<h1[ >]/,
  );
  count += 3;
  for (const permitted of [false, true]) {
    const html = render(OverviewPage, {
      workspace: {
        ...faculty,
        page: "home",
        context: { ...faculty.context, can_manage_question_bank: permitted },
      },
    });
    assert.match(html, /ab-content-workflow/);
    assert.match(html, /Check extracted questions before adding them/);
    const workflow = html.slice(
      html.indexOf("ab-content-workflow"),
      html.indexOf("</section>", html.indexOf("ab-content-workflow")),
    );
    if (permitted) assert.match(workflow, /Question studio/);
    else assert.doesNotMatch(workflow, /Question studio/);
    count++;
  }
  const auth = render(AuthScreen, { onSubmit: noop });
  assert.match(auth, /entry-product/);
  assert.match(auth, /Syllabus\./);
  assert.match(auth, /Explore workspace features/);
  assert.doesNotMatch(auth, /Illustrative preview/);
  count++;
  for (const section of [
    "account",
    "study",
    "notifications",
    "appearance",
    "academic",
    "privacy",
    "security",
    "service",
  ]) {
    const html = render(
      SettingsPage,
      {
        workspace: {
          ...fixture,
          preferences: { study_items_per_day: 4, quiz_question_count: 15 },
          savePreferences: noop,
        },
      },
      `/settings?section=${section}`,
    );
    assert.match(html, /ACCOUNT PREFERENCES/);
    assert.match(html, /ab-settings-panel/);
    if (section === "study") assert.match(html, /value="15"/);
    if (section === "privacy")
      assert.match(html, /not a complete account export/);
    count++;
  }
  const teachingSettings = render(
    SettingsPage,
    {
      workspace: {
        ...faculty,
        preferences: {
          assessment_duration_minutes: 47,
          assessment_attempt_limit: 2,
        },
      },
    },
    "/settings?section=teaching",
  );
  assert.match(teachingSettings, /value="47"/);
  assert.match(teachingSettings, /value="2" selected/);
  count++;
  const customQuiz = render(
    QuizBuilder,
    {
      workspace: {
        ...fixture,
        preferences: { quiz_question_count: 13, quiz_duration_minutes: 7 },
      },
      history: [],
      onResume: noop,
      onOpenHistory: noop,
    },
    "/quiz-lab",
  );
  assert.match(customQuiz, /13<!-- --> questions|13 questions/);
  assert.match(customQuiz, /7 minutes/);
  count++;
  assert.match(
    render(StudentOnboarding, {
      onboardingApi: endpoint,
      context: fixture.context,
      onComplete: noop,
    }),
    /Choose your college and course/,
  );
  count++;
  for (const provider of ["legacy", "supabase"]) {
    const data = {
      provider,
      email: "security@example.com",
      email_verified: provider === "supabase",
      local_password_available: provider === "legacy",
      session_count: 1,
      sessions: [
        {
          id: "session-1",
          device_label: "Firefox on Windows",
          current: true,
          created_at: "2026-11-15T08:00:00Z",
          expires_at: "2026-11-22T08:00:00Z",
        },
      ],
      recent_activity: [
        {
          id: 1,
          action: "auth.session_started",
          created_at: "2026-11-15T08:00:00Z",
        },
      ],
    };
    const html = render(
      AccountSecurityPanel,
      { w: { ...fixture, accountApi: { security: noop } } },
      "/settings?section=security",
      "*",
      [[["account-security", fixture.user.id, 0], data]],
    );
    assert.match(html, /Firefox on Windows/);
    assert.match(html, /Sign out all sessions/);
    assert.match(html, /Current password/);
    assert.match(html, /Session started/);
    assert.match(
      html,
      provider === "legacy"
        ? /Not verified by AcadBud/
        : /Verified through Supabase/,
    );
    count++;
  }
  for (const kind of ["terms", "privacy"]) {
    const html = render(LegalPage, { kind }, `/${kind}`);
    assert.match(html, /Effective date:/);
    assert.doesNotMatch(
      html,
      /draft|pending confirmation|details to finalise|proposed contact/i,
    );
    assert.match(html, /support@acadbud.in/);
    assert.match(html, /<p>AcadBud<\/p>/);
    if (kind === "privacy") {
      assert.match(html, /up to 90 days/);
      assert.match(html, /date account deletion is completed/);
      assert.match(html, /irreversibly anonymise/);
    }
    assert.match(html, /href="\/terms"/);
    assert.match(html, /href="\/privacy"/);
    count++;
  }
  console.log(
    `${count} workspace render checks passed without starting a server.`,
  );
}
