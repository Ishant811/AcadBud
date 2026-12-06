import { checkConsolidationInteractions } from "./consolidation-interactions.jsx";
import { checkMathSecurityInteractions } from "./math-security-interactions.jsx";
import CurriculumPackageImporter from "../src/features/admin/components/CurriculumPackageImporter.jsx";
import { createApiClient } from "../src/lib/api/client.js";
import SettingsPage from "../src/features/settings/SettingsPage.jsx";
import {
  WorkspaceLoading,
  WorkspaceToast,
} from "../src/components/ui/WorkspacePrimitives.jsx";
import { ApiError } from "../src/lib/apiErrors.js";
import { readFileSync } from "node:fs";
import postcss from "postcss";
import SyllabusPage from "../src/features/syllabus/SyllabusPage.jsx";
import QuestionLabPage from "../src/features/practice/QuestionLabPage.jsx";
import SubjectPicker from "../src/features/practice/SubjectPicker.jsx";
import { memoryKey, rememberUnit } from "../src/features/practice/questionBankPosition.js";
import App from "../src/App.jsx";
import ApplicationErrorBoundary from "../src/components/ApplicationErrorBoundary.jsx";
import { usePlatformResources } from "../src/features/admin/usePlatformResources.js";
import { useInbox } from "../src/features/updates/useInbox.js";
import { checkStudyImportInteractions } from "./study-import-interactions.jsx";
import { checkOverviewInteractions } from "./overview-interactions.jsx";
import { checkPlanningInteractions } from "./planning-interactions.jsx";
import { checkRevisionInteractions } from "./revision-interactions.jsx";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import WorkspacePageRoutes from "../src/app/WorkspacePageRoutes.jsx";

