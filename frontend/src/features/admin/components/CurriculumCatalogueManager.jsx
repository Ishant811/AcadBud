import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Download, FileSpreadsheet, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import Select from "@/components/ui/Select.jsx";

const EMPTY_SUBJECT = { program_id: "", code: "", name: "", type: "theory" };
const CSV_HEADERS = ["college", "branch", "year", "semester", "subject_code", "subject_name", "subject_type", "unit_number", "unit_title", "topic_code", "topic_name"];

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((values) => values.some((value) => String(value).trim() !== ""));
}

function downloadCsv(filename, rows) {
  const text = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([`\uFEFF${text}\r\n`], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function CurriculumCatalogueManager({ adminApi, initialSubjects = [], onCatalogueChanged }) {
  const [programs, setPrograms] = useState([]);
  const [subjects, setSubjects] = useState(initialSubjects);
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [syllabus, setSyllabus] = useState(null);
  const [search, setSearch] = useState("");
  const [subjectDraft, setSubjectDraft] = useState(EMPTY_SUBJECT);
  const [editingSubject, setEditingSubject] = useState(false);
  const [creatingSubject, setCreatingSubject] = useState(false);
  const [newProgram, setNewProgram] = useState({ college: "", branch: "CSE", year: "1", semester: "1" });
  const [unitDraft, setUnitDraft] = useState({ number: "", title: "" });
  const [topicDrafts, setTopicDrafts] = useState({});
  const [editingUnitId, setEditingUnitId] = useState(null);
  const [unitEditDraft, setUnitEditDraft] = useState({ number: "", title: "" });
  const [editingTopicId, setEditingTopicId] = useState(null);
  const [topicEditDraft, setTopicEditDraft] = useState({ code: "", name: "" });
  const [importFile, setImportFile] = useState(null);
  const [importPreview, setImportPreview] = useState([]);
  const [importRowCount, setImportRowCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const selectedSubject = subjects.find((subject) => String(subject.id) === String(selectedSubjectId));

  const syncSubjectDraft = useCallback((subject) => {
    if (!subject) {
      setSubjectDraft(EMPTY_SUBJECT);
      setEditingSubject(false);
      return;
    }
    setSubjectDraft({
      program_id: String(subject.program_id),
      code: subject.code,
      name: subject.name,
      type: subject.type,
    });
    setEditingSubject(false);
  }, []);
  const filteredSubjects = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return subjects.filter((subject) => !needle || `${subject.code} ${subject.name} ${subject.type}`.toLowerCase().includes(needle));
  }, [search, subjects]);

  const reloadCatalogue = useCallback(async (preferredId = selectedSubjectId) => {
    const [nextPrograms, nextSubjects] = await Promise.all([adminApi.listPrograms(), adminApi.listSubjects()]);
    setPrograms(nextPrograms);
    setSubjects(nextSubjects);
    onCatalogueChanged?.(nextSubjects);
    const nextId = nextSubjects.some((item) => String(item.id) === String(preferredId))
      ? String(preferredId)
      : String(nextSubjects[0]?.id || "");
    setSelectedSubjectId(nextId);
    syncSubjectDraft(nextSubjects.find((subject) => String(subject.id) === nextId));
    if (nextId) setSyllabus(await adminApi.getSubjectSyllabus(nextId));
    else setSyllabus(null);
  }, [adminApi, onCatalogueChanged, selectedSubjectId, syncSubjectDraft]);

  useEffect(() => {
    let active = true;
    Promise.all([adminApi.listPrograms(), adminApi.listSubjects()])
      .then(async ([nextPrograms, nextSubjects]) => {
        if (!active) return;
        setPrograms(nextPrograms);
        setSubjects(nextSubjects);
        onCatalogueChanged?.(nextSubjects);
        const nextId = String(nextSubjects[0]?.id || "");
        setSelectedSubjectId(nextId);
        syncSubjectDraft(nextSubjects.find((subject) => String(subject.id) === nextId));
        if (nextId) {
          const detail = await adminApi.getSubjectSyllabus(nextId);
          if (active) setSyllabus(detail);
        }
      })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [adminApi, onCatalogueChanged, syncSubjectDraft]);


  async function runAction(action, successText, after) {
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await action();
      if (after) await after(result);
      setMessage(typeof successText === "function" ? successText(result) : successText);
      return result;
    } catch (e) {
      setError(e.message || "The operation failed.");
      return null;
    } finally { setBusy(false); }
  }

  async function createProgram(event) {
    event.preventDefault();
    const created = await runAction(() => adminApi.createProgram({
      college: newProgram.college.trim(), branch: newProgram.branch.trim(), year: Number(newProgram.year), semester: Number(newProgram.semester),
    }), "Academic program created.", async () => {
      const nextPrograms = await adminApi.listPrograms(); setPrograms(nextPrograms);
      setNewProgram({ college: "", branch: "CSE", year: "1", semester: "1" });
    });
    if (created) setSubjectDraft((current) => ({ ...current, program_id: String(created.id) }));
  }

  async function createSubject(event) {
    event.preventDefault();
    const created = await runAction(() => adminApi.createSubject({ ...subjectDraft, program_id: Number(subjectDraft.program_id), code: subjectDraft.code.trim().toUpperCase(), name: subjectDraft.name.trim() }), "Subject created.", async (item) => reloadCatalogue(item.id));
    if (created) { setSubjectDraft(EMPTY_SUBJECT); setEditingSubject(false); setCreatingSubject(false); }
  }

  async function saveSubject(event) {
    event.preventDefault();
    await runAction(() => adminApi.updateSubject(selectedSubject.id, { ...subjectDraft, program_id: Number(subjectDraft.program_id), code: subjectDraft.code.trim().toUpperCase(), name: subjectDraft.name.trim() }), "Subject details updated.", () => reloadCatalogue(selectedSubject.id));
  }

  async function deleteSubject() {
    if (!selectedSubject || !window.confirm(`Delete ${selectedSubject.code} — ${selectedSubject.name}? This only works when no syllabus, unit, question, or deadline depends on it.`)) return;
    await runAction(() => adminApi.deleteSubject(selectedSubject.id), "Subject deleted.", () => reloadCatalogue(""));
  }

  async function createUnit(event) {
    event.preventDefault();
    if (!selectedSubject) return;
    await runAction(() => adminApi.createUnit(selectedSubject.id, { number: Number(unitDraft.number), title: unitDraft.title.trim() }), "Unit added.", async () => {
      setUnitDraft({ number: "", title: "" }); setSyllabus(await adminApi.getSubjectSyllabus(selectedSubject.id));
    });
  }

  async function saveUnit(event) {
    event.preventDefault();
    await runAction(() => adminApi.updateUnit(editingUnitId, { number: Number(unitEditDraft.number), title: unitEditDraft.title.trim() }), "Unit updated.", async () => {
      setEditingUnitId(null); setSyllabus(await adminApi.getSubjectSyllabus(selectedSubject.id));
    });
  }

  async function deleteUnit(unit) {
    if (!window.confirm(`Delete Unit ${unit.number}: ${unit.title}? It must have no topics and must not be referenced by a syllabus version.`)) return;
    await runAction(() => adminApi.deleteUnit(unit.id), "Unit deleted.", async () => setSyllabus(await adminApi.getSubjectSyllabus(selectedSubject.id)));
  }

  async function createTopic(event, unitId) {
    event.preventDefault();
    const draft = topicDrafts[unitId] || { code: "", name: "" };
    await runAction(() => adminApi.createTopic(unitId, { code: draft.code.trim().toUpperCase(), name: draft.name.trim() }), "Topic added.", async () => {
      setTopicDrafts((current) => ({ ...current, [unitId]: { code: "", name: "" } }));
      setSyllabus(await adminApi.getSubjectSyllabus(selectedSubject.id));
    });
  }

  async function saveTopic(event) {
    event.preventDefault();
    await runAction(() => adminApi.updateTopic(editingTopicId, { code: topicEditDraft.code.trim().toUpperCase(), name: topicEditDraft.name.trim() }), "Topic updated.", async () => {
      setEditingTopicId(null); setSyllabus(await adminApi.getSubjectSyllabus(selectedSubject.id));
    });
  }

  async function deleteTopic(topic) {
    if (!window.confirm(`Delete ${topic.code} — ${topic.name}? Topics linked to questions or a syllabus version cannot be deleted.`)) return;
    await runAction(() => adminApi.deleteTopic(topic.id), "Topic deleted.", async () => setSyllabus(await adminApi.getSubjectSyllabus(selectedSubject.id)));
  }

  function downloadTemplate() { downloadCsv("acadbud-curriculum-template.csv", [CSV_HEADERS]); }

  async function exportCatalogue() {
    setBusy(true); setError(""); setMessage("");
    try {
      const allSubjects = await adminApi.listSubjects();
      const allPrograms = await adminApi.listPrograms();
      const rows = [CSV_HEADERS];
      for (const subject of allSubjects) {
        const program = allPrograms.find((item) => String(item.id) === String(subject.program_id));
        if (!program) continue;
        const detail = await adminApi.getSubjectSyllabus(subject.id);
        for (const unit of detail.units || []) {
          for (const topic of unit.topics || []) rows.push([program.college, program.branch, program.year, program.semester, subject.code, subject.name, subject.type, unit.number, unit.title, topic.code, topic.name]);
        }
      }
      if (rows.length === 1) setMessage("No subject/unit/topic rows were found to export. The template is still available.");
      else { downloadCsv("acadbud-curriculum-export.csv", rows); setMessage(`Exported ${rows.length - 1} topic row(s).`); }
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function chooseImport(file) {
    setError(""); setMessage(""); setImportFile(null); setImportPreview([]); setImportRowCount(0);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) { setError("Choose a .csv file."); return; }
    try {
      const parsed = parseCsv(await file.text());
      const headers = (parsed[0] || []).map((value) => value.trim().replace(/^\uFEFF/, ""));
      const missing = CSV_HEADERS.filter((header) => !headers.includes(header));
      if (missing.length) { setError(`CSV is missing required columns: ${missing.join(", ")}`); return; }
      const rows = parsed.slice(1).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
      if (!rows.length) { setError("The CSV has no data rows."); return; }
      if (rows.length > 5000) { setError("Import at most 5,000 curriculum rows at a time."); return; }
      setImportFile(file); setImportPreview(rows.slice(0, 8)); setImportRowCount(rows.length);
    } catch { setError("Could not read this CSV file."); }
  }

  async function importCatalogue() {
    if (!importFile || !window.confirm(`Import ${importRowCount} curriculum row(s)? Existing records will never be overwritten. Any conflicting row rejects the whole import.`)) return;
    await runAction(() => adminApi.importCurriculumCsv(importFile), (result) => `Import complete: ${result.programs_created} program(s), ${result.subjects_created} subject(s), ${result.units_created} unit(s), and ${result.topics_created} topic(s) created.`, async () => {
      setImportFile(null); setImportPreview([]); setImportRowCount(0); await reloadCatalogue(selectedSubjectId);
    });
  }

  const unitCount = (syllabus?.units || []).length;
  const topicCount = (syllabus?.units || []).reduce((sum, unit) => sum + (unit.topics || []).length, 0);

  return (
    <section className="curriculum-catalogue-manager" aria-labelledby="curriculum-catalogue-title">
      <header className="curriculum-manager-heading">
        <div><span className="curriculum-eyebrow">ACADEMIC CONTENT</span><h3 id="curriculum-catalogue-title">Curriculum catalogue</h3><p className="muted">Manage canonical subjects, units, and topics. Use syllabus versions below to publish a curriculum to a cohort.</p></div>
        <button type="button" className="btn btn-quiet" onClick={() => reloadCatalogue(selectedSubjectId)} disabled={busy}><RefreshCw size={15} /> Refresh</button>
      </header>
      <div className="curriculum-stat-grid">
        <article><span>Subjects</span><strong>{subjects.length}</strong></article><article><span>Units in selection</span><strong>{unitCount}</strong></article><article><span>Topics in selection</span><strong>{topicCount}</strong></article><article><span>Academic programs</span><strong>{programs.length}</strong></article>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {message && <div className="alert alert-success" role="status">{message}</div>}

      <div className="curriculum-import-tools">
        <div><h4><FileSpreadsheet size={17} /> Bulk import & export</h4><p className="muted">Use one row per topic. Imports create missing records only; mismatches are rejected as a single transaction.</p></div>
        <div className="button-row curriculum-tool-buttons"><button className="btn btn-quiet" type="button" onClick={downloadTemplate}><Download size={15} /> Download template</button><button className="btn btn-quiet" type="button" onClick={exportCatalogue} disabled={busy}><Download size={15} /> Export catalogue</button></div>
        <label className="field-label curriculum-file-field">Import curriculum CSV<input type="file" accept=".csv,text/csv" onChange={(event) => chooseImport(event.target.files?.[0])} disabled={busy} /></label>
        {importFile && <div className="curriculum-import-preview"><div><b>{importFile.name}</b><span>{importRowCount} row(s) · previewing first {importPreview.length}</span></div><div className="curriculum-preview-table-wrap"><table><thead><tr>{CSV_HEADERS.map((header) => <th key={header}>{header.replaceAll("_", " ")}</th>)}</tr></thead><tbody>{importPreview.map((row, index) => <tr key={`${row.topic_code}-${index}`}>{CSV_HEADERS.map((header) => <td key={header}>{row[header]}</td>)}</tr>)}</tbody></table></div><button className="btn btn-primary" type="button" disabled={busy} onClick={importCatalogue}><Upload size={15} /> {busy ? "Importing…" : `Confirm import (${importRowCount})`}</button><button className="btn btn-quiet" type="button" onClick={() => { setImportFile(null); setImportPreview([]); }}>Cancel</button></div>}
      </div>

      <div className="curriculum-editor-grid">
        <aside className="curriculum-subject-browser">
          <div className="curriculum-list-heading"><h4>Subjects</h4><div className="curriculum-subject-count-actions"><span>{filteredSubjects.length}</span><button type="button" className="btn btn-quiet" onClick={() => { setSelectedSubjectId(""); setSyllabus(null); setCreatingSubject(true); setEditingSubject(false); setSubjectDraft({ ...EMPTY_SUBJECT, program_id: String(programs[0]?.id || "") }); }}><Plus size={14} /> Add</button></div></div>
          <input aria-label="Search subjects" placeholder="Search subjects…" value={search} onChange={(event) => setSearch(event.target.value)} />
          <div className="curriculum-subject-list">{filteredSubjects.map((subject) => <button type="button" key={subject.id} className={String(subject.id) === String(selectedSubjectId) ? "selected" : ""} onClick={() => { syncSubjectDraft(subject); setCreatingSubject(false); setSelectedSubjectId(String(subject.id)); adminApi.getSubjectSyllabus(subject.id).then(setSyllabus).catch((e) => setError(e.message)); }}><span><strong>{subject.code}</strong><small>{subject.name}</small></span><em>{subject.type}</em></button>)}{!filteredSubjects.length && <p className="muted curriculum-empty">No matching subjects.</p>}</div>
        </aside>

        <div className="curriculum-editor-main">
          <details className="curriculum-create-program"><summary><Plus size={15} /> Create academic program</summary><form className="curriculum-inline-form" onSubmit={createProgram}><label className="field-label">College / institution<input required maxLength="100" value={newProgram.college} onChange={(e) => setNewProgram((v) => ({ ...v, college: e.target.value }))} placeholder="e.g. GNIOT" /></label><label className="field-label">Branch<input required maxLength="50" value={newProgram.branch} onChange={(e) => setNewProgram((v) => ({ ...v, branch: e.target.value }))} placeholder="e.g. CSE" /></label><label className="field-label">Year<Select value={newProgram.year} onChange={(e) => setNewProgram((v) => ({ ...v, year: e.target.value }))}>{[1,2,3,4,5].map((year) => <option key={year} value={year}>{year}</option>)}</Select></label><label className="field-label">Semester<Select value={newProgram.semester} onChange={(e) => setNewProgram((v) => ({ ...v, semester: e.target.value }))}>{[1,2].map((semester) => <option key={semester} value={semester}>{semester}</option>)}</Select></label><button className="btn btn-quiet" disabled={busy}><Plus size={15} /> Create program</button></form></details>

          <div className="curriculum-subject-editor"><div className="curriculum-list-heading"><h4>{selectedSubject ? "Subject details" : "Add a subject"}</h4>{selectedSubject && <span>{selectedSubject.code}</span>}</div>
            {selectedSubject && !editingSubject && !creatingSubject ? <div className="curriculum-subject-summary"><div><small>Subject</small><strong>{selectedSubject.name}</strong><span>{selectedSubject.code} · {selectedSubject.type}</span></div><button type="button" className="btn btn-quiet" onClick={() => setEditingSubject(true)}>Edit details</button><button type="button" className="btn btn-danger" onClick={deleteSubject} disabled={busy}><Trash2 size={15} /> Delete</button></div> : <form className="form-grid curriculum-subject-form" onSubmit={selectedSubject && !creatingSubject ? saveSubject : createSubject}><label className="field-label field-span">Academic program<Select required value={subjectDraft.program_id} onChange={(e) => setSubjectDraft((v) => ({ ...v, program_id: e.target.value }))}><option value="">Choose program</option>{programs.map((program) => <option key={program.id} value={program.id}>{program.college} · {program.branch} · Year {program.year}, Sem {program.semester}</option>)}</Select></label><label className="field-label">Subject code<input required maxLength="20" value={subjectDraft.code} onChange={(e) => setSubjectDraft((v) => ({ ...v, code: e.target.value }))} placeholder="MATH101" /></label><label className="field-label">Type<Select value={subjectDraft.type} onChange={(e) => setSubjectDraft((v) => ({ ...v, type: e.target.value }))}><option value="theory">Theory</option><option value="lab">Lab</option></Select></label><label className="field-label field-span">Subject name<input required maxLength="100" value={subjectDraft.name} onChange={(e) => setSubjectDraft((v) => ({ ...v, name: e.target.value }))} placeholder="Engineering Mathematics" /></label><div className="button-row field-span"><button className="btn btn-primary" disabled={busy || !programs.length}>{busy ? "Saving…" : selectedSubject && !creatingSubject ? "Save subject" : "Create subject"}</button>{selectedSubject && editingSubject && <button className="btn btn-quiet" type="button" onClick={() => { setEditingSubject(false); setSubjectDraft({ program_id: String(selectedSubject.program_id), code: selectedSubject.code, name: selectedSubject.name, type: selectedSubject.type }); }}>Cancel</button>}</div>{!programs.length && <p className="form-hint field-span">Create an academic program above before adding subjects.</p>}</form>}
          </div>

          {selectedSubject && <div className="curriculum-structure-editor"><div className="curriculum-list-heading"><h4>Units & topics</h4><span>{unitCount} units · {topicCount} topics</span></div><form className="curriculum-add-unit" onSubmit={createUnit}><label className="field-label">Unit number<input type="number" min="1" max="500" required value={unitDraft.number} onChange={(e) => setUnitDraft((v) => ({ ...v, number: e.target.value }))} placeholder="1" /></label><label className="field-label">Unit title<input required maxLength="100" value={unitDraft.title} onChange={(e) => setUnitDraft((v) => ({ ...v, title: e.target.value }))} placeholder="Matrices" /></label><button className="btn btn-primary" disabled={busy}><Plus size={15} /> Add unit</button></form>
            {(syllabus?.units || []).length ? <div className="curriculum-unit-list">{[...(syllabus.units || [])].sort((a,b) => a.number-b.number).map((unit) => <article className="curriculum-unit-card" key={unit.id}><div className="curriculum-unit-heading">{editingUnitId === unit.id ? <form className="curriculum-edit-line" onSubmit={saveUnit}><input type="number" min="1" max="500" required aria-label="Unit number" value={unitEditDraft.number} onChange={(e) => setUnitEditDraft((v) => ({ ...v, number: e.target.value }))} /><input required maxLength="100" aria-label="Unit title" value={unitEditDraft.title} onChange={(e) => setUnitEditDraft((v) => ({ ...v, title: e.target.value }))} /><button className="btn btn-primary" disabled={busy}>Save</button><button type="button" className="btn btn-quiet" onClick={() => setEditingUnitId(null)}>Cancel</button></form> : <><div><span className="curriculum-unit-kicker">UNIT {unit.number}</span><strong>{unit.title}</strong><small>{unit.topics?.length || 0} topic(s)</small></div><div className="button-row"><button type="button" className="btn btn-quiet" onClick={() => { setEditingUnitId(unit.id); setUnitEditDraft({ number: String(unit.number), title: unit.title }); }}>Edit</button><button type="button" className="btn btn-quiet" onClick={() => deleteUnit(unit)} disabled={busy} aria-label={`Delete unit ${unit.number}`}><Trash2 size={14} /></button></div></> }</div><div className="curriculum-topic-list">{(unit.topics || []).map((topic) => <div className="curriculum-topic-row" key={topic.id}>{editingTopicId === topic.id ? <form className="curriculum-edit-line" onSubmit={saveTopic}><input required maxLength="30" aria-label="Topic code" value={topicEditDraft.code} onChange={(e) => setTopicEditDraft((v) => ({ ...v, code: e.target.value }))} /><input required maxLength="150" aria-label="Topic name" value={topicEditDraft.name} onChange={(e) => setTopicEditDraft((v) => ({ ...v, name: e.target.value }))} /><button className="btn btn-primary" disabled={busy}>Save</button><button type="button" className="btn btn-quiet" onClick={() => setEditingTopicId(null)}>Cancel</button></form> : <><span className="curriculum-topic-code">{topic.code}</span><span className="curriculum-topic-name">{topic.name}</span><button type="button" className="btn btn-quiet" onClick={() => { setEditingTopicId(topic.id); setTopicEditDraft({ code: topic.code, name: topic.name }); }}>Edit</button><button type="button" className="btn btn-quiet" onClick={() => deleteTopic(topic)} disabled={busy} aria-label={`Delete topic ${topic.code}`}><Trash2 size={13} /></button></>}</div>)}<form className="curriculum-add-topic" onSubmit={(e) => createTopic(e, unit.id)}><input required maxLength="30" aria-label="New topic code" placeholder="Topic code" value={(topicDrafts[unit.id] || {}).code || ""} onChange={(e) => setTopicDrafts((v) => ({ ...v, [unit.id]: { ...(v[unit.id] || { name: "" }), code: e.target.value } }))} /><input required maxLength="150" aria-label="New topic name" placeholder="Add topic name" value={(topicDrafts[unit.id] || {}).name || ""} onChange={(e) => setTopicDrafts((v) => ({ ...v, [unit.id]: { ...(v[unit.id] || { code: "" }), name: e.target.value } }))} /><button className="btn btn-quiet" disabled={busy}><Plus size={14} /> Add topic</button></form></div></article>)}</div> : <div className="curriculum-empty-state"><BookOpen size={20} /><strong>No units yet</strong><span>Add the first unit above, then add its topics.</span></div>}
          </div>}
        </div>
      </div>
      <p className="curriculum-safety-note">Published syllabus versions are protected: canonical edits are rejected when they would change published content. Topics linked to questions and records referenced by syllabus versions cannot be deleted.</p>
    </section>
  );
}
