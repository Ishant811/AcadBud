import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import { locationForPage } from "../../app/routes.js";

import { memoryKey, preference } from "./questionBankPosition.js";

const normalize = (value) => String(value ?? "").trim().toLowerCase();
const quantity = (n, noun) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export default function SubjectPicker({ workspace: w }) {
  const [text, setText] = useState("");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const subjects = w.subjects || [];
  const ids = subjects.map(s => s.id);
  const fallback = !w.versionedSyllabus;
  const key = memoryKey(w);
  const index = useQuery({
    queryKey: ["bank-picker", key, ids, fallback],
    queryFn: () => w.questionBankApi.picker(ids, fallback),
    enabled: ids.length > 0,
  });
  const term = normalize(text);
  const counts = new Map(index.data?.counts.map(c => [String(c.subject_id), c]));
  const courses = subjects.map(s => {
    const topics = Array.isArray(s.units)
      ? s.units.flatMap(u => (u.topics || []).map(t => ({ ...t, unit_id: u.id, unit_number: u.number, unit_title: u.title })))
      : (index.data?.topics || []).filter(t => String(t.subject_id) === String(s.id));
    return { ...s, topics, count: counts.get(String(s.id)) || (index.data ? { questions: 0, papers: 0 } : null) };
  });
  const stored = key ? preference(key) : {};
  function unitFor(s) {
    const id = stored.units?.[s.id];
    const valid = s.units?.some(u => String(u.id) === String(id)) ||
      s.topics.some(t => String(t.unit_id) === String(id));
    return valid ? id : null;
  }
  const last = courses.find(s => String(s.id) === String(stored.subject));
  const resume = last?.id;
  const resumeUnit = last && unitFor(last);
  const ready = !w.catalogueLoading && !w.catalogueError &&
    (!last || !stored.units?.[last.id] || Array.isArray(last.units) || index.isFetched);
  useEffect(() => {
    if (params.has("picker") || !ready || !subjects.length) return;
    navigate(locationForPage("papers", params.toString(), resume
      ? { subject_id: resume, unit: resumeUnit }
      : { picker: "1" }), { replace: true });
  }, [params, ready, subjects.length, resume, resumeUnit, navigate]);
  function open(s, t) {
    w.setPage("papers", { picker: null, subject_id: s.id, topic_id: t?.id || null,
      unit: t?.unit_id || unitFor(s), bank: null, paper: null, read: null, pg: null,
      yr: null, marks: null, sort: null, saved: null, view: null, q: null });
  }
  function row(s, t) {
    return <li key={t ? `${s.id}-${t.id}` : s.id}><button type="button" className="qb-picker-row" onClick={() => open(s, t)}>
      <span><strong>{t ? t.name : s.name}</strong><small>{t ? `${s.name} › Unit ${t.unit_number} · ${t.unit_title}` : s.code}</small></span>
      {!t && s.count && <small>{quantity(s.count.questions, "question")} · {quantity(s.count.papers, "paper")}</small>}
      <ArrowRight size={16} aria-hidden="true" />
    </button></li>;
  }
  const matches = courses.filter(s => normalize(s.code).includes(term) || normalize(s.name).includes(term));
  if (term) matches.sort((a,b) => Number(normalize(b.code) === term) - Number(normalize(a.code) === term));
  const topicRows = term ? courses.flatMap(s => s.topics.filter(t =>
    normalize(t.name).includes(term) || normalize(t.code).includes(term)).map(t => row(s,t))) : [];
  const available = term ? matches : courses.filter(s => s.count?.questions !== 0);
  const empty = term ? [] : courses.filter(s => s.count?.questions === 0);
  return <section className="qb-picker" aria-label="Your subjects">
    <label className="qb-picker-search"><Search size={18} aria-hidden="true" />
      <input type="search" aria-label="Find a subject or topic" placeholder="Find a subject or topic" value={text} onChange={e => setText(e.target.value)} />
      {text && <button type="button" onClick={() => setText("")}>Clear</button>}
    </label>
    {(w.catalogueLoading || index.isLoading) && <p role="status">Loading question bank…</p>}
    {index.isError && <p role="alert">Couldn’t load the question bank index. <button onClick={() => index.refetch()}>Retry</button></p>}
    {available.length > 0 && <><h2>{term ? "Subjects" : "Your subjects"}</h2><ul>{available.map(s => row(s))}</ul></>}
    {topicRows.length > 0 && <><h2>Topics</h2><ul>{topicRows}</ul></>}
    {empty.length > 0 && <details><summary>No questions yet ({empty.length})</summary><ul>{empty.map(s => row(s))}</ul></details>}
    {!w.catalogueLoading && !w.catalogueError && !subjects.length && <p>No subjects are available in your current syllabus.</p>}
    {term && index.isSuccess && !matches.length && !topicRows.length && <p role="status">No subjects or topics match “{text.trim()}”.</p>}
  </section>;
}
