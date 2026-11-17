import assert from "node:assert/strict";
import { act, useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import WorkspacePageRoutes from "../src/app/WorkspacePageRoutes.jsx";

export async function checkStudyImportInteractions({ root, dom, client }) {
  const findButton = (label) =>
    [...document.querySelectorAll("button")].find((node) =>
      node.textContent.includes(label),
    );
  const clicks = [];
  const copied = [];
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (value) => copied.push(value) },
  });
  const source = {
    kind: "topic",
    title: "Fixture topic",
    sourcePage: "Syllabus",
    material: "Official fixture context",
    initialInstruction: "Explain source",
    returnTo: { page: "subjects", query: { subject_id: 1, topic_id: 101 } },
  };
  function AssistantFixture() {
    const [aiTask, setAiTask] = useState("make_quiz");
    const [aiContent, setAiContent] = useState(source.initialInstruction);
    const [aiContext, setAiContext] = useState(source);
    return (
      <WorkspacePageRoutes
        workspace={{
          page: "ai",
          context: {},
          aiTask,
          setAiTask,
          aiContent,
          setAiContent,
          aiContext,
          setAiContext,
          aiResult: {
            task: "make_quiz",
            result: {
              questions: ["Fixture quiz question"],
              answer_key: ["Fixture secret answer"],
            },
          },
          setPage: (...args) => clicks.push(args),
          askAI: (event) => {
            event.preventDefault();
            clicks.push([aiTask, aiContent]);
          },
        }}
      />
    );
  }
  try {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter key="assistant-route" initialEntries={["/ai"]}>
            <AssistantFixture />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    for (
      let index = 0;
      index < 5 &&
      !document.querySelector('[data-workspace="study-companion"]');
      index++
    )
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    assert.ok(document.querySelector('[data-workspace="study-companion"]'));
    assert.doesNotMatch(document.body.textContent, /Fixture secret answer/);
    await act(async () => {
      findButton("Copy questions").click();
    });
    assert.match(copied[0], /Fixture quiz question/);
    assert.doesNotMatch(copied[0], /Fixture secret answer/);
    await act(async () => {
      findButton("Reveal answer key").click();
    });
    assert.match(document.body.textContent, /Fixture secret answer/);
    await act(async () => {
      findButton("Copy key").click();
    });
    assert.match(copied[1], /Fixture secret answer/);
    await act(async () => {
      findButton("Hide answer key").click();
    });
    assert.doesNotMatch(document.body.textContent, /Fixture secret answer/);
    await act(async () => {
      findButton("Return to source").click();
    });
    assert.deepEqual(clicks[0], ["subjects", { subject_id: 1, topic_id: 101 }]);
    await act(async () => {
      findButton("Remove context").click();
    });
    const textarea = document.querySelector(".fresh-ai-composer textarea");
    assert.equal(
      textarea.value,
      "",
      "Removing untouched context also removes its preset instruction",
    );
    assert.equal(document.querySelector(".fresh-ai-context-card"), null);
    await act(async () => {
      findButton("Summarize notes").click();
      textarea.focus();
      Object.getOwnPropertyDescriptor(
        dom.window.HTMLTextAreaElement.prototype,
        "value",
      ).set.call(textarea, "Manual study request");
      const event = new dom.window.Event("propertychange", { bubbles: true });
      event.propertyName = "value";
      textarea.dispatchEvent(event);
      textarea.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    await act(async () => {
      document
        .querySelector(".fresh-ai-composer form")
        .dispatchEvent(
          new dom.window.Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    assert.deepEqual(clicks[1], ["summarize", "Manual study request"]);
  } finally {
    if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
    else delete navigator.clipboard;
  }

  let topicCalls = 0;
  let failTopic = true;
  let uploads = 0;
  const questionBankApi = {
    listSubjects: async () => {
      topicCalls++;
      return [
        { id: 1, code: "PHY", name: "Physics" },
        { id: 2, code: "MAT", name: "Maths" },
      ];
    },
    getSubjectSyllabus: async (id) => {
      if (id === 2 && failTopic)
        throw new Error("Fixture topic lookup unavailable");
      return {
        units: [
          {
            number: 1,
            title: "First unit",
            topics: [
              {
                id: id * 100 + 1,
                code: `T${id}`,
                name: `Canonical topic ${id}`,
              },
            ],
          },
        ],
      };
    },
  };
  function ImportFixture({ administrator }) {
    const [consent, setConsent] = useState(false);
    return (
      <WorkspacePageRoutes
        workspace={{
          page: "imports",
          context: { is_platform_admin: administrator },
          questionBankApi,
          consent,
          setConsent,
          loadImports: async () => {},
          retryImports: async () => {},
          uploadPDF: (event) => {
            event.preventDefault();
            uploads++;
          },
          imports: [
            {
              id: 7,
              original_filename: "fixture.pdf",
              status: "needs_review",
              result_summary: {
                questions: [{ question_text: "Draft question fixture" }],
              },
            },
          ],
        }}
      />
    );
  }
  const renderImports = async (administrator) => {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter key="imports-route" initialEntries={["/imports"]}>
            <ImportFixture administrator={administrator} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    for (
      let index = 0;
      index < 5 && !document.querySelector('[data-workspace="paper-intake"]');
      index++
    )
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
  };
  await renderImports(false);
  assert.ok(document.querySelector('[data-workspace="paper-intake"]'));
  assert.equal(findButton("Upload and queue PDF").disabled, true);
  await act(async () => {
    document.querySelector('.fresh-consent input[type="checkbox"]').click();
  });
  assert.equal(findButton("Upload and queue PDF").disabled, false);
  await act(async () => {
    document
      .querySelector(".fresh-upload-station form")
      .dispatchEvent(
        new dom.window.Event("submit", { bubbles: true, cancelable: true }),
      );
  });
  assert.equal(uploads, 1);
  await act(async () => {
    findButton("Candidate 1").click();
  });
  assert.match(
    document.querySelector(".fresh-candidate-math-preview").textContent,
    /Draft question fixture/,
  );
  assert.equal(findButton("Approve & add"), undefined);
  assert.equal(
    topicCalls,
    0,
    "Personal PDF viewers do not request the admin topic catalogue",
  );
  await renderImports(true);
  assert.ok(findButton("Retry topic list"));
  assert.equal(findButton("Approve & add").disabled, true);
  assert.equal(
    document.querySelector('select[name="topic_id"]').disabled,
    true,
  );
  failTopic = false;
  await act(async () => {
    findButton("Retry topic list").click();
  });
  assert.equal(findButton("Approve & add").disabled, false);
  const topicSelect = document.querySelector('select[name="topic_id"]');
  assert.equal(topicSelect.disabled, false);
  assert.equal(
    [...topicSelect.options].filter((option) => option.value).length,
    2,
  );
  assert.equal(document.querySelector('input[name="exam_year"]').value, "");
  assert.equal(document.querySelector('input[name="question_no"]').value, "");
  assert.equal(document.querySelector('input[name="marks"]').value, "");
}
