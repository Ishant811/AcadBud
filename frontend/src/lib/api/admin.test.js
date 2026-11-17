import test from "node:test";
import assert from "node:assert/strict";
import { createAdminApi } from "./admin.js";

test("syllabus public visibility uses the explicit admin endpoint", async () => {
  let captured;
  const api = createAdminApi(async (path, options) => {
    captured = { path, options };
    return { id: 3, is_public: true };
  });
  await api.setSyllabusPublicVisibility(3, true);
  assert.equal(captured.path, "/admin/syllabus-versions/3/public-visibility");
  assert.equal(captured.options.method, "PUT");
  assert.deepEqual(JSON.parse(captured.options.body), { is_public: true });
});

test("curriculum package import binds the uploaded file to its reviewed digest", async () => {
  const calls = [];
  const api = createAdminApi(async (path, options) => {
    calls.push({ path, options });
    return {};
  });
  const file = new Blob(["test package"], { type: "application/zip" });
  await api.previewCurriculumPackage(file);
  await api.importCurriculumPackage(file, "a".repeat(64));
  assert.equal(calls[0].path, "/admin/curriculum/packages/preview");
  assert.equal(calls[1].path, "/admin/curriculum/packages/import");
  assert.equal(calls[1].options.body.get("expected_sha256"), "a".repeat(64));
  assert.equal(await calls[1].options.body.get("file").text(), "test package");
  await api.downloadCurriculumPackage(7);
  assert.equal(calls[2].options.responseType, "blob");
  await api.reviewCurriculumPackage(7, {
    acknowledged_issue_ids: ["AUD-001"],
    notes: "Reviewed source pages.",
  });
  assert.deepEqual(JSON.parse(calls[3].options.body), {
    acknowledged_issue_ids: ["AUD-001"],
    notes: "Reviewed source pages.",
  });
});
