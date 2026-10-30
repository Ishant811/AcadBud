const GLOBAL_CATALOGUE_FALLBACK_ERRORS = [
  /no syllabus version is selected/i,
  /syllabus not found/i,
  /cohort_id is required/i,
];

export function shouldFallBackToPublicCatalogue(error) {
  const message = String(error?.message || error || "");
  return GLOBAL_CATALOGUE_FALLBACK_ERRORS.some((pattern) => pattern.test(message));
}

/**
 * Load the most authoritative catalogue for the active study scope.
 * A selected cohort's published syllabus is the source of truth. The global
 * catalogue is only used when there is no selected syllabus for that cohort,
 * or when the user has explicitly chosen the public catalogue.
 */
export async function loadStudyCatalogue({ studyApi, activeCohortId }) {
  if (activeCohortId) {
    try {
      const versionedSyllabus = await studyApi.getCohortSyllabus(activeCohortId);
      const subjects = Array.isArray(versionedSyllabus?.subjects)
        ? versionedSyllabus.subjects
        : [];
      return {
        subjects,
        versionedSyllabus,
        syllabusMessage: "",
      };
    } catch (error) {
      if (!shouldFallBackToPublicCatalogue(error)) throw error;
      const catalogue = await studyApi.listSubjects();
      return {
        subjects: Array.isArray(catalogue) ? catalogue : [],
        versionedSyllabus: null,
        syllabusMessage:
          "Your class does not have a published syllabus version assigned yet. Showing the standard subject catalogue.",
      };
    }
  }

  const catalogue = await studyApi.listSubjects();
  return {
    subjects: Array.isArray(catalogue) ? catalogue : [],
    versionedSyllabus: null,
    syllabusMessage: "",
  };
}
