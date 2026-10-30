import Select from "@/components/ui/Select.jsx";
import { useState, useEffect, useCallback } from "react";

export function SyllabusAdminPanel({
  adminApi,
  subjects = [],
  cohorts = [],
  colleges = [],
}) {
  const [versions, setVersions] = useState([]);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [selectedCohortId, setSelectedCohortId] = useState("");
  const [selectedPublishedVersionId, setSelectedPublishedVersionId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    const data = await adminApi.listSyllabusVersions();
    setVersions(data);
    setSelectedVersionId((current) =>
      data.some((item) => String(item.id) === String(current) && item.status === "draft")
        ? current
        : String(data.find((item) => item.status === "draft")?.id ?? ""),
    );
    setSelectedPublishedVersionId((current) =>
      data.some((item) => String(item.id) === String(current) && item.status === "published")
        ? current
        : String(data.find((item) => item.status === "published")?.id ?? ""),
    );
  }, [adminApi]);

  useEffect(() => {
    let active = true;
    adminApi.listSyllabusVersions()
      .then((data) => {
        if (!active) return;
        setVersions(data);
        setSelectedVersionId((current) =>
          data.some((item) => String(item.id) === String(current) && item.status === "draft")
            ? current
            : String(data.find((item) => item.status === "draft")?.id ?? ""),
        );
        setSelectedPublishedVersionId((current) =>
          data.some((item) => String(item.id) === String(current) && item.status === "published")
            ? current
            : String(data.find((item) => item.status === "published")?.id ?? ""),
        );
      })
      .catch((e) => { if (active) setError(e.message || "Could not load syllabus versions."); });
    return () => { active = false; };
  }, [adminApi]);

  async function runAction(action, successMessage) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(successMessage);
    } catch (e) {
      setError(e.message || "The operation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function createVersion(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const formEl = event.currentTarget;
    await runAction(async () => {
      const version = await adminApi.createSyllabusVersion({
        code: form.get("code"),
        title: form.get("title"),
        academic_year: form.get("academic_year"),
        source: form.get("source") || null,
      });
      await reload();
      setSelectedVersionId(String(version.id));
      formEl.reset();
    }, "Draft syllabus version created.");
  }

  async function addSubjectStructure() {
    if (!selectedVersionId || !selectedSubjectId) return;
    await runAction(async () => {
      const subjectId = Number(selectedSubjectId);
      const version = versions.find((item) => String(item.id) === String(selectedVersionId));
      const result = await adminApi.addCanonicalSubject(selectedVersionId, {
        subject_id: subjectId,
        position: Math.max(1, subjects.findIndex((item) => Number(item.id) === subjectId) + 1),
      });
      setMessage(`Added ${result.subject_name} with ${result.units_added} unit(s) and ${result.topics_added} topic(s) to ${version?.title || "the draft"}.`);
    }, "Subject structure added.");
  }

  async function syncSubjectStructure() {
    if (!selectedVersionId || !selectedSubjectId) return;
    await runAction(async () => {
      const result = await adminApi.syncCanonicalSubject(selectedVersionId, Number(selectedSubjectId));
      setMessage(`Synced ${result.units_added} new unit(s) and ${result.topics_added} new topic(s) into the draft.`);
    }, "Draft syllabus synced.");
  }

  async function publishVersion() {
    if (!selectedVersionId) return;
    await runAction(async () => {
      await adminApi.publishSyllabusVersion(selectedVersionId);
      await reload();
    }, "Syllabus version published. It can now be assigned to a cohort.");
  }

  async function togglePublicVisibility(version) {
    const next = !version.is_public;
    const confirmation = next
      ? `Make ${version.title} publicly discoverable? Only questions separately marked public will be exposed, and the version must remain published.`
      : `Restrict ${version.title} from anonymous catalogue access?`;
    if (!window.confirm(confirmation)) return;
    await runAction(async () => {
      await adminApi.setSyllabusPublicVisibility(version.id, next);
      await reload();
    }, next
      ? "Syllabus version marked public. Only explicitly public questions can appear anonymously."
      : "Syllabus version restricted from anonymous catalogue access.");
  }

  async function assignVersion(event) {
    event.preventDefault();
    await runAction(async () => {
      await adminApi.assignSyllabusVersion(selectedCohortId, {
        syllabus_version_id: Number(selectedPublishedVersionId),
        effective_from: effectiveFrom || null,
      });
    }, "Published syllabus assigned to the selected cohort.");
  }

  const drafts = versions.filter((item) => item.status === "draft");
  const published = versions.filter((item) => item.status === "published");

  // Resolve the cohort's college ID against the /colleges API response.
  // Render each cohort option exactly once; duplicate option maps caused the previous UI bug.
  const getCohortLabel = (cohort) => {
    const college = colleges.find((item) => Number(item.id) === Number(cohort.college_id));
    const collegeName = college?.name || `College ${cohort.college_id ?? "unknown"}`;
    return `${cohort.branch || "Cohort"} · ${cohort.admission_year || "Year not set"} · ${collegeName}`;
  };

  return (
    <section className="syllabus-admin-workspace">
      <h3>Syllabus version management</h3>
      <p className="muted">
        Create a draft from the canonical subject catalogue, include its units and topics,
        publish it, then assign it to a cohort. Published versions are immutable.
      </p>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {message && <div className="alert alert-success" role="status">{message}</div>}

      <form className="admin-invite-form" onSubmit={createVersion}>
        <h4>Create a syllabus version</h4>
        <div className="form-grid">
          <label className="field-label">
            Version code
            <input name="code" required minLength="2" maxLength="60" pattern="[A-Za-z0-9][A-Za-z0-9._-]*" placeholder="AKTU-CSE-2026" />
          </label>
          <label className="field-label">
            Academic year
            <input name="academic_year" required pattern="[0-9]{4}-[0-9]{4}" defaultValue="2026-2027" />
          </label>
          <label className="field-label field-span">
            Title
            <input name="title" required minLength="2" maxLength="180" placeholder="AKTU CSE Stream Syllabus 2026–27" />
          </label>
          <label className="field-label field-span">
            Source / reference
            <input name="source" maxLength="255" placeholder="Official syllabus PDF or reference" />
          </label>
        </div>
        <button className="btn btn-quiet" disabled={busy}>{busy ? "Working…" : "Create draft"}</button>
      </form>

      <div className="form-grid syllabus-admin-grid">
        <label className="field-label">
          Draft version
          <Select value={selectedVersionId} onChange={(e) => setSelectedVersionId(e.target.value)}>
            <option value="">Select draft</option>
            {drafts.map((version) => <option key={version.id} value={version.id}>{version.code} · {version.title}</option>)}
          </Select>
        </label>
        <label className="field-label">
          Canonical subject to add
          <Select value={selectedSubjectId} onChange={(e) => setSelectedSubjectId(e.target.value)}>
            <option value="">Select subject</option>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>)}
          </Select>
        </label>
      </div>

      <div className="button-row">
        <button className="btn btn-quiet" disabled={busy || !selectedVersionId || !selectedSubjectId} onClick={addSubjectStructure}>
          {busy ? "Working…" : "Add subject + all units/topics"}
        </button>
        <button className="btn btn-quiet" disabled={busy || !selectedVersionId || !selectedSubjectId} onClick={syncSubjectStructure}>
          {busy ? "Working…" : "Sync new units/topics into draft"}
        </button>
        <button className="btn btn-primary" disabled={busy || !selectedVersionId} onClick={publishVersion}>
          {busy ? "Working…" : "Publish selected draft"}
        </button>
      </div>
      <p className="form-hint">
        Adding a canonical subject and its full unit/topic tree is transactional. If a duplicate exists,
        the API rejects the operation without leaving a partial subject tree.
      </p>

      <div className="invite-list">
        <h4>Versions</h4>
        {versions.length ? versions.map((version) => (
          <div className="settings-row" key={version.id}>
            <span><b>{version.code} · {version.title}</b><small>{version.academic_year} · {version.source || "No source recorded"}</small></span>
            <span className={`status-pill ${version.status === "published" ? "status-success" : ""}`}>{version.status}</span>
            <span className="status-pill">{version.is_public ? "Public catalogue" : "Restricted"}</span>
            <button className="btn btn-quiet" type="button" disabled={busy || version.status !== "published"} onClick={() => togglePublicVisibility(version)}>
              {version.is_public ? "Restrict public" : "Make public"}
            </button>
          </div>
        )) : <p className="muted">No syllabus versions created yet.</p>}
      </div>

      <form className="admin-invite-form" onSubmit={assignVersion}>
        <h4>Assign a published syllabus to a cohort</h4>
        <div className="form-grid">
          <label className="field-label">
            Cohort
            <Select required value={selectedCohortId} onChange={(e) => setSelectedCohortId(e.target.value)}>
              <option value="">Select cohort</option>
              {cohorts.map((cohort) => (
                <option key={cohort.id} value={cohort.id}>{getCohortLabel(cohort)}</option>
              ))}
            </Select>
          </label>
          <label className="field-label">
            Published version
            <Select required value={selectedPublishedVersionId} onChange={(e) => setSelectedPublishedVersionId(e.target.value)}>
              <option value="">Select published version</option>
              {published.map((version) => <option key={version.id} value={version.id}>{version.code} · {version.title}</option>)}
            </Select>
          </label>
          <label className="field-label">
            Effective from
            <input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
          </label>
        </div>
        <button className="btn btn-primary" disabled={busy || !selectedCohortId || !selectedPublishedVersionId}>
          {busy ? "Working…" : "Assign syllabus"}
        </button>
      </form>
    </section>
  );
}
