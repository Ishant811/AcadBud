import assert from "node:assert/strict";
import test from "node:test";
import {
  FREQUENCY_YEAR_OPTIONS,
  getFrequencyAccessibleSummary,
  getFrequencyBarWidth,
  getFrequencyMetricText,
  hasEnoughVerifiedPapers,
} from "./frequencyPanel.js";

const availableTopic = {
  name: "Matrices",
  frequency_available: true,
  papers_with_topic: 2,
  question_count: 4,
};

test("frequency year options are limited to the documented 3- and 5-year windows", () => {
  assert.deepEqual(FREQUENCY_YEAR_OPTIONS, [3, 5]);
});

test("frequency chart requires at least three verified paper identities", () => {
  assert.equal(hasEnoughVerifiedPapers({ total_papers: 3 }), true);
  assert.equal(hasEnoughVerifiedPapers({ total_papers: 2 }), false);
  assert.equal(hasEnoughVerifiedPapers({ total_papers: null }), false);
  assert.equal(hasEnoughVerifiedPapers(null), false);
});

test("frequency bars scale only verified positive appearances", () => {
  assert.equal(getFrequencyBarWidth(availableTopic, 4), 50);
  assert.equal(getFrequencyBarWidth({ ...availableTopic, papers_with_topic: 1 }, 4), 25);
  assert.equal(getFrequencyBarWidth({ ...availableTopic, papers_with_topic: null }, 4), null);
  assert.equal(getFrequencyBarWidth({ ...availableTopic, frequency_available: false }, 4), null);
});

test("rotating frequency text never claims an unsupported X-of-Y denominator", () => {
  assert.equal(getFrequencyMetricText(availableTopic, 0, 3), "2 verified paper appearances");
  assert.equal(getFrequencyMetricText(availableTopic, 1, 3), "4 questions in the last 3 years");
  assert.doesNotMatch(getFrequencyMetricText(availableTopic, 0, 3), /of \d+ papers/i);
});

test("unavailable data stays unavailable rather than being formatted as zero", () => {
  const missing = { name: "Eigenvalues", frequency_available: false, papers_with_topic: null, question_count: null };
  assert.equal(getFrequencyMetricText(missing, 0, 5), "Verified frequency unavailable");
  assert.equal(getFrequencyMetricText(missing, 1, 5), "Verified frequency unavailable");
  assert.match(getFrequencyAccessibleSummary(missing, 5), /frequency is unavailable/);
  assert.doesNotMatch(getFrequencyAccessibleSummary(missing, 5), /0 questions/);
});

test("null values in an otherwise available row are not fabricated as zero", () => {
  const partial = { name: "Eigenvalues", frequency_available: true, papers_with_topic: null, question_count: null };
  assert.equal(getFrequencyMetricText(partial, 0, 5), "Verified frequency unavailable");
  assert.equal(getFrequencyMetricText(partial, 1, 5), "Question count unavailable for the last 5 years");
  assert.doesNotMatch(getFrequencyAccessibleSummary(partial, 5), /0 questions/);
});

test("accessible frequency summary contains both metrics in one non-live sentence", () => {
  assert.equal(
    getFrequencyAccessibleSummary(availableTopic, 5),
    "Matrices: 2 verified paper appearances and 4 questions in the last 5 years.",
  );
});
