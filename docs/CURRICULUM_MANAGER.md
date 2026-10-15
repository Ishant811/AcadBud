# AcadBud Curriculum Manager (MVP)

The platform-admin console now includes a Curriculum Manager for the canonical academic catalogue, CSV import/export, and the existing versioned syllabus publishing workflow.

## Where to find it

Sign in with a platform-admin account and open **Admin Console → Curriculum Manager**.

## Recommended workflow

1. Create an academic program if the correct college/branch/year/semester combination is not present.
2. Create a subject and select its program.
3. Add units and topics from the selected subject's **Units & topics** section. Topic codes should be stable and unique (for example, `MATH101-U1-T1`).
4. In **Publishing & cohort assignment** below the catalogue editor, create a draft syllabus version.
5. Select the draft and add each intended subject using **Add subject + all units/topics**. If additional units/topics are added later, use **Sync new units/topics into draft** to add only missing entries without overwriting existing draft positions.
6. Publish the draft only after reviewing its full structure. Assign a published version to the intended cohort.

Published syllabus versions are immutable. Direct changes to canonical subject/unit/topic details are rejected when those records are referenced by a published version, preventing accidental retroactive changes to students' published curriculum. Create a new syllabus version for changes. Deletion is also protected: subjects with units, deadlines, or syllabus references cannot be deleted; units with topics or syllabus references cannot be deleted; topics with questions or syllabus references cannot be deleted.

## CSV import

Download the template from the manager and keep these headers unchanged:

`college,branch,year,semester,subject_code,subject_name,subject_type,unit_number,unit_title,topic_code,topic_name`

Use one row per topic. Subject type must be `theory` or `lab`; year must be 1–5 and semester 1–2. The import creates missing program/subject/unit/topic records. Existing records are not overwritten: matching records are treated as already present; conflicting values reject the complete import and no partial changes are committed. Maximum file size is 5 MB and maximum row count is 5,000. The import preview displays the first rows before confirmation.

CSV export includes one row per existing topic. Empty subjects/units without topics are managed directly in the UI and are not represented in the flat export.

## API surface added

- `PATCH /subjects/{subject_id}`
- `POST /subjects/{subject_id}/units`
- `PATCH /units/{unit_id}`
- `DELETE /units/{unit_id}`
- `POST /units/{unit_id}/topics`
- `PATCH /topics/{topic_id}`
- `DELETE /topics/{topic_id}`
- `POST /admin/curriculum/import-csv`
- `POST /admin/syllabus-versions/{version_id}/canonical-subjects/{subject_id}/sync`

All write endpoints require platform-admin authorization and create audit events for the content changes/imports.