export async function checkWorkspaceInteractions() {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="root"></div></body></html>',
    { url: "https://acadbud.example/settings" },
  );
  const installed = new Map();
  const globals = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement,
    FormData: dom.window.FormData,
    Event: dom.window.Event,
    KeyboardEvent: dom.window.KeyboardEvent,
    localStorage: dom.window.localStorage,
    sessionStorage: dom.window.sessionStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    installed.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
  // React is loaded in an SSR runner before jsdom; its fallback input listener
  // uses the legacy subscription API. Adapt that API to real DOM listeners.
  dom.window.HTMLElement.prototype.attachEvent = function (name, callback) {
    this.addEventListener(name.replace(/^on/, ""), callback);
  };
  dom.window.HTMLElement.prototype.detachEvent = function (name, callback) {
    this.removeEventListener(name.replace(/^on/, ""), callback);
  };
  dom.window.HTMLElement.prototype.scrollIntoView = function () {};
  dom.window.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  dom.window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  dom.window.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new dom.window.Event("close"));
  };
  // Exercise the real positioning rules as well as React behavior. This catches
  // a page panel accidentally inheriting a dropdown's absolute positioning.
  const positioningSelectors = new Set([
    ".ab-inbox",
    ".ab-inbox-popover",
    ".ab-updates-layout > .ab-inbox",
    ".ab-confirm-dialog",
    ".ab-dialog",
  ]);
  const positioningStyle = document.createElement("style");
  for (const file of ["workspace-foundation.css", "workspace-design.css"]) {
    const css = postcss.parse(
      readFileSync(new URL(`../src/styles/${file}`, import.meta.url), "utf8"),
    );
    css.walkRules((rule) => {
      if (
        rule.parent.type === "root" &&
        rule.selectors.some((selector) => positioningSelectors.has(selector))
      )
        positioningStyle.textContent += rule.toString();
    });
  }
  document.head.append(positioningStyle);
  const originalFetch = globalThis.fetch;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const root = createRoot(document.getElementById("root"));
  const w = {
    page: "settings",
    user: { id: 1, full_name: "Test Student", email: "student@example.com" },
    context: {},
    preferences: {},
    accountApi: {},
    savePreferences: async () => {},
    setTheme() {},
    setSidebarCollapsed() {},
  };
  function LocationCheck() {
    const location = useLocation();
    const navigate = useNavigate();
    return (
      <>
        <output id="location">{location.pathname + location.search}</output>
        <button id="test-back" onClick={() => navigate(-1)}>
          Back
        </button>
      </>
    );
  }
  try {
    await checkMathSecurityInteractions(root);
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={["/settings"]}>
            <WorkspacePageRoutes workspace={w} />
            <LocationCheck />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    // Resolve the real lazy route, rather than testing Settings in isolation.
    for (
      let i = 0;
      i < 5 && !document.querySelector(".ab-settings-navigation");
      i++
    )
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
    assert.ok(
      document.querySelector(".ab-settings-navigation"),
      "Settings route did not mount",
    );
    for (const label of [
      "Study & practice",
      "Inbox preferences",
      "Reading & appearance",
      "Your account",
      "Data & privacy",
      "Study & practice",
    ]) {
      const button = [
        ...document.querySelectorAll(".ab-settings-navigation a"),
      ].find((node) => node.textContent === label);
      assert.ok(button, `Missing settings section ${label}`);
      await act(async () => {
        button.click();
      });
      assert.equal(
        document.querySelector(".ab-settings-section-heading h2")?.textContent,
        label,
        `Panel failed to switch to ${label}`,
      );
      assert.equal(
        document.querySelector('.ab-settings-navigation [aria-current="page"]')
          ?.textContent,
        label,
      );
    }
    const sectionLink = (label) =>
      [...document.querySelectorAll(".ab-settings-navigation a")].find(
        (node) => node.textContent === label,
      );
    await act(async () => {
      sectionLink("Inbox preferences").click();
    });
    await act(async () => {
      document
        .querySelector('.ab-settings-panel input[type="checkbox"]')
        .click();
    });
    await act(async () => {
      sectionLink("Reading & appearance").click();
    });
    assert.ok(
      document.querySelector("dialog[open]"),
      "Unsaved changes must require confirmation",
    );
    assert.equal(
      window.getComputedStyle(document.querySelector("dialog[open]")).position,
      "fixed",
    );
    assert.equal(
      window.getComputedStyle(document.querySelector("dialog[open]")).margin,
      "auto",
    );
    await act(async () => {
      document.querySelector("dialog .fresh-action-outline").click();
    });
    assert.equal(
      document.querySelector(".ab-settings-section-heading h2").textContent,
      "Inbox preferences",
    );
    await act(async () => {
      sectionLink("Reading & appearance").click();
    });
    await act(async () => {
      document.querySelector("dialog .fresh-action-solid").click();
    });
    assert.equal(
      document.querySelector(".ab-settings-section-heading h2").textContent,
      "Reading & appearance",
    );
    await act(async () => {
      document.getElementById("test-back").click();
    });
    assert.equal(
      document.querySelector(".ab-settings-section-heading h2").textContent,
      "Inbox preferences",
    );
    sessionStorage.setItem("acadbud_token", "test-session");
    globalThis.fetch = async (url) => {
      const path = String(url)
        .replace("https://api.example.test", "")
        .split("?")[0];
      const payload =
        path === "/auth/me"
          ? w.user
          : path === "/me/context"
            ? {
                student_selection: { setup_complete: true },
                classes: [],
                faculty_assignments: [],
              }
            : path === "/me/preferences"
              ? {}
              : [];
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter key="full-app" initialEntries={["/home"]}>
            <App />
            <LocationCheck />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    for (let i = 0; i < 10 && !document.querySelector(".ab-sidebar"); i++)
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
    await act(async () => {
      document.querySelector('[aria-label="Quick settings"]').click();
    });
    assert.ok(
      document.querySelector('#workspace-quick-settings[role="dialog"]'),
    );
    await act(async () => {
      document
        .querySelector(
          '#workspace-quick-settings [aria-label="Display mode"] button[aria-pressed="false"]',
        )
        .click();
    });
    assert.equal(document.documentElement.dataset.theme, "light");
    await act(async () => {
      [
        ...document.querySelectorAll(
          '#workspace-quick-settings [aria-label="Display mode"] button',
        ),
      ]
        .find((node) => node.textContent === "Dark")
        .click();
    });
    assert.equal(document.documentElement.dataset.theme, "dark");
    await act(async () => {
      window.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
        }),
      );
    });
    assert.equal(document.querySelector("#workspace-quick-settings"), null);
    assert.equal(
      document.activeElement,
      document.querySelector('[aria-label="Quick settings"]'),
    );
    await act(async () => {
      document.querySelector('[aria-label="Quick settings"]').click();
    });
    await act(async () => {
      document.body.dispatchEvent(
        new dom.window.Event("pointerdown", { bubbles: true }),
      );
    });
    assert.equal(document.querySelector("#workspace-quick-settings"), null);
    await act(async () => {
      document.querySelector(".ab-inbox-trigger").click();
    });
    assert.equal(
      window.getComputedStyle(document.querySelector("#workspace-inbox"))
        .position,
      "absolute",
    );
    await act(async () => {
      document.querySelector('[aria-label="Quick settings"]').click();
    });
    assert.equal(
      document.querySelector("#workspace-inbox"),
      null,
      "Account menu and inbox must not overlap",
    );
    await act(async () => {
      [
        ...document.querySelectorAll(
          "#workspace-quick-settings .ab-quick-links button",
        ),
      ]
        .find((node) => node.textContent.includes("Account settings"))
        .click();
    });
    assert.equal(document.querySelector("#workspace-quick-settings"), null);
    assert.equal(
      document.getElementById("location").textContent,
      "/settings?section=account",
    );
    const sidebarViewport = document.querySelector(
      ".ab-sidebar .ab-navigation",
    );
    Object.defineProperty(sidebarViewport, "clientHeight", {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(sidebarViewport, "scrollHeight", {
      configurable: true,
      value: 600,
    });
    await act(async () => {
      window.dispatchEvent(new dom.window.Event("resize"));
    });
    const scrollbar = document.querySelector('.ab-sidebar [role="scrollbar"]');
    assert.ok(scrollbar, "Overflow must show the inline custom scrollbar");
    assert.equal(scrollbar.getAttribute("aria-controls"), sidebarViewport.id);
    assert.equal(scrollbar.getAttribute("aria-valuemax"), "400");
    await act(async () => {
      scrollbar.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", { key: "End", bubbles: true }),
      );
    });
    assert.equal(sidebarViewport.scrollTop, 400);
    assert.equal(scrollbar.getAttribute("aria-valuenow"), "400");
    await act(async () => {
      scrollbar.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", { key: "Home", bubbles: true }),
      );
    });
    const pointer = (type, y) => {
      const event = new dom.window.MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientY: y,
      });
      Object.defineProperty(event, "pointerId", { value: 1 });
      return event;
    };
    await act(async () => {
      scrollbar.firstElementChild.dispatchEvent(pointer("pointerdown", 30));
    });
    await act(async () => {
      scrollbar.dispatchEvent(pointer("pointermove", 70));
    });
    assert.ok(
      Math.abs(sidebarViewport.scrollTop - 120) < 1,
      "Dragging the thumb must scroll proportionally",
    );
    await act(async () => {
      scrollbar.dispatchEvent(pointer("pointerup", 70));
    });
    await act(async () => {
      scrollbar.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", { key: "Home", bubbles: true }),
      );
    });
    await act(async () => {
      scrollbar.dispatchEvent(pointer("pointerdown", 100));
    });
    assert.ok(
      Math.abs(sidebarViewport.scrollTop - 200) < 1,
      "Clicking the track must reposition the thumb",
    );
    await act(async () => {
      scrollbar.dispatchEvent(pointer("pointerup", 100));
    });
    Object.defineProperty(sidebarViewport, "clientHeight", {
      configurable: true,
      value: 600,
    });
    await act(async () => {
      window.dispatchEvent(new dom.window.Event("resize"));
    });
    assert.equal(
      document.querySelector('.ab-sidebar [role="scrollbar"]'),
      null,
      "No overflow must leave no thumb or track",
    );
    delete sidebarViewport.clientHeight;
    delete sidebarViewport.scrollHeight;
    await act(async () => {
      window.dispatchEvent(new dom.window.Event("resize"));
    });
    const navigationCount = document.querySelectorAll(
      ".ab-sidebar .ab-navigation-link",
    ).length;
    await act(async () => {
      document
        .querySelector('.ab-sidebar [aria-label="Collapse navigation"]')
        .click();
    });
    assert.ok(
      document.querySelector(".ab-shell.is-compact"),
      "Collapse must activate the compact rail",
    );
    assert.equal(
      document
        .querySelector('.ab-sidebar [aria-label="Expand navigation"]')
        .getAttribute("aria-expanded"),
      "false",
    );
    assert.equal(
      document.querySelectorAll(".ab-sidebar .ab-navigation-link").length,
      navigationCount,
      "Compact mode must preserve all destinations",
    );
    assert.ok(
      document.querySelector('.ab-sidebar-account [aria-label="Sign out"]'),
    );
    await act(async () => {
      document
        .querySelector('.ab-sidebar [aria-label="Expand navigation"]')
        .click();
    });
    assert.equal(document.querySelector(".ab-shell.is-compact"), null);
    await act(async () => {
      document
        .querySelector('.ab-sidebar .ab-navigation-link[aria-label="Settings"]')
        .click();
    });
    for (
      let i = 0;
      i < 10 && !document.querySelector(".ab-settings-navigation");
      i++
    )
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
    assert.ok(
      document.querySelector(".ab-settings-navigation"),
      "Full application Settings did not mount",
    );
    for (const label of [
      "Study & practice",
      "Inbox preferences",
      "Your account",
    ]) {
      const button = [
        ...document.querySelectorAll(".ab-settings-navigation a"),
      ].find((node) => node.textContent === label);
      await act(async () => {
        button.click();
      });
      assert.equal(
        document.querySelector(".ab-settings-section-heading h2")?.textContent,
        label,
        `Full app panel failed to switch to ${label}; location: ${document.getElementById("location")?.textContent}`,
      );
    }
    assert.equal(
      document.querySelector(".ab-scope-bar"),
      null,
      "Global academic context selector must be removed",
    );
    // Exercise the real mobile drawer's keyboard boundaries and resize cleanup.
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 390,
    });
    await act(async () => {
      window.dispatchEvent(new dom.window.Event("resize"));
    });
    const openNavigation = document.querySelector(
      '[aria-label="Open navigation"]',
    );
    await act(async () => {
      openNavigation.focus();
      openNavigation.click();
    });
    const drawer = document.querySelector(
      '[role="dialog"][aria-label="Workspace destinations"]',
    );
    assert.ok(drawer);
    assert.equal(document.body.style.overflow, "hidden");
    const drawerControls = [
      ...drawer.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ];
    assert.equal(document.activeElement, drawerControls[0]);
    await act(async () => {
      drawerControls.at(-1).focus();
      window.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", {
          key: "Tab",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    assert.equal(document.activeElement, drawerControls[0]);
    await act(async () => {
      window.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", {
          key: "Tab",
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    assert.equal(document.activeElement, drawerControls.at(-1));
    await act(async () => {
      window.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    assert.equal(document.querySelector(".ab-mobile-drawer"), null);
    assert.equal(document.body.style.overflow, "");
    assert.equal(document.activeElement, openNavigation);
    await act(async () => {
      openNavigation.click();
    });
    await act(async () => {
      window.innerWidth = 1440;
      window.dispatchEvent(new dom.window.Event("resize"));
    });
    assert.equal(
      document.querySelector(".ab-mobile-drawer"),
      null,
      "Desktop resize releases the mobile overlay",
    );
    assert.equal(document.body.style.overflow, "");
    const studyTopic = {
      id: 101,
      name: "Limits and continuity",
      code: "MAT-1.1",
      description: "Limits of functions",
    };
    const studyUnit = {
      id: 11,
      number: 1,
      title: "Differential calculus",
      topics: [studyTopic],
    };
    const studySubject = {
      id: 1,
      name: "Engineering mathematics",
      code: "MAT101",
      units: [studyUnit],
    };
    let opened;
    const pickerWorkspace = {
      ...w,
      subjects: [studySubject, { id: 2, code: "CHE101", name: "Chemistry", units: [] }],
      versionedSyllabus: { semester: 1 },
      questionBankApi: { picker: async () => ({ counts: [{ subject_id: 1, questions: 4, papers: 2 }], topics: [] }) },
      setPage: (_, selection) => { opened = selection; },
    };
    await act(async () => {
      root.render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/papers?picker=1"]}>
        <SubjectPicker workspace={pickerWorkspace} />
      </MemoryRouter></QueryClientProvider>);
    });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    assert.match(document.querySelector(".qb-picker-row").textContent, /4 questions · 2 papers/);
    assert.equal(document.querySelector(".qb-picker details").open, false);
    const searchBox = document.querySelector(".qb-picker input");
    await act(async () => {
      searchBox.focus();
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(searchBox, "limits");
      const change = new dom.window.Event("propertychange", { bubbles: true });
      change.propertyName = "value";
      searchBox.dispatchEvent(change);
      searchBox.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    assert.match(document.querySelector(".qb-picker-row").textContent, /Limits and continuity.*Engineering mathematics.*Differential calculus/);
    await act(async () => document.querySelector(".qb-picker-row").click());
    assert.deepEqual([opened.subject_id, opened.unit, opened.topic_id], [1, 11, 101]);
    await act(async () => document.querySelector(".qb-picker-search button").click());
    assert.ok(document.querySelector(".qb-picker details"));
    await act(async () => document.querySelector(".qb-picker-row").click());
    assert.deepEqual([opened.subject_id, opened.topic_id], [1, null]);
    const positionKey = memoryKey(pickerWorkspace);
    rememberUnit(positionKey, 1, 11);
    rememberUnit(positionKey, 2, "");
    rememberUnit(positionKey, 1, 11);
    function PickerRouteProbe() {
      const location = useLocation();
      return location.pathname === "/papers"
        ? <SubjectPicker workspace={pickerWorkspace} />
        : <output>{location.pathname + location.search}</output>;
    }
    await act(async () => {
      root.render(<QueryClientProvider client={client}><MemoryRouter key="resume-picker" initialEntries={["/papers"]}>
        <PickerRouteProbe />
      </MemoryRouter></QueryClientProvider>);
    });
    assert.equal(document.querySelector("output").textContent, "/papers/1?unit=11");
    localStorage.removeItem(positionKey);
    let revealed = 0;
    function StudyFlowFixture() {
      const [page, setPageState] = useState("subjects");
      const [selectedTopicId, setSelectedTopicId] = useState("");
      const [frequencyYears, setFrequencyYears] = useState(5);
      const StudyPage = page === "subjects" ? SyllabusPage : QuestionLabPage;
      return (
        <StudyPage
          workspace={{
            ...w,
            page,
            context: {},
            subjects: [studySubject],
            syllabus: studySubject,
            selectedSubjectId: "1",
            selectedTopicId,
            setSelectedTopicId,
            setSelectedSubjectId() {},
            progress: [],
            loadProgress: async () => {},
            toggleProgress: async () => true,
            frequencyYears,
            setFrequencyYears,
            frequency: {
              total_papers: 4,
              topics: [
                {
                  topic_id: 101,
                  name: studyTopic.name,
                  frequency_available: true,
                  papers_with_topic: 2,
                  question_count: 4,
                },
              ],
            },
            topicRows: [
              { ...studyTopic, unitNumber: 1, unitTitle: studyUnit.title },
            ],
            paperCategory: "pyq",
            setPaperCategory() {},
            bookmarks: [],
            questions: [
              {
                id: 21,
                topic_id: 101,
                question_no: "1",
                exam_year: 2024,
                question_text: "Define a limit",
                answer_verified: true,
              },
              {
                id: 22,
                topic_id: 101,
                question_no: "2",
                exam_year: 2025,
                question_text: "Define continuity",
                answer_verified: true,
              },
            ],
            revealAnswer: async () => {
              revealed++;
              return {};
            },
            setPage(next, selection) {
              if (selection?.topic_id)
                setSelectedTopicId(String(selection.topic_id));
              setPageState(next);
            },
          }}
        />
      );
    }
    await act(async () => {
      root.render(
        <MemoryRouter key="study-flow" initialEntries={["/subjects/1?view=topic-practice"]}>
          <Routes>
            <Route path="/subjects/:subjectId" element={<StudyFlowFixture />} />
          </Routes>
        </MemoryRouter>,
      );
    });
    assert.equal(
      document.querySelector(".ab-frequency-metrics > span")?.textContent,
      "2 verified paper appearances",
    );
    assert.equal(
      document.querySelector(".ab-frequency-metrics > small")?.textContent,
      "4 questions in the last 5 years",
    );
    assert.equal(
      document.querySelector(".fresh-frequency-metric-button"),
      null,
    );
    const calculation = document.querySelector(
      ".fresh-frequency-panel details",
    );
    assert.equal(calculation.open, false);
    await act(async () => {
      document.querySelector(".ab-unit-card").click();
    });
    assert.equal(
      document.activeElement,
      document.querySelector(".ab-unit-intro h2"),
    );
    await act(async () => {
      document.querySelector(".ab-topic-rows > button").click();
    });
    assert.equal(
      document.activeElement,
      document.querySelector(".fresh-topic-workbench h2"),
    );
    await act(async () => {
      [...document.querySelectorAll("button")]
        .find((node) => node.textContent.includes("Practice this topic"))
        .click();
    });
    assert.equal(document.querySelector("h1").textContent, "Question bank");
    assert.equal(
      document.querySelector(".fresh-question-topic-banner h2").textContent,
      studyTopic.name,
    );
    const filtersButton = () =>
      [...document.querySelectorAll(".fresh-question-controls button")].find(
        (node) => node.textContent.trim().startsWith("Filters"),
      );
    assert.equal(filtersButton().getAttribute("aria-expanded"), "false");
    assert.equal(document.querySelector('[aria-label="Year"]'), null);
    await act(async () => {
      filtersButton().click();
    });
    assert.equal(filtersButton().getAttribute("aria-expanded"), "true");
    await act(async () => {
      document.querySelector('button[aria-label="Year"]').click();
    });
    await act(async () => {
      [...document.querySelectorAll('[role="option"]')]
        .find((node) => node.textContent === "2024")
        .click();
    });
    assert.equal(document.querySelectorAll(".fresh-question-entry").length, 1);
    await act(async () => {
      filtersButton().click();
    });
    assert.match(filtersButton().textContent, /active/);
    assert.equal(
      document.querySelectorAll(".fresh-question-entry").length,
      1,
      "Closing controls preserves active filters",
    );
    await act(async () => {
      [...document.querySelectorAll("button")]
        .find((node) => node.textContent.includes("Clear filters"))
        .click();
    });
    assert.equal(document.querySelectorAll(".fresh-question-entry").length, 2);
    await act(async () => {
      [...document.querySelectorAll("button")]
        .find((node) => node.textContent === "Practice mode")
        .click();
    });
    assert.ok(document.querySelector(".fresh-practice-card"));
    assert.equal(revealed, 0, "Opening practice never requests an answer key");
    await act(async () => {
      [...document.querySelectorAll("button")]
        .find((node) => node.textContent.includes("Back to syllabus"))
        .click();
    });
    assert.equal(
      document.querySelector(".fresh-topic-workbench h2")?.textContent,
      studyTopic.name,
      "Returning preserves topic context",
    );
    const messages = [
      {
        id: 1,
        audience_scope: "cohort",
        title: "Lab schedule",
        body: "Bring your notebook.\nArrive by 09:00.",
        created_at: "2026-11-15T08:00:00Z",
      },
      {
        id: 2,
        audience_scope: "college",
        title: "Library hours",
        body: "Library opens at 08:00.",
        created_at: "2026-11-15T09:00:00Z",
      },
    ];
    function AnnouncementFixture() {
      const [notifications, setNotifications] = useState([
        {
          id: 10,
          title: "Assessment published",
          body: "Review the assessment instructions.",
          created_at: "2026-11-15T08:00:00Z",
        },
      ]);
      return (
        <WorkspacePageRoutes
          workspace={{
            ...w,
            page: "announcements",
            announcements: messages,
            notifications,
            context: {
              classes: [
                {
                  cohort_id: 1,
                  role: "cr",
                  college_name: "Test College",
                  branch: "CSE",
                },
              ],
            },
            markRead: async (item) => {
              setNotifications((items) =>
                items.map((row) =>
                  row.id === item.id
                    ? { ...row, read_at: "2026-11-15T10:00:00Z" }
                    : row,
                ),
              );
              return true;
            },
          }}
        />
      );
    }
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter key="announcements" initialEntries={["/announcements"]}>
            <AnnouncementFixture />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    assert.equal(document.querySelectorAll(".ab-announcement").length, 2);
    assert.equal(
      window.getComputedStyle(
        document.querySelector(".ab-updates-layout > .ab-inbox"),
      ).position,
      "static",
      "Page inbox must stay in the content grid",
    );
    assert.ok(
      document
        .querySelector(".ab-announcement-message")
        .textContent.includes("\n"),
      "Announcement line breaks must be retained",
    );
    await act(async () => {
      [
        ...document.querySelectorAll(
          '[aria-label="Announcement audience"] button',
        ),
      ]
        .find((node) => node.textContent === "College")
        .click();
    });
    assert.equal(document.querySelectorAll(".ab-announcement").length, 1);
    assert.equal(
      document.querySelector(".ab-announcement h3").textContent,
      "Library hours",
    );
    await act(async () => {
      document.querySelector(".ab-inbox-item button").click();
    });
    assert.equal(
      document.querySelectorAll(".ab-inbox-item").length,
      0,
      "Mark read removes the notification from Unread",
    );
    await act(async () => {
      [...document.querySelectorAll('[aria-label="Inbox filter"] button')]
        .find((node) => node.textContent === "All")
        .click();
    });
    assert.ok(document.querySelector(".ab-inbox-item.is-read"));
    await act(async () => {
      [...document.querySelectorAll("button")]
        .find((node) => node.textContent.includes("Write an update"))
        .click();
    });
    assert.ok(document.querySelector("#announcement-composer form"));
    await act(async () => {
      document
        .querySelector('[aria-label="Close announcement composer"]')
        .click();
    });
    assert.equal(document.querySelector("#announcement-composer"), null);
    // Field errors must reach the matching control without losing the student's entry.
    const profileCalls = [];
    let rejectProfile = true;
    const settingsWorkspace = {
      ...w,
      user: { id: 1, full_name: "Student", email: "student@example.test" },
      refreshContext: async () => {},
      accountApi: {
        updateProfile: async (data) => {
          profileCalls.push(data);
          if (rejectProfile)
            throw new ApiError(
              {
                detail: [
                  {
                    loc: ["body", "full_name"],
                    msg: "Choose a different display name",
                  },
                ],
              },
              422,
            );
        },
      },
    };
    await act(async () => {
      root.render(
        <MemoryRouter
          key="field-feedback"
          initialEntries={["/settings?section=account"]}
        >
          <SettingsPage workspace={settingsWorkspace} />
        </MemoryRouter>,
      );
    });
    const nameInput = document.querySelector('[name="full_name"]');
    const nativeSet = Object.getOwnPropertyDescriptor(
      dom.window.HTMLInputElement.prototype,
      "value",
    ).set;
    await act(async () => {
      nativeSet.call(nameInput, "Changed student");
      nameInput.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      nameInput.dispatchEvent(
        new dom.window.Event("change", { bubbles: true }),
      );
    });
    await act(async () => {
      nameInput.form.dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    assert.deepEqual(profileCalls, [{ full_name: "Changed student" }]);
    assert.equal(nameInput.value, "Changed student");
    assert.equal(nameInput.getAttribute("aria-invalid"), "true");
    const described = nameInput
      .getAttribute("aria-describedby")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent)
      .join(" ");
    assert.match(described, /Choose a different display name/);
    assert.match(described, /Used in your account/);
    assert.equal(document.activeElement, nameInput);
    assert.ok(document.querySelector('[role="alert"]'));
    rejectProfile = false;
    await act(async () => {
      nameInput.form.dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    assert.equal(nameInput.getAttribute("aria-invalid"), null);
    assert.equal(
      document
        .querySelector(".ab-toast")
        ?.textContent.includes("Changes saved."),
      true,
    );
    for (const variant of [
      "dashboard",
      "form",
      "cards",
      "questions",
      "table",
      "list",
      "syllabus",
      "reading",
    ]) {
      await act(async () => {
        root.render(
          <WorkspaceLoading variant={variant} label="Loading test view" />,
        );
      });
      assert.equal(
        document
          .querySelector('[role="status"]')
          .getAttribute("data-loading-variant"),
        variant,
      );
      assert.ok(document.querySelector('.ab-skeleton[aria-hidden="true"]'));
      assert.equal(document.querySelector("[aria-valuenow]"), null);
    }
    const packageCalls = [];
    let packageImported = false,
      packageReviewed = false,
      validPreview = false;
    const packageReport = {
      valid: true,
      edition: "TEST-CSE-2026-27",
      academic_year: "2026-2027",
      sha256: "a".repeat(64),
      operation: "create",
      source_pages: 3,
      counts: { subjects: 2, units: 2, theory_topics: 1, lab_activities: 2 },
      source_issues: [
        {
          issue_id: "AUD-001",
          observed: "Credits differ between source sections",
          source_pages: "1;2",
          decision_or_action: "Check the source PDF",
        },
      ],
      errors: [],
      semester_credits: [
        { semester: 1, minimum: 3, maximum: 3, alternative_groups: 0 },
      ],
    };
    const packageApi = {
      listCurriculumPackages: async () =>
        packageImported
          ? [
              {
                id: 7,
                filename: "curriculum.zip",
                sha256: packageReport.sha256,
                report: packageReport,
                reviewed_at: packageReviewed ? "2026-11-16T01:00:00Z" : null,
              },
            ]
          : [],
      previewCurriculumPackage: async (file) => {
        packageCalls.push(["preview", file.name]);
        return validPreview
          ? packageReport
          : {
              valid: false,
              errors: [
                {
                  file: "units.csv",
                  row: 3,
                  message: "Unknown parent subject",
                },
              ],
            };
      },
      importCurriculumPackage: async (file, hash) => {
        packageCalls.push(["import", file.name, hash]);
        packageImported = true;
        return { ...packageReport, version_id: 5, package_id: 7 };
      },
      reviewCurriculumPackage: async (id, body) => {
        packageCalls.push(["review", id, body]);
        packageReviewed = true;
      },
    };
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <CurriculumPackageImporter adminApi={packageApi} />
        </QueryClientProvider>,
      );
    });
    const packageFile = new dom.window.File(["fixture"], "curriculum.zip", {
      type: "application/zip",
    });
    const uploadInput = document.querySelector(
      'input[aria-label="Curriculum ZIP"]',
    );
    await act(async () => {
      Object.defineProperty(uploadInput, "files", {
        configurable: true,
        value: [packageFile],
      });
      uploadInput.dispatchEvent(
        new dom.window.Event("change", { bubbles: true }),
      );
    });
    const packageButton = (label) =>
      [...document.querySelectorAll("button")].find((node) =>
        node.textContent.includes(label),
      );
    await act(async () => {
      packageButton("Validate and preview").click();
    });
    assert.match(
      document.querySelector('[role="alert"]').textContent,
      /units.csv, row 3/,
    );
    assert.equal(
      packageButton("Create private draft"),
      undefined,
      "Invalid packages cannot be submitted",
    );
    validPreview = true;
    await act(async () => {
      packageButton("Validate and preview").click();
    });
    assert.equal(
      packageCalls.filter((row) => row[0] === "import").length,
      0,
      "Preview must not import automatically",
    );
    await act(async () => {
      packageButton("Create private draft").click();
    });
    assert.deepEqual(
      packageCalls.find((row) => row[0] === "import"),
      ["import", "curriculum.zip", packageReport.sha256],
    );
    assert.equal(
      packageButton("Create private draft"),
      undefined,
      "A successful import is not offered for submission again",
    );
    for (let i = 0; i < 5 && !document.querySelector(".ab-package-ack"); i++)
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    assert.ok(document.querySelector(".ab-package-ack"));
    assert.equal(packageButton("Record source review").disabled, true);
    await act(async () => {
      document.querySelector(".ab-package-ack input").click();
    });
    assert.equal(
      packageButton("Record source review").disabled,
      true,
      "Acknowledgement without review notes is insufficient",
    );
    const reviewNotes = document.querySelector(".ab-package-history textarea");
    await act(async () => {
      reviewNotes.focus();
      Object.getOwnPropertyDescriptor(
        dom.window.HTMLTextAreaElement.prototype,
        "value",
      ).set.call(
        reviewNotes,
        "Reviewed the source PDF and credit discrepancy.",
      );
      const event = new dom.window.Event("propertychange", { bubbles: true });
      event.propertyName = "value";
      reviewNotes.dispatchEvent(event);
      reviewNotes.dispatchEvent(
        new dom.window.Event("input", { bubbles: true }),
      );
    });
    assert.equal(packageButton("Record source review").disabled, false);
    await act(async () => {
      packageButton("Record source review").click();
    });
    assert.deepEqual(
      packageCalls.find((row) => row[0] === "review"),
      [
        "review",
        7,
        {
          acknowledged_issue_ids: ["AUD-001"],
          notes: "Reviewed the source PDF and credit discrepancy.",
        },
      ],
    );
    const previousFetch = globalThis.fetch;
    let capturedDownload;
    globalThis.fetch = async (url, options) => {
      capturedDownload = { url, options };
      return new Response("original zip bytes", {
        status: 200,
        headers: { "Content-Type": "application/zip" },
      });
    };
    const blob = await createApiClient({ token: "test-token" })(
      "/admin/curriculum/packages/7/source",
      { responseType: "blob" },
    );
    assert.equal(await blob.text(), "original zip bytes");
    assert.equal(
      capturedDownload.options.headers.get("Authorization"),
      "Bearer test-token",
    );
    assert.equal(
      capturedDownload.options.responseType,
      undefined,
      "Client-only options must not leak into fetch options",
    );
    globalThis.fetch = previousFetch;
    let toastDismissed = false;
    await act(async () => {
      root.render(
        <WorkspaceToast
          message="Saved"
          duration={20}
          onDismiss={() => {
            toastDismissed = true;
          }}
        />,
      );
    });
    await act(async () => {
      document.querySelector(".ab-toast button").focus();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 35));
    });
    assert.equal(toastDismissed, false, "A focused toast remains available");
    await act(async () => {
      document.querySelector(".ab-toast button").click();
    });
    assert.equal(toastDismissed, true, "Toast can be explicitly dismissed");
    await checkStudyImportInteractions({ root, dom, client });
    await checkRevisionInteractions({ root, dom, client });
    await checkPlanningInteractions({ root, dom, client });
    await checkOverviewInteractions({ root, dom, client });
    await checkConsolidationInteractions({ root, dom, client });
    const initialNotes = Array.from({ length: 50 }, (_, index) => ({ id: index + 1, title: `Notification ${index + 1}` }));
    const offsets = [];
    let failOlder = true;
    let allowRead = false;
    let allowReadAll = false;
    let reloads = 0;
    const paginationApi = { notifications: {
      list: async ({ limit, offset }) => {
        assert.equal(limit, 50);
        offsets.push(offset);
        if (failOlder) throw new Error("Older page unavailable");
        return [{ id: 50, title: "Duplicate" }, { id: 51, title: "Older unread" }, { id: 52, title: "Another older unread" }];
      },
      markAllRead: async () => {},
    } };
    let inboxState;
    function InboxPaginationHarness() {
      inboxState = useInbox({
        notifications: initialNotes, notificationsLoading: false, notificationsError: false,
        workspaceApi: paginationApi, markRead: async () => allowRead,
        runAction: async (action) => { if (!allowReadAll) return false; await action(); return true; },
        loadNotifications: async () => { reloads++; },
      });
      return <output>{inboxState.allNotifications.length} loaded</output>;
    }
    await act(async () => { root.render(<InboxPaginationHarness />); });
    assert.equal(inboxState.hasMoreNotifications, true);
    await act(async () => { await inboxState.loadOlderNotifications(); });
    assert.equal(inboxState.allNotifications.length, 50, "Failed pagination preserves the loaded inbox");
    assert.equal(inboxState.olderNotificationsError, "Older page unavailable");
    failOlder = false;
    await act(async () => { await inboxState.loadOlderNotifications(); });
    assert.deepEqual(offsets, [50, 50], "A retry uses the failed offset");
    assert.equal(inboxState.allNotifications.length, 52, "Duplicate notification IDs are not added twice");
    assert.equal(inboxState.hasMoreNotifications, false);
    assert.equal(inboxState.olderNotificationsError, "");
    await act(async () => { await inboxState.markNotificationRead({ id: 51 }); });
    assert.ok(inboxState.unread.some((item) => item.id === 51), "Failed writes preserve unread state");
    allowRead = true;
    await act(async () => { await inboxState.markNotificationRead({ id: 51 }); });
    assert.ok(!inboxState.unread.some((item) => item.id === 51));
    await act(async () => { await inboxState.markAllNotificationsRead(); });
    assert.ok(inboxState.unread.some((item) => item.id === 52), "Failed bulk writes preserve unread state");
    allowReadAll = true;
    await act(async () => { await inboxState.markAllNotificationsRead(); });
    assert.ok(!inboxState.unread.some((item) => item.id === 52));
    assert.equal(reloads, 1);
    const resourceApi = Object.fromEntries([
      "listColleges", "listCohorts", "listSubjects", "listInvitations", "listUniversities",
      "listAccessRequests", "listBetaAccessRequests", "listSyllabusVersions", "listPrograms",
      "listQuestionContributors",
    ].map((name) => [name, async () => [{ id: 1 }]]));
    resourceApi.getAccessPolicy = async () => ({ registration_mode: "invite_only" });
    let resourceSnapshot;
    function ResourceHarness() {
      const [error, setError] = useState("");
      const [, setPolicyMode] = useState("");
      resourceSnapshot = usePlatformResources({ adminApi: resourceApi, accessStatus: "pending", betaStatus: "pending", setError, setPolicyMode });
      return <output>{error}</output>;
    }
    await act(async () => { root.render(<ResourceHarness />); });
    assert.equal(resourceSnapshot.colleges[0].id, 1);
    resourceApi.listColleges = async () => { throw new Error("Catalogue unavailable"); };
    await act(async () => { await resourceSnapshot.reload(); });
    assert.equal(resourceSnapshot.colleges[0].id, 1, "A failed refresh retains confirmed data");
    assert.equal(resourceSnapshot.resourceErrors.colleges, "Catalogue unavailable");
    assert.match(document.querySelector("output").textContent, /Some platform resources/);
    let finishOlderReload;
    resourceApi.listColleges = () => new Promise((resolve) => { finishOlderReload = resolve; });
    let olderReload;
    await act(async () => { olderReload = resourceSnapshot.reload(); });
    resourceApi.listColleges = async () => [{ id: 2 }];
    await act(async () => { await resourceSnapshot.reload(); });
    await act(async () => { finishOlderReload([{ id: 3 }]); await olderReload; });
    assert.equal(resourceSnapshot.colleges[0].id, 2, "A late reload cannot replace newer results");
    assert.deepEqual(resourceSnapshot.resourceErrors, {});
    const previousConsoleError = console.error;
    try {
      // React reports caught errors in development; never print the test payload.
      console.error = () => {};
      function BrokenRoute() { throw new Error("private diagnostic payload"); }
      await act(async () => {
        root.render(<ApplicationErrorBoundary><BrokenRoute /></ApplicationErrorBoundary>);
      });
      assert.match(document.querySelector('[role="alert"]').textContent, /workspace could not open/);
      assert.doesNotMatch(document.body.textContent, /private diagnostic payload/);
      assert.equal(document.querySelector('a[href="/"]').textContent, "Return to Home");
      assert.equal(document.querySelector("button").textContent, "Reload workspace");
    } finally {
      console.error = previousConsoleError;
    }
    console.log(
      "Study navigation, filters, focus, feedback and workspace interaction checks passed without a browser or server.",
    );
  } finally {
    await act(async () => {
      root.unmount();
    });
    globalThis.fetch = originalFetch;
    client.clear();
    dom.window.close();
    for (const [key, descriptor] of installed) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}
