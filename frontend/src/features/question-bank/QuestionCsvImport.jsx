import { useEffect, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { QBField, QBTag } from "./QuestionBankUI.jsx";

function uploadBody(file) {
  const body = new FormData();
  body.append("file", file);
  return body;
}

export default function QuestionCsvImport({ api, onImported }) {
  const [editionMode, setEditionMode] = useState(false);
  const [editions, setEditions] = useState(null);
  const [editionError, setEditionError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editionId, setEditionId] = useState("");
  const [semester, setSemester] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    if (!editionMode) return;
    let current = true;
    api.listCsvTargets().then(
      (result) => {
        if (current) {
          setEditions(result);
          setEditionError("");
        }
      },
      (reason) => { if (current) setEditionError(reason.message || "Could not load syllabus editions."); },
    );
    return () => { current = false; };
  }, [api, attempt, editionMode]);

  const edition = editions?.find((item) => String(item.id) === editionId);
  const selection = editionMode ? { syllabus_version_id: editionId, semester } : {};
  const canPreview = Boolean(file && (!editionMode || edition?.semesters.includes(Number(semester))));
  const shownRows = preview?.rows.filter((item) => filter === "all" || item.status === filter) || [];

  function resetReview() {
    setPreview(null);
    setFilter("all");
    setStatus("");
    setError("");
  }

  async function previewFile(event) {
    event.preventDefault();
    if (busy || !canPreview) return;
    resetReview();
    setBusy("preview");
    try {
      setPreview(await api.previewCsv(uploadBody(file), selection));
    } catch (reason) {
      setError(reason.message || "The CSV could not be previewed.");
    } finally {
      setBusy("");
    }
  }

  async function confirmImport() {
    if (busy || !preview?.ready || !file) return;
    setBusy("import");
    setError("");
    try {
      const result = await api.importCsv(uploadBody(file), { ...selection, preview_fingerprint: preview.fingerprint });
      const message = `${result.created} added, ${result.duplicates} duplicates skipped, ${result.errors.length} invalid rows skipped.`;
      setPreview(null);
      setStatus(message);
      try {
        await onImported();
      } catch {
        setStatus(`${message} Refresh the question library to see the new records.`);
      }
    } catch (reason) {
      if (reason.status === 409) setPreview(null);
      setError(reason.message || "The CSV import could not be completed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <details open className="fresh-surface fresh-csv-disclosure">
      <summary><span><FileSpreadsheet size={18} /> <b>Bulk import questions from CSV</b></span></summary>
      <form className="fresh-csv-form" onSubmit={previewFile}>
        <QBField label="Map CSV codes to">
          <select value={editionMode ? "edition" : "canonical"} disabled={Boolean(busy)} onChange={(event) => {
            setEditionMode(event.target.value === "edition");
            resetReview();
          }}>
            <option value="canonical">Shared catalogue topics</option>
            <option value="edition">A syllabus edition and semester</option>
          </select>
        </QBField>
        {editionMode && <>
          <QBField label="Syllabus edition">
            <select value={editionId} required disabled={Boolean(busy) || !editions?.length} onChange={(event) => {
              const nextId = event.target.value;
              const semesters = editions.find((item) => String(item.id) === nextId)?.semesters || [];
              setEditionId(nextId);
              setSemester(semesters.length === 1 ? String(semesters[0]) : "");
              resetReview();
            }}>
              <option value="">{!editions && !editionError ? "Loading editions…" : "Select a published edition"}</option>
              {editions?.map((item) => <option key={item.id} value={item.id}>{item.title} ({item.code})</option>)}
            </select>
          </QBField>
          {editionError && <div className="fresh-message is-error" role="alert">{editionError}
            <button type="button" className="fresh-action" onClick={() => { setEditionError(""); setAttempt((count) => count + 1); }}>Retry</button>
          </div>}
          {editions?.length === 0 && <p>No published syllabus editions with topics are available for import.</p>}
          <QBField label="Semester">
            <select value={semester} required disabled={Boolean(busy) || !edition} onChange={(event) => { setSemester(event.target.value); resetReview(); }}>
              <option value="">Select semester</option>
              {edition?.semesters.map((number) => <option key={number} value={number}>Semester {number}</option>)}
            </select>
          </QBField>
        </>}
        <QBField label="CSV file">
          <input type="file" accept=".csv,text/csv" disabled={Boolean(busy)} required onChange={(event) => {
            setFile(event.target.files?.[0] || null);
            resetReview();
          }} />
        </QBField>
        <p>{editionMode
          ? "Use the selected syllabus codes in subject_code and topic_code."
          : "Use shared subject and topic codes. A past paper question can be reused wherever the syllabus includes that topic."}
          {" Put the original paper ID in paper_code."}</p>
        <details>
          <summary>CSV columns</summary>
          <p>Required: subject_code, topic_code, exam_year, exam_type, question_no, question_text, marks.</p>
          <p>Use source_subject_code and source_session to show reference details in the preview.</p>
        </details>
        <button className="fresh-action fresh-action-solid" disabled={Boolean(busy) || !canPreview}>
          {busy === "preview" ? "Checking CSV…" : <><FileSpreadsheet size={14} /> Preview CSV</>}
        </button>
      </form>
      {error && <div className="fresh-message is-error" role="alert">{error}</div>}
      {status && <div className="fresh-message is-success" role="status">{status}</div>}
      {preview && (
        <section aria-label="CSV import preview" className="fresh-csv-review">
          <div className="fresh-template-actions">
            <QBTag tone="success">{preview.ready} ready</QBTag>
            <QBTag>{preview.duplicates} duplicates</QBTag>
            <QBTag tone={preview.errors ? "clay" : "default"}>{preview.errors} invalid</QBTag>
          </div>
          <QBField label="Show rows">
            <select value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">All rows</option><option value="ready">Ready</option>
              <option value="duplicate">Duplicates</option><option value="error">Invalid</option>
            </select>
          </QBField>
          <ul className="fresh-csv-review-rows" aria-label="Resolved CSV rows">
            {shownRows.map((item) => <li key={item.row}>
              <div><strong>Row {item.row}{item.question_no ? ` · ${item.question_no}` : ""}</strong>{" "}
                <QBTag tone={item.status === "error" ? "clay" : "default"}>
                  {{ ready: "Ready", duplicate: "Duplicate", error: "Invalid" }[item.status]}
                </QBTag>
                {item.is_public && <> <QBTag>Public</QBTag></>}
              </div>
              <p>{item.question}</p>
              {item.target && <p><strong>{item.target.subject_code}</strong> · Unit {item.target.unit_number} · {item.target.unit_name}<br />
                {item.target.topic_name} ({item.target.topic_code})</p>}
              {(item.paper_code || item.source_subject_code || item.source_session) &&
                <p>Source {[item.paper_code, item.source_subject_code, item.source_session].filter(Boolean).join(" · ")}</p>}
              {item.error && <p>{item.error}</p>}
            </li>)}
          </ul>
          {shownRows.length === 0 && <p>No rows match this filter.</p>}
          <button type="button" className="fresh-action fresh-action-solid" disabled={Boolean(busy) || preview.ready === 0} onClick={confirmImport}>
            {busy === "import" ? "Importing…" : <><Upload size={14} /> Import {preview.ready} {preview.ready === 1 ? "question" : "questions"}</>}
          </button>
        </section>
      )}
    </details>
  );
}
