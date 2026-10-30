/** Build a conservative progress snapshot from current, already-authorized data.
 * Missing/inconsistent subject totals make the whole aggregate unavailable.
 */
export function summarizeSubjectProgress(subjects, { available = true } = {}) {
  if (!available) {
    return { status: "unavailable", totalTopics: null, completedTopics: null, remainingTopics: null, percent: null, completeSubjects: null, inProgressSubjects: null, notStartedSubjects: null, measuredSubjects: null };
  }
  if (!Array.isArray(subjects) || subjects.length === 0) {
    return { status: "empty", totalTopics: 0, completedTopics: 0, remainingTopics: 0, percent: null, completeSubjects: 0, inProgressSubjects: 0, notStartedSubjects: 0, measuredSubjects: 0 };
  }

  const normalized = [];
  for (const subject of subjects) {
    const total = subject?.total;
    const done = subject?.done;
    if (!Number.isFinite(total) || !Number.isFinite(done) || total < 0 || done < 0 || done > total) {
      return { status: "unavailable", totalTopics: null, completedTopics: null, remainingTopics: null, percent: null, completeSubjects: null, inProgressSubjects: null, notStartedSubjects: null, measuredSubjects: null };
    }
    normalized.push({ total, done });
  }

  const measuredSubjects = normalized.filter((subject) => subject.total > 0);
  const totalTopics = measuredSubjects.reduce((sum, subject) => sum + subject.total, 0);
  const completedTopics = measuredSubjects.reduce((sum, subject) => sum + subject.done, 0);
  if (!totalTopics) {
    return { status: "empty", totalTopics: 0, completedTopics: 0, remainingTopics: 0, percent: null, completeSubjects: 0, inProgressSubjects: 0, notStartedSubjects: 0, measuredSubjects: 0 };
  }

  return {
    status: "known",
    totalTopics,
    completedTopics,
    remainingTopics: totalTopics - completedTopics,
    percent: Math.round((completedTopics / totalTopics) * 100),
    completeSubjects: measuredSubjects.filter((subject) => subject.done === subject.total).length,
    inProgressSubjects: measuredSubjects.filter((subject) => subject.done > 0 && subject.done < subject.total).length,
    notStartedSubjects: measuredSubjects.filter((subject) => subject.done === 0).length,
    measuredSubjects: measuredSubjects.length,
  };
}
