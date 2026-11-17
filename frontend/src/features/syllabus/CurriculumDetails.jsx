import { ChevronDown } from "lucide-react";

export function CurriculumActivities({ activities = [] }) {
  if (!activities.length) return null;
  return <section className="ab-curriculum-activities" aria-label="Practical activities"><div className="ab-section-heading"><div><h2>Practical activities <span>{activities.length}</span></h2><p>Experiments, tutorials and project work from the course syllabus.</p></div></div><div>{activities.map((activity) => <details className="ab-study-details" key={activity.activity_code}><summary><span><small>{activity.activity_group || activity.unit_title || activity.activity_type}</small><b>{activity.activity_title}</b></span><ChevronDown size={15} aria-hidden="true" /></summary><div><p>{activity.activity_source_text || activity.activity_title}</p>{activity.completion_requirement && <p>Requirement: {activity.completion_requirement}</p>}<small>{activity.activity_code}{activity.source_page ? ` · Source page ${activity.source_page}` : ""}</small></div></details>)}</div></section>;
}
export function CurriculumReferences({ syllabus }) {
  const details = syllabus.course_details || [];
  const resources = syllabus.resources || [];
  const assessments = syllabus.assessment_components || [];
  if (!details.length && !resources.length && !assessments.length) return null;
  return <section className="ab-curriculum-references" aria-label="Course details and references">
    {!!details.length && <details className="ab-study-details"><summary>Course objectives and outcomes <ChevronDown size={15} aria-hidden="true" /></summary><div>{details.map((item, index) => <p key={index}><b>{item.item_code || item.detail_type?.replaceAll("_", " ")}: </b>{item.detail_text}</p>)}</div></details>}
    {!!assessments.length && <details className="ab-study-details"><summary>Assessment scheme <ChevronDown size={15} aria-hidden="true" /></summary><div>{assessments.map((item, index) => <p key={index}><b>{item.assessment_component}</b>{item.marks_source ? ` · ${item.marks_source} marks` : ""}{item.weightage_source ? ` · ${item.weightage_source}` : ""}</p>)}</div></details>}
    {!!resources.length && <details className="ab-study-details"><summary>Books and course resources <ChevronDown size={15} aria-hidden="true" /></summary><div><p>References from the source syllabus. External links have not been independently verified.</p>{resources.map((item) => <p key={item.resource_id}>{item.display_text || item.source_citation_text}{item.source_page && <small> · Source page {item.source_page}</small>}</p>)}</div></details>}
  </section>;
}
