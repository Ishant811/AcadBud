import assert from "node:assert/strict";
import { act, useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import WorkspacePageRoutes from "../src/app/WorkspacePageRoutes.jsx";
import { WorkspaceToast } from "../src/components/ui/WorkspacePrimitives.jsx";
import { createWorkspaceActions } from "../src/app/workspaceActions.js";
import { useRevisionSignals } from "../src/features/revision/useRevisionSignals.js";

export async function checkRevisionInteractions({ root, dom, client }) {
  const all = [
    {
      id: 4,
      question_id: 27,
      question_text: "Matrix fixture",
      subject_id: 1,
      topic_id: 101,
      subject_name: "Maths",
      topic_name: "Algebra",
      attempt_count: 0,
      created_at: "2026-11-12",
    },
    {
      id: 5,
      question_id: 28,
      question_text: "Vector fixture",
      subject_id: 2,
      topic_id: 102,
      subject_name: "Physics",
      topic_name: "Motion",
      attempt_count: 2,
      last_attempt_outcome: "incorrect",
      created_at: "2026-11-13",
      answer_text: "private fixture answer",
    },
    {
      id: 6,
      question_id: 29,
      question_text: "Limits fixture",
      subject_id: 1,
      topic_id: 103,
      subject_name: "Maths",
      topic_name: "Calculus",
      attempt_count: 1,
      last_attempt_outcome: "correct",
      created_at: "2026-11-14",
    },
  ];
  let records = [...all];
  let dashboardMode = "fail";
  let finishRating;
  const calls = [];
  const navigation = [];
  const contexts = [];
  const payload = {
    summary: { due_count: 1, upcoming_count: 2, reviewed_last_7_days: 3 },
    due_items: [
      {
        question_id: 27,
        subject_id: 1,
        topic_id: 101,
        subject_name: "Maths",
        topic_name: "Algebra",
        question_text: "Due fixture",
      },
    ],
    topic_recommendations: [],
  };
  const workspaceApi = {
    revision: {
      dashboard: async () => {
        if (dashboardMode === "fail") throw new Error("Signals offline");
        return payload;
      },
      review: (id, rating) => {
        calls.push(["rating", id, rating]);
        return new Promise((resolve) => {
          finishRating = resolve;
        });
      },
    },
    bookmarks: {
      remove: async (id) => {
        calls.push(["remove", id]);
        records = records.filter((item) => item.id !== id);
      },
      add: async (questionId) => {
        calls.push(["add", questionId]);
        records.push({
          ...all.find((item) => item.question_id === questionId),
          id: 9,
        });
      },
    },
  };
  function RevisionFixture() {
    const [bookmarks, setBookmarks] = useState(records);
    const [notice, setNoticeState] = useState("");
    const [noticeAction, setNoticeAction] = useState(null);
    const [error, setError] = useState("");
    const [, setBusy] = useState(false);
    const actions = createWorkspaceActions({
      bookmarks,
      workspaceApi,
      loadBookmarks: async () => setBookmarks([...records]),
      setBusy,
      setError,
      setNotice: (message) => {
        setNoticeAction(null);
        setNoticeState(message);
      },
      setNoticeAction,
    });
    return (
      <>
        <WorkspacePageRoutes
          workspace={{
            page: "bookmarks",
            bookmarks,
            workspaceApi,
            removeBookmark: actions.removeBookmark,
            retryBookmarks: async () => {},
            setPage: (...args) => navigation.push(args),
            openStudyCompanionWithContext: (context) => contexts.push(context),
          }}
        />
        {notice && (
          <WorkspaceToast
            message={notice}
            action={noticeAction}
            onDismiss={() => setNoticeState("")}
            onError={setError}
          />
        )}
        {error && <p role="alert">{error}</p>}
      </>
    );
  }
  const button = (label, parent = document) =>
    [...parent.querySelectorAll("button")].find(
      (node) => node.textContent.trim() === label,
    );
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter key="revision-route" initialEntries={["/bookmarks"]}>
          <RevisionFixture />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  for (
    let index = 0;
    index < 5 && !document.querySelector('[data-workspace="revision-queue"]');
    index++
  )
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  assert.match(document.body.textContent, /Revision signals unavailable/);
  assert.equal(
    document.querySelector(".fresh-revision-engine-metrics"),
    null,
    "Failed first loads do not invent zero metrics",
  );
  assert.equal(
    document.querySelector(".fresh-revision-engine-empty"),
    null,
    "Failed first loads are not successful empty queues",
  );
  dashboardMode = "valid";
  await act(async () => {
    button("Retry", document.querySelector(".fresh-revision-engine")).click();
  });
  assert.match(
    document.querySelector(".fresh-revision-engine-metrics").textContent,
    /Due now1/,
  );
  dashboardMode = "fail";
  const again = button("Again");
  await act(async () => {
    again.click();
    again.click();
  });
  assert.equal(
    calls.filter((row) => row[0] === "rating").length,
    1,
    "Same-frame duplicate ratings are blocked",
  );
  assert.equal(again.disabled, true);
  await act(async () => {
    finishRating();
  });
  assert.match(
    document.querySelector(".fresh-revision-feedback").textContent,
    /rating was saved.*could not refresh/,
  );
  assert.ok(document.querySelector(".fresh-stale-notice"));
  assert.equal(
    button("Again").disabled,
    true,
    "Stale revision data cannot trigger another schedule write",
  );
  dashboardMode = "valid";
  await act(async () => {
    button("Refresh signals").click();
  });
  assert.equal(button("Again").disabled, false);
  assert.equal(document.querySelector(".fresh-revision-feedback"), null);
  await act(async () => {
    button("Saved library").click();
  });
  assert.equal(document.querySelectorAll(".fresh-revision-entry").length, 3);
  const attemptSelect = document.querySelector(
    'select[aria-label="Attempt status"]',
  );
  await act(async () => {
    attemptSelect.value = "review";
    attemptSelect.dispatchEvent(
      new dom.window.Event("change", { bubbles: true }),
    );
  });
  assert.equal(document.querySelectorAll(".fresh-revision-entry").length, 1);
  const vector = document.querySelector(".fresh-revision-entry");
  assert.match(vector.textContent, /Vector fixture/);
  assert.doesNotMatch(document.body.textContent, /private fixture answer/);
  await act(async () => {
    button("Open question", vector).click();
    button("Ask Study Assistant", vector).click();
  });
  assert.deepEqual(navigation[0], ["papers", { subject_id: 2, topic_id: 102 }]);
  assert.equal(contexts[0].returnTo.page, "bookmarks");
  assert.doesNotMatch(contexts[0].material, /private fixture answer/);
  await act(async () => {
    button("Clear filters").click();
  });
  assert.equal(document.querySelectorAll(".fresh-revision-entry").length, 3);
  const matrix = [...document.querySelectorAll(".fresh-revision-entry")].find(
    (item) => item.textContent.includes("Matrix fixture"),
  );
  await act(async () => {
    button("Remove", matrix).click();
    button("Remove", matrix).click();
  });
  assert.equal(calls.filter((row) => row[0] === "remove").length, 1);
  assert.equal(document.querySelectorAll(".fresh-revision-entry").length, 2);
  assert.ok(button("Undo"));
  await act(async () => {
    button("Undo").click();
  });
  assert.equal(document.querySelectorAll(".fresh-revision-entry").length, 3);
  assert.deepEqual(
    calls.find((row) => row[0] === "add"),
    ["add", 27],
  );
  assert.match(
    document.querySelector(".ab-toast").textContent,
    /Saved to your revision queue/,
  );
  const queuedSignals = [];
  const delayedApi = {
    revision: {
      dashboard: () => new Promise((resolve) => queuedSignals.push(resolve)),
    },
  };
  let signals;
  function SignalsHarness() {
    signals = useRevisionSignals(delayedApi);
    return (
      <output>
        {signals.revisionDashboard?.summary.due_count ?? "unknown"}
      </output>
    );
  }
  await act(async () => {
    root.render(<SignalsHarness />);
  });
  let newerLoad;
  await act(async () => {
    newerLoad = signals.loadRevisionDashboard();
  });
  await act(async () => {
    queuedSignals[1]({
      ...payload,
      summary: { ...payload.summary, due_count: 2 },
    });
    await newerLoad;
  });
  assert.equal(signals.revisionDashboard.summary.due_count, 2);
  await act(async () => {
    queuedSignals[0](payload);
  });
  assert.equal(
    signals.revisionDashboard.summary.due_count,
    2,
    "Older revision responses cannot overwrite the latest refresh",
  );
}
