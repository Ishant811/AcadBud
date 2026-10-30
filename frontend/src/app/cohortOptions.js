/** Build the academic scope switch options from memberships, teaching assignments, and a saved discovery selection. */
export function getCohortOptions(context) {
  const all = [
    ...(context?.classes || []),
    ...(context?.faculty_assignments || []),
  ];
  const discovery = context?.student_selection;
  const discoveryCohortId = discovery?.cohort_id;
  if (discoveryCohortId && !all.some((item) => String(item.cohort_id) === String(discoveryCohortId))) {
    all.push({
      cohort_id: discoveryCohortId,
      college_name: discovery.college_name,
      branch: discovery.branch,
      admission_year: discovery.admission_year,
      is_discovery_selection: true,
    });
  }
  return [...new Map(all.map((item) => [String(item.cohort_id), item])).values()];
}
