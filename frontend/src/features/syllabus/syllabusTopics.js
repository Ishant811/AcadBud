export function topicsOf(syllabus) {
  return (syllabus?.units || []).flatMap((unit) => (unit.topics || []).map((topic) => ({ ...topic, unit_id: unit.id, unit_title: unit.title, unit_number: unit.number })));
}
