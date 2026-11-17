import assert from "node:assert/strict";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import WorkspacePageRoutes from "../src/app/WorkspacePageRoutes.jsx";
import { useDashboardFrequency } from "../src/features/overview/useDashboardFrequency.js";
import { localDateKey } from "../src/lib/format.js";

export async function checkOverviewInteractions({ root, client }) {
  const subjects = Array.from({ length: 10 }, (_, index) => ({
    id: index + 1,
    name: `Course ${index + 1}`,
    code: `C${index + 1}`,
  }));
  const navigation = [];
  const calls = [];
  const pending = [];
  const topicResult = (name, id = 102) => ({
    total_papers: 4,
    topics: [
      { topic_id: id, name, frequency_available: true, papers_with_topic: 3 },
    ],
  });
  const initialLoader = (id) => {
    calls.push(id);
    return new Promise((resolve, reject) =>
      pending.push({ id, resolve, reject }),
    );
  };
  const retryCalls = [];
  const noop = async () => {};
  const base = {
    page: "home",
    user: { id: 1, email: "overview@example.test" },
    context: {
      classes: [{ role: "student", cohort_id: 1 }],
      faculty_assignments: [],
    },
    subjects,
    progress: [{ topic_id: 101, done: true }],
    versionedSyllabus: {
      subjects: [
        {
          ...subjects[0],
          units: [
            {
              id: 11,
              title: "Algebra",
              topics: [
                { id: 101, name: "Covered topic" },
                { id: 102, name: "Next topic" },
              ],
            },
          ],
        },
      ],
    },
    deadlines: [
      {
        id: 21,
        title: "Deadline fixture",
        due_date: localDateKey(),
        subject_id: 1,
        done: false,
      },
    ],
    studyPlan: [
      {
        id: 31,
        title: "Session fixture",
        scheduled_for: localDateKey(),
        status: "planned",
      },
    ],
    announcements: [
      { id: 41, title: "Class fixture", created_at: "2026-11-16" },
    ],
    dashboard: {},
    loadDashboardFrequency: initialLoader,
    setPage: (...args) => navigation.push(args),
    toggleDeadline: (item) => calls.push(["toggle", item.id]),
    retryDashboard: async () => retryCalls.push("dashboard"),
    retryCatalogue: async () => retryCalls.push("catalogue"),
    loadProgress: async () => retryCalls.push("progress"),
    retryDeadlines: async () => retryCalls.push("deadlines"),
    retryPlan: async () => retryCalls.push("plan"),
    retryAnnouncements: async () => retryCalls.push("announcements"),
    retryPracticeSummary: noop,
    adminApi: new Proxy({}, { get: () => async () => ({ items: [] }) }),
    practiceSummary: {
      status: "available",
      correct: 1,
      incorrect: 1,
      daily_activity: [],
    },
  };
  function button(label, scope = document) {
    const result = [...scope.querySelectorAll("button")].find(
      (item) =>
        (item.getAttribute("aria-label") || item.textContent)
          .replace(/\s+/g, " ")
          .trim() === label,
    );
    assert.ok(result, `Expected overview button: ${label}`);
    return result;
  }
  const click = async (label, scope) =>
    act(async () => button(label, scope).click());
  function panel(title) {
    const heading = [...document.querySelectorAll("h2")].find(
      (item) => item.textContent === title,
    );
    assert.ok(heading, `Expected panel: ${title}`);
    return heading.closest("section");
  }
  async function draw(overrides = {}) {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter key="overview-route" initialEntries={["/home"]}>
            <WorkspacePageRoutes workspace={{ ...base, ...overrides }} />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    );
    for (
      let index = 0;
      index < 10 && !document.querySelector("[data-workspace]");
      index++
    ) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    }
    assert.ok(
      document.querySelector("[data-workspace]"),
      "The real lazy home route loaded",
    );
  }

  await draw();
  assert.ok(document.querySelector('[data-workspace="student-dashboard"]'));
  assert.deepEqual(
    calls,
    [1, 2, 3, 4, 5, 6, 7, 8],
    "Overview fan-out is capped at eight subjects",
  );
  assert.match(
    panel("Topics in past papers").textContent,
    /Loading paper coverage/,
  );
  await act(async () => {
    pending[0].resolve(topicResult("Verified coverage"));
    for (const request of pending.slice(1))
      request.reject(new Error("Fixture offline"));
  });
  assert.match(panel("Topics in past papers").textContent, /Verified coverage/);
  assert.doesNotMatch(
    panel("Topics in past papers").textContent,
    /No verified frequency data/,
  );
  await click("Continue topic");
  assert.deepEqual(navigation.at(-1), [
    "subjects",
    { subject_id: 1, topic_id: 102 },
  ]);
  await click("Practise questions", document.querySelector(".ab-resume"));
  assert.deepEqual(navigation.at(-1), [
    "papers",
    { subject_id: 1, topic_id: 102 },
  ]);
  await click("Mark Deadline fixture complete");
  assert.ok(
    calls.some(
      (item) => Array.isArray(item) && item[0] === "toggle" && item[1] === 21,
    ),
  );
  await click("Plan", panel("Study plan"));
  assert.deepEqual(navigation.at(-1), ["planner"]);
  await act(async () =>
    panel("Topics in past papers")
      .querySelector(".ab-paper-topics button")
      .click(),
  );
  assert.deepEqual(navigation.at(-1), [
    "papers",
    { subject_id: 1, topic_id: 102 },
  ]);

  let unavailable = true;
  let lookupCount = 0;
  const retryLoader = async (id) => {
    lookupCount++;
    if (unavailable) throw new Error("Fixture offline");
    return topicResult(`Recovered course ${id}`, id * 100);
  };
  await draw({
    user: { id: 2 },
    loadDashboardFrequency: retryLoader,
    progressError: true,
  });
  assert.match(
    panel("Topics in past papers").textContent,
    /Paper data unavailable/,
  );
  assert.doesNotMatch(
    panel("Topics in past papers").textContent,
    /Verified coverage/,
  );
  assert.doesNotMatch(
    document.querySelector(".ab-course-card").textContent,
    /1 of 2 topics complete/,
  );
  await click("Retry refresh");
  assert.deepEqual(retryCalls.sort(), [
    "announcements",
    "catalogue",
    "dashboard",
    "deadlines",
    "plan",
    "progress",
  ]);
  unavailable = false;
  await click("Retry", panel("Topics in past papers"));
  assert.equal(lookupCount, 16);
  assert.equal(document.querySelectorAll(".ab-paper-topics button").length, 3);

  const oneSubject = [subjects[0]];
  let finishOlder;
  const olderLoader = () =>
    new Promise((resolve) => {
      finishOlder = resolve;
    });
  await draw({
    user: { id: 3 },
    subjects: oneSubject,
    loadDashboardFrequency: olderLoader,
  });
  assert.match(
    panel("Topics in past papers").textContent,
    /Loading paper coverage/,
  );
  const newerLoader = async () => topicResult("Current account coverage");
  await draw({
    user: { id: 4 },
    subjects: oneSubject,
    loadDashboardFrequency: newerLoader,
  });
  await act(async () => finishOlder(topicResult("Previous account coverage")));
  assert.match(
    panel("Topics in past papers").textContent,
    /Current account coverage/,
  );
  assert.doesNotMatch(document.body.textContent, /Previous account coverage/);

  let privilegedLookups = 0;
  const privilegedLoader = async () => {
    privilegedLookups++;
    return topicResult("Unexpected lookup");
  };
  await draw({
    context: {
      faculty_assignments: [
        { subject_id: 1, cohort_id: 1, subject_name: "Teaching fixture" },
      ],
    },
    loadDashboardFrequency: privilegedLoader,
    deadlines: [],
    deadlinesError: true,
  });
  assert.ok(document.querySelector('[data-workspace="faculty-dashboard"]'));
  assert.match(document.body.textContent, /Commitments unavailable/);
  assert.doesNotMatch(document.body.textContent, /No open deadlines/);
  assert.doesNotMatch(
    document.querySelector(".ab-content-workflow").textContent,
    /Question studio/,
  );
  const importsButton = [
    ...document.querySelectorAll(".ab-content-workflow button"),
  ].find(
    (item) => item.querySelector("b")?.textContent === "Review paper imports",
  );
  assert.ok(importsButton);
  await act(async () => importsButton.click());
  assert.deepEqual(navigation.at(-1), ["imports"]);
  await draw({
    context: {
      is_platform_admin: true,
      is_college_admin: true,
      faculty_assignments: [{ subject_id: 1 }],
    },
    loadDashboardFrequency: privilegedLoader,
  });
  assert.ok(document.querySelector('[data-workspace="platform-dashboard"]'));
  assert.equal(
    document.querySelector('[data-workspace="faculty-dashboard"]'),
    null,
  );
  await click("Review access queue");
  assert.deepEqual(navigation.at(-1), ["admin", { section: "requests" }]);
  await draw({
    context: {
      is_college_admin: true,
      faculty_assignments: [{ subject_id: 1 }],
    },
    loadDashboardFrequency: privilegedLoader,
  });
  assert.equal(
    document.querySelector('[data-workspace="faculty-dashboard"]'),
    null,
  );
  assert.ok(document.querySelector('[data-workspace="college-admin"]'));
  assert.match(document.body.textContent, /Access scope unavailable/);
  assert.equal(
    privilegedLookups,
    0,
    "Privileged home views do not issue student paper lookups",
  );

  // Observe render-time state as well as settled DOM: effects alone could hide
  // an old account only after it was already rendered once.
  const snapshots = [];
  const probeSubjects = [subjects[0]];
  function Probe({ accountId, enabled, loader }) {
    const { currentFrequency } = useDashboardFrequency({
      accountId,
      enabled,
      subjects: probeSubjects,
      loadDashboardFrequency: loader,
    });
    snapshots.push({ accountId, enabled, topics: currentFrequency.topics });
    return <p>{currentFrequency.topics.map((item) => item.name).join(",")}</p>;
  }
  await act(async () =>
    root.render(<Probe accountId={1} enabled loader={newerLoader} />),
  );
  assert.match(document.body.textContent, /Current account coverage/);
  const probePending = () => new Promise(() => {});
  await act(async () =>
    root.render(<Probe accountId={2} enabled loader={probePending} />),
  );
  assert.deepEqual(
    snapshots.find((item) => item.accountId === 2).topics,
    [],
    "Old account data is excluded before effects",
  );
  await act(async () =>
    root.render(<Probe accountId={1} enabled loader={newerLoader} />),
  );
  await act(async () =>
    root.render(<Probe accountId={1} enabled={false} loader={newerLoader} />),
  );
  assert.deepEqual(
    snapshots.find((item) => item.enabled === false).topics,
    [],
    "Disabled role scopes clear old signals before effects",
  );
}
