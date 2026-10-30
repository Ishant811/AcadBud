import test from "node:test";
import assert from "node:assert/strict";
import { createQuestionBankApi } from "./questionBank.js";

test("question verification uses the protected verification endpoint", async () => {
  let captured;
  const api = createQuestionBankApi(async (path, options) => {
    captured = { path, options };
    return { id: 7, answer_verified: true, solution_verified: false };
  });
  const result = await api.updateQuestionVerification(7, { answer_verified: true, solution_verified: false });
  assert.equal(captured.path, "/questions/7/verification");
  assert.equal(captured.options.method, "PATCH");
  assert.deepEqual(JSON.parse(captured.options.body), { answer_verified: true, solution_verified: false });
  assert.equal(result.answer_verified, true);
});


test("frequency verification uses the protected provenance endpoint", async () => {
  let captured;
  const api = createQuestionBankApi(async (path, options) => {
    captured = { path, options };
    return { id: 9, frequency_verified: true };
  });
  const result = await api.updateQuestionFrequencyVerification(9, { frequency_verified: true });
  assert.equal(captured.path, "/questions/9/frequency-verification");
  assert.equal(captured.options.method, "PATCH");
  assert.deepEqual(JSON.parse(captured.options.body), { frequency_verified: true });
  assert.equal(result.frequency_verified, true);
});
