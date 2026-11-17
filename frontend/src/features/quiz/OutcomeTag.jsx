export default function OutcomeTag({ outcome }) {
  const labels = {
    correct: "Correct",
    incorrect: "Incorrect",
    unanswered: "Unanswered",
    needs_review: "Needs review",
    unverified: "Answer not verified",
  };
  return (
    <span className={`fresh-quiz-outcome is-${outcome || "neutral"}`}>
      {labels[outcome] || outcome || "Not graded"}
    </span>
  );
}
