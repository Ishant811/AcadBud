import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Plus, Download } from "lucide-react";
import MathContent from "@/components/MathContent.jsx";
import QuestionFigure from "../practice/QuestionFigure.jsx";
import "../practice/paper-bank.css";

function downloadCsv(name, rows) {
  const cell = (value) => {
    const text = String(value ?? "");
    const safe = /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(
    ["\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fields = [
  ["issuer", "Issuing university"],
  ["title", "Original course title"],
  ["subject_code", "Original course code"],
  ["session", "Exam session"],
  ["paper_code", "Paper ID or set"],
  ["exam_year", "Exam year"],
  ["total_parts", "Printed part count (optional)"],
  ["source_url", "Source URL (optional)"],
];
const columns = [
  "position",
  "section",
  "question_no",
  "choice_group",
  "shared_stem",
  "question_text",
  "marks",
  "subject_code",
  "topic_code",
  "mapping_status",
  "existing_question_id",
  "requires_image",
  "image",
  "image_description",
  "translation",
  "curriculum_version",
  "semester",
  "question_type",
  "options_json",
  "matrix_data_json",
  "answer_text",
  "solution_text",
];
const labels = {
  ready: "Ready",
  outside: "Outside syllabus",
  changed: "Correction",
  unchanged: "Already recorded",
  error: "Needs review",
};
const selectable = (row) =>
  ["ready", "outside", "changed"].includes(row.status);

export default function PaperStudio({ api, topics, onPublished }) {
  const cache = useQueryClient();
  const [papers, setPapers] = useState([]);
  const [draft, setDraft] = useState(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState([]);
  const [filter, setFilter] = useState("all");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    api
      .studioPapers()
      .then((list) => {
        if (active) setPapers(list);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [api, retry]);

  async function act(fn) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function review(result) {
    setDraft(result);
    setSelected([]);
    setFilter("all");
    setCreating(false);
  }
  function open(id) {
    return act(async () => review(await api.paperDraft(id)));
  }
  function create(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.exam_year = Number(data.exam_year);
    if (!data.source_url) delete data.source_url;
    if (!data.total_parts) delete data.total_parts;
    void act(async () => {
      const paper = await api.createPaper(data);
      setPapers((list) => [paper, ...list]);
      review(await api.paperDraft(paper.id));
    });
  }
  const rows = draft?.rows ?? [];
  const visible = rows.filter((r) => filter === "all" || r.status === filter);
  const ready = visible.filter(selectable).map((r) => r.row);
  function publish() {
    void act(async () => {
      review(
        await api.publishPaper(draft.id, {
          revision: draft.revision,
          fingerprint: draft.fingerprint,
          rows: selected,
        }),
      );
      setNotice(`Published ${selected.length} reviewed ${selected.length === 1 ? "part" : "parts"}.`);
      await Promise.all(
        ["bank-reader", "bank-papers", "bank-outline", "study"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      );
      await onPublished?.();
    });
  }
  return (
    <section className="qb-shell" aria-label="Source paper studio">
      {error && (
        <div role="alert" className="qb-error">
          {error}{" "}
          <button
            disabled={busy}
            onClick={() => (draft ? open(draft.id) : setRetry(retry + 1))}
          >
            Reload
          </button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      <div className="qb-toolbar">
        <h2>
          {creating
            ? "Register a paper"
            : draft
              ? draft.title
              : "Source papers"}
        </h2>
        {draft || creating ? (
          <button
            disabled={busy}
            onClick={() => {
              setDraft(null);
              setCreating(false);
            }}
          >
            All papers
          </button>
        ) : (
          <button
            className="qb-primary"
            disabled={busy}
            onClick={() => setCreating(true)}
          >
            <Plus size={16} /> Register paper
          </button>
        )}
      </div>
      {creating ? (
        <form className="qb-form" onSubmit={create}>
          {fields.map(([name, label]) => (
            <label key={name}>
              {label}
              <input
                name={name}
                required={!["source_url", "total_parts"].includes(name)}
                type={
                  ["exam_year", "total_parts"].includes(name)
                    ? "number"
                    : name === "source_url"
                      ? "url"
                      : "text"
                }
                min={
                  name === "exam_year"
                    ? 1990
                    : name === "total_parts"
                      ? 1
                      : undefined
                }
                max={name === "exam_year" ? 2100 : undefined}
              />
            </label>
          ))}
          <label>
            Exam type
            <select name="exam_type">
              {["end-sem", "mid-sem", "quiz", "class-test"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <button className="qb-primary" disabled={busy}>
            Create paper
          </button>
        </form>
      ) : !draft ? (
        <div className="qb-paper-list">
          {papers.map((p) => (
            <button key={p.id} disabled={busy} onClick={() => open(p.id)}>
              <FileText />
              <span>
                <strong>{p.title}</strong>
                <small>
                  {p.issuer} · {p.session} · {p.paper_code}
                </small>
              </span>
            </button>
          ))}
          {!papers.length && (
            <p>
              Register the original paper to review its questions against the
              current syllabus.
            </p>
          )}
        </div>
      ) : (
        <>
          <p>
            {draft.issuer} · {draft.subject_code} · {draft.session} ·{" "}
            {draft.paper_code}
          </p>
          <div className="qb-tools">
            <button onClick={() => downloadCsv("paper-parts.csv", [columns])}>
              <Download size={15} /> CSV template
            </button>
            <button
              disabled={!topics.length}
              onClick={() =>
                downloadCsv("syllabus-codes.csv", [
                  ["subject_code", "subject", "unit", "topic_code", "topic"],
                  ...topics.map((t) => [
                    t.subjectCode,
                    t.subjectName,
                    t.unit,
                    t.code,
                    t.name,
                  ]),
                ])
              }
            >
              Download syllabus codes
            </button>
            <label className="qb-upload">
              Upload working CSV
              <input
                type="file"
                accept=".csv"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    void act(async () =>
                      review(
                        await api.stagePaper(draft.id, draft.revision, file),
                      ),
                    );
                }}
              />
            </label>
          </div>
          <p className="qb-hint">
            Upload a replacement CSV to correct the working copy. Use the
            printed question reference for each part. Enter <code>outside</code>{" "}
            in mapping_status for a reviewed part outside the syllabus.
          </p>
          {!!rows.length && (
            <>
              <div className="qb-toolbar">
                <label>
                  Review status{" "}
                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="all">All parts ({rows.length})</option>
                    {Object.entries(labels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v} ({rows.filter((r) => r.status === k).length})
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  disabled={busy || !ready.length}
                  onClick={() =>
                    setSelected([...new Set([...selected, ...ready])])
                  }
                >
                  Select eligible parts
                </button>
                <button
                  className="qb-primary"
                  disabled={busy || !selected.length}
                  onClick={publish}
                >
                  Publish {selected.length} reviewed {selected.length === 1 ? "part" : "parts"}
                </button>
              </div>
              {visible.map((row) => (
                <article className="qb-review" key={row.row}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.includes(row.row)}
                      disabled={busy || !selectable(row)}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, row.row]
                            : selected.filter((n) => n !== row.row),
                        )
                      }
                    />
                    <b>{row.reference || "Missing reference"}</b> · CSV row{" "}
                    {row.row} · {labels[row.status]}
                  </label>
                  {row.error && <p className="qb-error">{row.error}</p>}
                  {row.changes && Object.keys(row.changes).length > 0 && (
                    <details>
                      <summary>Compare correction</summary>
                      {Object.entries(row.changes).map(([name, change]) => (
                        <div key={name}>
                          <b>{name.replaceAll("_", " ")}</b>
                          <p>
                            <del>
                              {String(
                                typeof change.from === "object"
                                  ? JSON.stringify(change.from)
                                  : change.from,
                              )}
                            </del>
                          </p>
                          <p>
                            <ins>
                              {String(
                                typeof change.to === "object"
                                  ? JSON.stringify(change.to)
                                  : change.to,
                              )}
                            </ins>
                          </p>
                        </div>
                      ))}
                    </details>
                  )}
                  {row.target && (
                    <small>
                      {row.target.subject_name} › {row.target.unit_name} ›{" "}
                      {row.target.topic_name}
                    </small>
                  )}
                  <details>
                    <summary>Preview question</summary>
                    <MathContent as="div">
                      {row.preview?.question_text || row.text}
                    </MathContent>
                    {row.preview?.options?.map((o) => (
                      <p key={o.key}>
                        {o.key}. {o.text}
                      </p>
                    ))}
                    {row.preview?.matrix_data?.map((line, i) => (
                      <pre key={i}>{line.join("    ")}</pre>
                    ))}
                    {row.preview?.image_url && (
                      <QuestionFigure
                        item={{
                          ...row.preview,
                          question_no: row.reference,
                          image_description: row.meta.image_description,
                        }}
                      />
                    )}
                    {row.meta?.translation && (
                      <p lang="hi">{row.meta.translation}</p>
                    )}
                  </details>
                </article>
              ))}
            </>
          )}
        </>
      )}
      {busy && <p role="status">Working…</p>}
    </section>
  );
}
