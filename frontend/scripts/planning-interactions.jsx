import assert from "node:assert/strict";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import WorkspacePageRoutes from "../src/app/WorkspacePageRoutes.jsx";
import { localDateKey } from "../src/lib/format.js";

export async function checkPlanningInteractions({ root, dom, client }) {
  const today = localDateKey();
  const personal = {
    id: 11,
    title: "Private fixture",
    source: "user",
    owner_id: 7,
    due_date: today,
    type: "assignment",
    subject_id: 1,
    notes: "Keep these notes",
  };
  const shared = {
    id: 12,
    title: "Shared fixture",
    source: "class",
    cohort_id: 3,
    due_date: today,
    type: "exam",
  };
  const official = {
    id: 13,
    title: "Official fixture",
    source: "official",
    due_date: today,
    type: "exam",
  };
  const calls = [];
  let rejectWrite = false;
  let routeNumber = 0;
  const workspaceApi = {
    deadlines: {
      update: async (...args) => {
        calls.push(["deadline-update", ...args]);
        if (rejectWrite) throw new Error("Fixture write failed");
      },
      remove: async (id) => calls.push(["deadline-remove", id]),
    },
    studyPlan: {
      update: async (...args) => {
        calls.push(["session-update", ...args]);
        if (rejectWrite) throw new Error("Fixture write failed");
      },
    },
  };
  const base = {
    context: { classes: [], faculty_assignments: [] },
    subjects: [{ id: 1, code: "MTH", name: "Maths" }],
    topicRows: [{ id: 101, name: "Algebra" }],
    deadlines: [personal, shared, official],
    studyPlan: [],
    pendingProposals: [],
    workspaceApi,
    retryDeadlines: async () => calls.push(["reload-deadlines"]),
    retryPendingProposals: async () => calls.push(["reload-proposals"]),
    retryPlan: async () => calls.push(["retry-plan"]),
    loadPlan: async () => calls.push(["reload-plan"]),
    runAction: async (action, message) => {
      try {
        await action();
        calls.push(["notice", message]);
        return true;
      } catch {
        return false;
      }
    },
    toggleDeadline: (item) => calls.push(["toggle", item.id]),
    addDeadline: async (event) => {
      event.preventDefault();
      calls.push([
        "add-personal",
        Object.fromEntries(new FormData(event.currentTarget)),
      ]);
      return true;
    },
    createClassDeadline: async (event) => {
      event.preventDefault();
      calls.push(["create-class"]);
      return true;
    },
    proposeOfficialDeadline: async (event) => {
      event.preventDefault();
      calls.push(["propose"]);
      return true;
    },
    decideDeadlineProposal: (item, status) =>
      calls.push(["decide", item.id, status]),
    addStudyItem: async (event) => {
      event.preventDefault();
      calls.push(["add-session"]);
      return true;
    },
    generatePlan: async (options) => calls.push(["generate", options]),
    deleteStudyItem: (item) => calls.push(["delete-session", item.id]),
  };
  function button(label, scope = document) {
    const result = [...scope.querySelectorAll("button")].find(
      (item) =>
        (item.getAttribute("aria-label") || item.textContent).trim() === label,
    );
    assert.ok(result, `Expected button: ${label}`);
    return result;
  }
  const click = async (label, scope) =>
    act(async () => button(label, scope).click());
  const submit = async (form) =>
    act(async () =>
      form.dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      ),
    );
  async function route(path, overrides = {}) {
    const page = path.startsWith("/planner") ? "planner" : "deadlines";
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter key={++routeNumber} initialEntries={[path]}>
            <WorkspacePageRoutes workspace={{ ...base, page, ...overrides }} />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    );
    const selector =
      page === "planner"
        ? '[data-workspace="study-calendar"]'
        : '[data-workspace="commitments"]';
    for (
      let index = 0;
      index < 10 && !document.querySelector(selector);
      index++
    ) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    }
    assert.ok(document.querySelector(selector), `Lazy route loaded: ${path}`);
  }

  await route("/deadlines");
  await act(async () =>
    document.querySelector(".fresh-calendar-grid button.today").click(),
  );
  for (const item of [personal, shared, official]) {
    assert.ok(
      document
        .querySelector(".fresh-calendar-agenda")
        .textContent.includes(item.title),
    );
  }
  assert.ok(
    document.querySelector(
      '[aria-label="Edit personal reminder: Private fixture"]',
    ),
  );
  for (const title of [shared.title, official.title]) {
    assert.equal(
      document.querySelector(`[aria-label="Edit personal reminder: ${title}"]`),
      null,
    );
    assert.equal(
      document.querySelector(
        `[aria-label="Delete personal reminder: ${title}"]`,
      ),
      null,
    );
  }
  assert.equal(
    [...document.querySelectorAll("button")].some((item) =>
      item.textContent.includes("Class deadline"),
    ),
    false,
  );
  await click("Edit personal reminder: Private fixture");
  let form = document.querySelector(".fresh-deadline-edit-surface form");
  assert.equal(form.elements.due_date.value, today);
  assert.equal(form.elements.subject_id.value, "1");
  form.elements.title.value = "  Updated reminder  ";
  form.elements.notes.value = "  Retained notes  ";
  rejectWrite = true;
  await submit(form);
  assert.ok(
    document.querySelector(".fresh-deadline-edit-surface"),
    "Failed edits keep the form and entered values",
  );
  assert.equal(form.elements.title.value, "  Updated reminder  ");
  assert.equal(
    calls.some(([name]) => name === "reload-deadlines"),
    false,
  );
  rejectWrite = false;
  await submit(form);
  assert.equal(document.querySelector(".fresh-deadline-edit-surface"), null);
  assert.deepEqual(
    calls.find(([name]) => name === "deadline-update").slice(1),
    [
      11,
      {
        title: "Updated reminder",
        type: "assignment",
        due_date: today,
        subject_id: 1,
        notes: "Retained notes",
      },
    ],
  );
  assert.ok(calls.some(([name]) => name === "reload-deadlines"));
  await click("Mark complete: Shared fixture");
  assert.ok(calls.some(([name, id]) => name === "toggle" && id === 12));
  await click("Delete personal reminder: Private fixture");
  assert.match(
    document.querySelector(".ab-confirm-dialog").textContent,
    /Private fixture/,
  );
  await click("Cancel", document.querySelector(".ab-confirm-dialog"));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 250)));
  assert.equal(
    calls.some(([name]) => name === "deadline-remove"),
    false,
  );
  await click("Delete personal reminder: Private fixture");
  await click("Confirm", document.querySelector(".ab-confirm-dialog"));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 250)));
  assert.ok(
    calls.some(([name, id]) => name === "deadline-remove" && id === 11),
  );

  await route("/deadlines", { deadlines: [], deadlinesError: "offline" });
  assert.match(document.body.textContent, /Commitments unavailable/);
  assert.match(document.body.textContent, /Calendar unavailable/);
  assert.doesNotMatch(document.body.textContent, /No commitments in this view/);
  await click("Retry commitments");
  await route("/deadlines", {
    context: { classes: [{ role: "cr", cohort_id: 3 }] },
  });
  await click("Propose official");
  assert.match(document.body.textContent, /Propose an official deadline/);
  await submit(document.querySelector(".fresh-form-surface form"));
  assert.ok(calls.some(([name]) => name === "propose"));
  assert.equal(document.querySelector(".fresh-review-queue"), null);
  await route("/deadlines", {
    context: { faculty_assignments: [{ cohort_id: 3 }] },
    pendingProposals: [
      {
        id: 21,
        title: "Proposal fixture",
        due_date: today,
        cohort_id: 3,
        type: "exam",
      },
    ],
  });
  await click("Class deadline");
  assert.match(document.body.textContent, /Publish a class deadline/);
  await submit(document.querySelector(".fresh-form-surface form"));
  assert.ok(calls.some(([name]) => name === "create-class"));
  await click("Approve", document.querySelector(".fresh-review-queue"));
  assert.ok(
    calls.some(
      ([name, id, status]) =>
        name === "decide" && id === 21 && status === "approved",
    ),
  );

  const planned = {
    id: 31,
    title: "Planned fixture",
    scheduled_for: today,
    priority: 1,
    topic_id: 101,
    notes: "Original focus",
    status: "planned",
  };
  const completed = {
    ...planned,
    id: 32,
    title: "Completed fixture",
    status: "completed",
  };
  await route("/planner/1", { studyPlan: [planned, completed] });
  await click("Edit Planned fixture");
  form = document.querySelector(".fresh-form-surface form");
  assert.equal(form.elements.scheduled_for.value, today);
  assert.equal(form.elements.priority.value, "1");
  assert.equal(form.elements.topic_id.value, "101");
  form.elements.title.value = "  Rescheduled fixture  ";
  rejectWrite = true;
  await submit(form);
  assert.equal(form.elements.title.value, "  Rescheduled fixture  ");
  assert.equal(
    calls.some(([name]) => name === "reload-plan"),
    false,
  );
  rejectWrite = false;
  await submit(form);
  assert.equal(document.querySelector(".fresh-form-surface"), null);
  const edit = calls.find(([name]) => name === "session-update");
  assert.deepEqual(edit.slice(1), [
    31,
    {
      title: "Rescheduled fixture",
      scheduled_for: today,
      priority: 1,
      topic_id: 101,
      notes: "Original focus",
    },
  ]);
  assert.equal(
    "status" in edit[2],
    false,
    "Rescheduling preserves completion status",
  );
  await click("Mark Planned fixture complete");
  assert.ok(
    calls.some(
      ([name, id, payload]) =>
        name === "session-update" &&
        id === 31 &&
        payload.status === "completed",
    ),
  );
  await click("Delete Planned fixture");
  assert.ok(calls.some(([name, id]) => name === "delete-session" && id === 31));
  await click("History 1");
  assert.match(document.body.textContent, /Completed fixture/);
  await click("Reopen");
  assert.ok(
    calls.some(
      ([name, id, payload]) =>
        name === "session-update" && id === 32 && payload.status === "planned",
    ),
  );
  await click("Add session");
  await submit(document.querySelector(".fresh-form-surface form"));
  assert.ok(calls.some(([name]) => name === "add-session"));

  await route("/planner", { studyPlanError: "offline" });
  assert.match(document.body.textContent, /Study plan unavailable/);
  assert.doesNotMatch(document.body.textContent, /No sessions planned/);
  assert.equal(
    [...document.querySelectorAll(".ab-planner-days button span")].every(
      (item) => item.textContent === "Not loaded",
    ),
    true,
  );
  await click("Retry planner");
  assert.ok(calls.some(([name]) => name === "retry-plan"));
  await route("/planner", { studyPlan: [planned, completed] });
  await act(async () =>
    document.querySelector(".ab-planner-days button").click(),
  );
  assert.ok(
    document.querySelector('.ab-planner-days button[aria-pressed="true"]'),
  );
  assert.match(
    document.querySelector(".fresh-schedule-board").textContent,
    /Planned fixture/,
  );
  await click("Show all sessions");
  await click("Plan for an exam");
  form = document.querySelector(".fresh-form-surface form");
  assert.equal(
    form.elements.exam_date.value,
    today,
    "Upcoming exam default uses the local date",
  );
  const lastDate = new Date(`${today}T12:00:00`);
  lastDate.setDate(lastDate.getDate() + 89);
  await click("Exam date", form);
  assert.equal(
    document.querySelector(`[data-calendar-day="${today}"]`).disabled,
    false,
  );
  await click("Previous month", document.querySelector(".ab-calendar"));
  assert.equal(
    [...document.querySelectorAll("[data-calendar-day]")].every(
      (day) => day.disabled,
    ),
    true,
    "Past exam dates are disabled",
  );
  const current = new Date(`${today}T12:00:00`);
  const monthSteps =
    (lastDate.getFullYear() - current.getFullYear()) * 12 +
    lastDate.getMonth() -
    current.getMonth() +
    1;
  for (let index = 0; index < monthSteps; index++) {
    await click("Next month", document.querySelector(".ab-calendar"));
  }
  assert.equal(
    document.querySelector(`[data-calendar-day="${localDateKey(lastDate)}"]`)
      .disabled,
    false,
  );
  const beyond = new Date(lastDate);
  beyond.setDate(beyond.getDate() + 1);
  if (beyond.getMonth() !== lastDate.getMonth())
    await click("Next month", document.querySelector(".ab-calendar"));
  assert.equal(
    document.querySelector(`[data-calendar-day="${localDateKey(beyond)}"]`)
      .disabled,
    true,
    "Exam dates beyond the 90-day window are disabled",
  );
  await click("Close calendar");
  await submit(form);
  assert.ok(
    calls.some(
      ([name, options]) =>
        name === "generate" &&
        options.endDate === today &&
        options.itemsPerDay === 2 &&
        options.subjectIds[0] === 1,
    ),
  );
  assert.equal(document.querySelector(".fresh-form-surface"), null);
}
