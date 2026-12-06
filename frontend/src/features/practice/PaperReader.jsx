import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  FileText,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import SubjectPicker from "./SubjectPicker.jsx";
import { memoryKey, rememberUnit } from "./questionBankPosition.js";
import QuestionEntry from "./QuestionEntry.jsx";
import PracticeSession from "./PracticeSession.jsx";
import { useQuestionLab } from "./useQuestionLab.jsx";
import "./paper-bank.css";

function Session({ workspace, questions, scope, onExit }) {
  const state = useQuestionLab({
    ...workspace,
    questions,
    practiceSet: questions,
    practiceScope: scope,
  });
  return (
    <section className="qb-shell">
      <button onClick={onExit}>
        <ArrowLeft size={16} /> Back to results
      </button>
      <PracticeSession {...state} w={workspace} />
    </section>
  );
}

const pageSize = 25;
export default function PaperReader({ workspace: w }) {
  const [params, setParams] = useSearchParams();
  const cache = useQueryClient();
  const [input, setInput] = useState(params.get("q") || "");
  const [set, startSet] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState([]);
  const [lang, setLang] = useState(false);
  const [saving, setSaving] = useState({});
  const list = useRef(null);
  const returnFocus = useRef(null);
  const previousScroll = useRef(0);
  const readerHeading = useRef(null);
  const api = w.questionBankApi;
  const subject = w.selectedSubjectId || "";
  const category = w.paperCategory || "pyq";
  const topic = w.selectedTopicId || "";
  const mode = params.get("bank") === "paper" ? "paper" : "topic";
  const paper = mode === "paper" ? params.get("paper") : "";
  const unit = params.get("unit") || "";
  const page = Math.max(0, Number.parseInt(params.get("pg"), 10) || 0);
  const current = params.get("read");
  const selectedSubject = w.subjects?.find(
    (s) => String(s.id) === String(subject),
  );
  const preferenceKey = memoryKey(w);
  useEffect(() => {
    if (!selectedSubject || !w.syllabus?.units || mode !== "topic") return;
    const units = w.syllabus.units;
    const currentUnit = topic
      ? units.find(u => u.topics?.some(t => String(t.id) === String(topic)))
      : units.find(u => String(u.id) === String(unit));
    if ((unit || topic) && !currentUnit) return;
    rememberUnit(preferenceKey, subject, currentUnit?.id || "");
  }, [selectedSubject, w.syllabus, preferenceKey, subject, unit, topic, mode]);
  function update(changes, replace = false) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace, preventScrollReset: true });
  }
  function filter(changes) {
    update({ pg: "", read: "", ...changes });
  }
  const query = {
    subject_id: subject,
    category: mode === "paper" ? "pyq" : category,
    order:
      mode === "paper"
        ? "paper"
        : params.get("sort") ||
          (params.has("saved") ? "saved" : topic ? "newest" : "syllabus"),
  };
  for (const [key, value] of Object.entries({
    unit_id: mode === "topic" && unit,
    topic_id: mode === "topic" && topic,
    paper_id: paper,
    marks: params.get("marks"),
    year: params.get("yr"),
    saved: params.get("saved"),
    search: params.get("q"),
  })) {
    if (value) query[key] = value;
  }
  const scope = [w.user?.id, w.activeCohortId, subject];
  const papers = useQuery({
    queryKey: ["bank-papers", ...scope],
    queryFn: () => api.publishedPapers(subject),
    enabled: Boolean(subject && mode === "paper"),
  });
  const outline = useQuery({
    queryKey: ["bank-outline", ...scope, paper],
    queryFn: () => api.paperOutline(paper, subject),
    enabled: Boolean(subject && paper),
  });
  const results = useQuery({
    queryKey: ["bank-reader", ...scope, query, page],
    queryFn: () =>
      api.browse({ ...query, offset: page * pageSize, limit: pageSize }),
    enabled: Boolean(subject && (mode !== "paper" || paper)),
  });
  const items = results.data?.items || [];
  const total = results.data?.total || 0;
  const active = items.find((item) => String(item.id) === current) || items[0];
  const topicName =
    w.topicRows?.find((t) => String(t.id) === String(active?.topic_id))?.name ||
    active?.topic_name;
  const frequency = w.frequency?.topics?.find(
    (t) => String(t.topic_id) === topic,
  );
  const interaction = useQuestionLab({ ...w, questions: items });
  const signature = JSON.stringify([scope, query]);
  const liveScope = useRef(signature);
  useEffect(() => {
    liveScope.current = signature;
    setPicked([]);
    startSet(null);
    setError("");
    return () => {
      liveScope.current = null;
    };
  }, [signature]);
  useEffect(() => {
    setInput(params.get("q") || "");
  }, [params]);
  useEffect(() => {
    setLang(false);
    if (current) readerHeading.current?.focus({ preventScroll: true });
    else if (returnFocus.current) {
      list.current
        ?.querySelector('[data-record="' + returnFocus.current + '"]')
        ?.focus({ preventScroll: true });
      if (window.matchMedia("(max-width:760px)").matches)
        window.scrollTo(0, previousScroll.current);
      returnFocus.current = null;
    }
  }, [current]);
  async function practise() {
    setWorking(true);
    setError("");
    try {
      const all = [];
      if (picked.length) all.push(...picked);
      else {
        let offset = 0;
        let expected;
        do {
          const batch = await api.browse({ ...query, offset, limit: 100 });
          if (liveScope.current !== signature) return;
          expected ??= batch.total;
          if (!batch.items.length || batch.total !== expected)
            throw new Error(
              "The question set changed. Refresh the results and try again.",
            );
          all.push(...batch.items);
          offset += batch.items.length;
        } while (offset < expected);
      }
      if (new Set(all.map((item) => item.id)).size !== all.length)
        throw new Error("Questions changed while loading. Retry practice.");
      startSet(all);
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  }
  async function saveQuestion(item) {
    if (Object.hasOwn(saving, item.id)) return;
    const wasSaved = w.bookmarks?.some(
      (b) => String(b.question_id) === String(item.id),
    );
    setSaving((state) => ({ ...state, [item.id]: !wasSaved }));
    try {
      const ok = await w.toggleBookmark(item);
      if (ok === false)
        throw new Error("Could not update this bookmark. Please retry.");
      await cache.invalidateQueries({ queryKey: ["bank-reader", ...scope] });
    } catch (problem) {
      setError(problem.message);
    } finally {
      setSaving((state) => {
        const next = { ...state };
        delete next[item.id];
        return next;
      });
    }
  }
  if (set)
    return (
      <Session
        workspace={w}
        questions={set}
        scope={paper ? "paper-" + paper : topic || "subject-" + subject}
        onExit={() => startSet(null)}
      />
    );
  return (
    <main className="qb-shell" aria-label="Question bank">
      <header className="qb-heading">
        <BookOpen size={26} />
        <div>
          <h1>Question bank</h1>
          <p>
            {selectedSubject?.name ||
              "Choose a subject to browse its questions and past papers."}
          </p>
        </div>
      </header>
      {!subject && <SubjectPicker workspace={w} />}
      <div className="qb-tools">
        {subject && <button type="button" onClick={() => w.setPage("papers", {
          subject_id: null, topic_id: null, unit: null, picker: "1", bank: null,
          pg: null, read: null, paper: null, q: null, yr: null, marks: null,
          sort: null, saved: null, view: null,
        })}><ArrowLeft size={16} /> Change subject</button>}
        {subject && (
          <div className="qb-tabs" aria-label="Browse questions">
            {["topic", "paper"].map((v) => (
              <button
                key={v}
                aria-pressed={v === mode}
                onClick={() => filter({ bank: v, paper: "", unit: "" })}
              >
                {v === "topic" ? (
                  <BookOpen size={16} />
                ) : (
                  <FileText size={16} />
                )}{" "}
                By {v}
              </button>
            ))}
          </div>
        )}
      </div>
      {w.catalogueError && (
        <p role="alert">
          {w.catalogueError.message || "Unable to load subjects."}{" "}
          <button onClick={w.retryCatalogue}>Retry</button>
        </p>
      )}
      {subject && mode === "paper" && (
        <div className="qb-paper-list">
          {papers.isLoading && <p role="status">Loading papers…</p>}
          {papers.isError && (
            <p role="alert">
              Could not load papers.{" "}
              <button onClick={() => papers.refetch()}>Retry</button>
            </p>
          )}
          {papers.data?.length === 0 && (
            <p>
              No reviewed papers are available for this subject yet. Individual
              questions are available under By topic.
            </p>
          )}
          {papers.data?.map((p) => (
            <button
              aria-pressed={String(p.id) === paper}
              key={p.id}
              onClick={() => filter({ paper: p.id })}
            >
              <FileText />
              <span>
                <strong>{p.title}</strong>
                <small>
                  {p.issuer} · {p.session} · {p.subject_code} · {p.paper_code}
                </small>
                <small>
                  {p.total_parts && p.reviewed === p.total_parts
                    ? p.mapped +
                      " of " +
                      p.total_parts +
                      " parts match your syllabus"
                    : p.reviewed +
                      " parts reviewed · " +
                      p.mapped +
                      " mapped to your syllabus"}
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
      {subject && (mode !== "paper" || paper) && (
        <>
          {paper && outline.data && (
            <details className="qb-filters">
              <summary>Printed order and syllabus coverage</summary>
              <ol>
                {outline.data.map((part) => (
                  <li key={part.reference}>
                    <strong>
                      {part.section} · {part.reference}
                    </strong>{" "}
                    {part.choice_group && " · OR group " + part.choice_group} ·{" "}
                    {part.available
                      ? "In your question bank"
                      : "Outside this selection"}
                  </li>
                ))}
              </ol>
            </details>
          )}
          <form
            className="qb-search"
            onSubmit={(e) => {
              e.preventDefault();
              filter({ q: input.trim() });
            }}
          >
            <Search size={18} />
            <input
              type="search"
              value={input}
              aria-label="Search questions"
              placeholder="Search wording, topic or paper code"
              onChange={(e) => setInput(e.target.value)}
            />
            <button>Search</button>
          </form>
          <div className="qb-active-filters">
            {[
              ["q", params.get("q")],
              ["yr", params.get("yr")],
              ["marks", params.has("marks") && params.get("marks") + " marks"],
              ["saved", params.has("saved") && "Saved only"],
            ]
              .filter(([, v]) => v)
              .map(([key, label]) => (
                <button
                  key={key}
                  aria-label={"Remove filter " + label}
                  onClick={() =>
                    filter({
                      [key]: "",
                      ...(key === "saved" ? { sort: "" } : {}),
                    })
                  }
                >
                  {label} ×
                </button>
              ))}
          </div>
          <details className="qb-filters">
            <summary>
              <SlidersHorizontal size={16} /> Filters and order
            </summary>
            <div className="qb-tools">
              {mode === "topic" && (
                <>
                  <label>
                    Collection
                    <select
                      value={category}
                      onChange={(e) => w.setPaperCategory(e.target.value)}
                    >
                      <option value="pyq">Official papers</option>
                      <option value="practice">College practice</option>
                    </select>
                  </label>
                  <label>
                    Unit
                    <select
                      value={unit}
                      onChange={(e) =>
                        w.setPage("papers", {
                          subject_id: subject,
                          unit: e.target.value,
                          topic_id: null,
                          read: null,
                          pg: null,
                        })
                      }
                    >
                      <option value="">All units</option>
                      {w.syllabus?.units?.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.number} · {u.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Topic
                    <select
                      value={topic}
                      onChange={(e) =>
                        w.setPage("papers", {
                          subject_id: subject,
                          topic_id: e.target.value,
                          read: null,
                          pg: null,
                        })
                      }
                    >
                      <option value="">All topics</option>
                      {(w.syllabus?.units || [])
                        .filter((u) => !unit || String(u.id) === unit)
                        .flatMap((u) => u.topics || [])
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Sort
                    <select
                      value={query.order}
                      onChange={(e) => filter({ sort: e.target.value })}
                    >
                      {Object.entries({
                        syllabus: "Syllabus order",
                        newest: "Newest paper",
                        oldest: "Oldest paper",
                        marks: "Highest marks",
                        ...(params.has("saved")
                          ? { saved: "Recently saved" }
                          : {}),
                      }).map(([v, l]) => (
                        <option value={v} key={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label>
                Marks
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={params.get("marks") || ""}
                  onChange={(e) => filter({ marks: e.target.value })}
                />
              </label>
              <label>
                Year
                <input
                  type="number"
                  value={params.get("yr") || ""}
                  onChange={(e) => filter({ yr: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={params.has("saved")}
                  onChange={(e) =>
                    filter({ saved: e.target.checked ? "true" : "", sort: "" })
                  }
                />{" "}
                Saved only
              </label>
            </div>
          </details>
          {mode === "topic" && topic && frequency?.frequency_available && (
            <details className="qb-frequency">
              <summary>
                Appeared in {frequency.papers_with_topic} of{" "}
                {w.frequency.total_papers} verified papers
              </summary>
              <p>
                Based on verified questions from {w.frequency.window_start}–
                {w.frequency.window_end}.
              </p>
            </details>
          )}
          <div className="qb-toolbar">
            <strong aria-live="polite">
              {results.isLoading
                ? "Loading questions…"
                : results.isError
                  ? "Questions unavailable"
                  : total + " questions"}
            </strong>
            {topic && (
              <button onClick={() => update({ view: "topic-practice" })}>
                Topic practice history
              </button>
            )}
            {total > 0 && (
              <button
                className="qb-primary"
                disabled={working}
                onClick={practise}
              >
                {working
                  ? "Preparing…"
                  : picked.length
                    ? "Practise selected (" + picked.length + ")"
                    : "Practise these questions"}
              </button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {results.isError && (
            <p role="alert">
              {results.error.message}{" "}
              <button onClick={() => results.refetch()}>Retry</button>
            </p>
          )}
          {results.isSuccess && !items.length && (
            <div className="qb-empty">
              <h2>{total ? "End of results" : "No matching questions"}</h2>
              <button
                onClick={() =>
                  filter({
                    marks: "",
                    yr: "",
                    q: "",
                    saved: "",
                    sort: "",
                    unit: "",
                  })
                }
              >
                Clear search and filters
              </button>
            </div>
          )}
          {!!items.length && (
            <div className="qb-spread" data-reading={Boolean(current)}>
              <div className="qb-index" ref={list}>
                {items.map((item) => (
                  <div
                    className="qb-index-row"
                    data-active={item.id === active?.id}
                    key={item.id}
                  >
                    <input
                      type="checkbox"
                      aria-label={
                        "Select Q" + item.question_no + " for practice"
                      }
                      checked={picked.some((q) => q.id === item.id)}
                      onChange={(e) =>
                        setPicked(
                          e.target.checked
                            ? [...picked, item]
                            : picked.filter((q) => q.id !== item.id),
                        )
                      }
                    />
                    <button
                      data-record={item.id}
                      aria-current={item.id === active?.id ? "true" : undefined}
                      onClick={() => {
                        previousScroll.current = window.scrollY;
                        returnFocus.current = item.id;
                        update({ read: item.id }, Boolean(current));
                      }}
                    >
                      <small>
                        {item.exam_year} ·{" "}
                        {item.paper_code && item.paper_code + " · "}Q
                        {item.question_no} · {item.marks} marks
                      </small>
                      <span>{item.question_text}</span>
                    </button>
                  </div>
                ))}
                <nav className="qb-pager" aria-label="Results pages">
                  <button
                    disabled={!page}
                    onClick={() => filter({ pg: page - 1 })}
                  >
                    <ArrowLeft size={15} /> Previous
                  </button>
                  <span>
                    {page + 1} / {Math.ceil(total / pageSize)}
                  </span>
                  <button
                    disabled={(page + 1) * pageSize >= total}
                    onClick={() => filter({ pg: page + 1 })}
                  >
                    Next <ArrowRight size={15} />
                  </button>
                </nav>
              </div>
              {active && (
                <article className="qb-reader" key={active.id}>
                  <button
                    className="qb-mobile-back"
                    onClick={() => update({ read: "" }, true)}
                  >
                    <ArrowLeft size={16} /> Results
                  </button>
                  <small>
                    {[
                      active.section,
                      active.choice_group && "OR group " + active.choice_group,
                      topicName,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  <h2 tabIndex={-1} ref={readerHeading}>
                    Question {active.question_no}
                  </h2>
                  {active.translation && (
                    <button onClick={() => setLang(!lang)}>
                      {lang ? "English" : "हिन्दी"}
                    </button>
                  )}
                  <QuestionEntry
                    item={
                      lang
                        ? { ...active, question_text: active.translation }
                        : active
                    }
                    index={items.indexOf(active) + page * pageSize}
                    saved={
                      saving[active.id] ??
                      w.bookmarks?.some(
                        (b) => String(b.question_id) === String(active.id),
                      )
                    }
                    {...interaction}
                    busyBookmarks={
                      Object.hasOwn(saving, active.id)
                        ? { [active.id]: true }
                        : {}
                    }
                    toggleSavedQuestion={saveQuestion}
                    answer={interaction.answers[active.id]}
                  />
                  <button
                    onClick={() =>
                      w.setPage("subjects", {
                        subject_id: subject,
                        topic_id: active.topic_id,
                      })
                    }
                  >
                    Open syllabus topic <ArrowRight size={14} />
                  </button>
                </article>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
