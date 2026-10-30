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
