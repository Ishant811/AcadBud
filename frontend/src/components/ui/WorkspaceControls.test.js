import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { transform } from "rolldown/utils";

// Server-render the actual JSX to verify named form fields, selection and
// validation attributes without opening a browser or starting a server.
const source = await readFile(
  new URL("./WorkspaceControls.jsx", import.meta.url),
  "utf8",
);
const transformed = await transform("WorkspaceControls.jsx", source + "\nexport { getControlPortalTarget };", {
  jsx: { runtime: "automatic" },
});
const code = transformed.code.replace(
  /from (["'])(react(?:\/jsx-runtime)?|react-dom|lucide-react)\1/g,
  (_, quote, name) => `from ${quote}${import.meta.resolve(name)}${quote}`,
);
const { WorkspaceSelect, WorkspaceDateField, getControlPortalTarget } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
);
const option = (value, label, props = {}) =>
  React.createElement("option", { value, ...props }, label);

test("custom selector retains the named required field and the selected option", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      WorkspaceSelect,
      {
        name: "subject_id",
        value: "2",
        required: true,
        "aria-label": "Subject",
      },
      option("", "Choose a subject"),
      option("1", "Physics"),
      option("2", "Mathematics"),
    ),
  );
  assert.match(html, /<select[^>]*name="subject_id"[^>]*required=""/);
  assert.match(html, /<option value="2" selected="">Mathematics<\/option>/);
  assert.match(html, /role="combobox"/);
  assert.match(html, /aria-label="Subject"/);
  assert.match(html, /<span>Mathematics<\/span>/);
});

test("uncontrolled defaults and disabled option groups preserve their form semantics", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      WorkspaceSelect,
      { name: "cohort_id", defaultValue: "b", disabled: true },
      React.createElement(
        "optgroup",
        { label: "Archived", disabled: true },
        option("a", "Older cohort"),
      ),
      option("b", "Current cohort"),
    ),
  );
  assert.match(html, /<select[^>]*disabled=""/);
  assert.match(html, /<optgroup label="Archived" disabled=""/);
  assert.match(html, /<option value="b" selected="">Current cohort<\/option>/);
  assert.match(html, /<span>Current cohort<\/span>/);
});

test("custom calendar submits an ISO date while displaying a readable date", () => {
  const html = renderToStaticMarkup(
    React.createElement(WorkspaceDateField, {
      name: "due_date",
      defaultValue: "2026-11-18",
      required: true,
    }),
  );
  assert.match(html, /name="due_date"/);
  assert.match(html, /value="2026-11-18"/);
  assert.match(html, /18 Nov 2026/);
  assert.match(html, /required=""/);
  assert.doesNotMatch(html, /type="date"/);
  assert.match(html, /aria-haspopup="dialog"/);
});

test("datetime fields retain the local time and disabled state", () => {
  const html = renderToStaticMarkup(
    React.createElement(WorkspaceDateField, {
      name: "due_at",
      type: "datetime-local",
      value: "2026-11-18T16:30",
      disabled: true,
    }),
  );
  assert.match(html, /value="2026-11-18T16:30"/);
  assert.match(html, /18 Nov 2026 · 16:30/);
  assert.match(html, /disabled=""/);
  assert.doesNotMatch(html, /type="datetime-local"/);
});

test("custom controls expose server validation and help on the visible trigger", () => {
  for (const component of [WorkspaceSelect, WorkspaceDateField]) {
    const html = renderToStaticMarkup(
      React.createElement(component, {
        id: "academic-field", "aria-labelledby": "academic-label", "aria-invalid": true,
        "aria-describedby": "academic-help academic-error", value: "",
      }, component === WorkspaceSelect ? option("", "Choose a subject") : undefined),
    );
    const trigger = html.match(/<button[^>]*>/)[0];
    assert.match(trigger, /aria-invalid="true"/);
    assert.match(trigger, /aria-describedby="academic-help academic-error"/);
    assert.match(trigger, /aria-labelledby="academic-label"/);
  }
});

test("options and calendars stay inside a native modal's active layer", () => {
  const dialog = { nodeName: "DIALOG" };
  const body = { nodeName: "BODY" };
  const modalTrigger = { closest: (selector) => selector === "dialog[open]" ? dialog : null, ownerDocument: { body } };
  const pageTrigger = { closest: () => null, ownerDocument: { body } };
  assert.equal(getControlPortalTarget(modalTrigger), dialog);
  assert.equal(getControlPortalTarget(pageTrigger), body);
  assert.equal((source.match(/open && portalTarget &&/g) || []).length, 2);
});
