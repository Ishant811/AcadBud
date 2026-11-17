import assert from "node:assert/strict";
import test from "node:test";
import { summarizeDashboardFrequency } from "./dashboardFrequency.js";

function fulfilled(id, result) {
  return {
    status: "fulfilled",
    value: { subject: { id, name: `Course ${id}` }, result },
  };
}

test("frequency aggregation distinguishes failed or malformed lookups from known zero papers", () => {
  const results = [{ status: "rejected", reason: new Error("offline") }];
  for (const total_papers of [undefined, null, "", "invalid", -1, Infinity])
    results.push(fulfilled(1, { total_papers }));
  results.push(fulfilled(2, { total_papers: 0 }));
  assert.deepEqual(summarizeDashboardFrequency(results), {
    topics: [],
    failed: 7,
    requested: 8,
  });
});

test("frequency aggregation preserves successful subjects, ranks coverage and returns only three topics", () => {
  const topic = (topic_id, papers_with_topic) => ({
    topic_id,
    name: `Topic ${topic_id}`,
    frequency_available: true,
    papers_with_topic,
  });
  const result = summarizeDashboardFrequency([
    fulfilled(1, { total_papers: 10, topics: [topic(11, 2), topic(12, 8)] }),
    { status: "rejected" },
    fulfilled(2, { total_papers: 4, topics: [topic(21, 4), topic(22, 3)] }),
  ]);
  assert.equal(result.failed, 1);
  assert.equal(result.requested, 3);
  assert.deepEqual(
    result.topics.map((row) => [
      row.topic_id,
      row.subject_id,
      row.subject_name,
      row.total,
    ]),
    [
      [21, 2, "Course 2", 4],
      [12, 1, "Course 1", 10],
      [22, 2, "Course 2", 4],
    ],
  );
});

test("malformed topic containers are unavailable without discarding other subjects", () => {
  const result = summarizeDashboardFrequency([
    fulfilled(1, { total_papers: 3, topics: { unexpected: true } }),
    fulfilled(2, { total_papers: 3, topics: [] }),
  ]);
  assert.deepEqual(result, { topics: [], failed: 1, requested: 2 });
});

test("frequency cards exclude unverified, non-finite and impossible coverage counts", () => {
  const topics = [null, { frequency_available: false, papers_with_topic: 2 }];
  for (const count of [null, 0, -1, "invalid", Infinity, 5])
    topics.push({ frequency_available: true, papers_with_topic: count });
  topics.push({
    topic_id: 10,
    frequency_available: true,
    papers_with_topic: 2,
  });
  const result = summarizeDashboardFrequency([
    fulfilled(1, { total_papers: 4, topics }),
  ]);
  assert.deepEqual(
    result.topics.map((row) => row.topic_id),
    [10],
  );
});
