import { useMemo, useState } from "react";
import { Bookmark, Search, SlidersHorizontal, X } from "lucide-react";
import { EmptyState } from "@/components/shared/Primitives.jsx";

export function BookmarksPage({ bookmarks, onRemove }) {
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("all");
  const [sort, setSort] = useState("subject");
  const subjects = useMemo(
    () => [...new Set(bookmarks.map((item) => item.subject_name).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [bookmarks],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return bookmarks
      .filter((item) => subject === "all" || item.subject_name === subject)
      .filter((item) => !needle || `${item.question_text || ""} ${item.topic_name || ""} ${item.subject_name || ""} ${item.exam_year || ""} ${item.exam_type || ""}`.toLocaleLowerCase().includes(needle))
      .sort((a, b) => {
        if (sort === "newest") return String(b.created_at || b.id).localeCompare(String(a.created_at || a.id));
        if (sort === "subject") return String(a.subject_name || "").localeCompare(String(b.subject_name || "")) || String(a.topic_name || "").localeCompare(String(b.topic_name || ""));
        return String(a.topic_name || "").localeCompare(String(b.topic_name || ""));
      });
  }, [bookmarks, query, subject, sort]);

  return (
    <div className="page-stack bookmarks-page study-nook-workspace nook-page-rebuild" data-workspace="bookmarks">
      <header className="workspace-intro bookmarks-intro">
        <div className="workspace-intro-copy">
          <span className="eyebrow">YOUR LIBRARY / SAVED QUESTIONS</span>
          <h2>Your revision shelf<span className="heading-period">.</span></h2>
          <p>A personal collection of questions worth coming back to.</p>
        </div>
        <div className="workspace-intro-mark" aria-hidden="true"><Bookmark size={25} strokeWidth={1.7} /></div>
      </header>

      <section className="library-overview" aria-label="Bookmark summary">
        <div className="library-count"><span>Saved for later</span><strong>{bookmarks.length}</strong><small>questions in your shelf</small></div>
        <div className="library-overview-note"><span className="library-note-mark"><SlidersHorizontal size={17} /></span><div><b>Make revision intentional</b><p>Filter by subject or search for a topic to find the next question to practise.</p></div></div>
      </section>

      <section className="library-browser" aria-label="Saved questions">
        <div className="library-toolbar">
          <label className="library-search"><Search size={17} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search questions, topics, subjects…" aria-label="Search saved questions" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={15} /></button>}</label>
          <div className="library-controls">
            <label><span>Subject</span><select value={subject} onChange={(event) => setSubject(event.target.value)}><option value="all">All subjects</option>{subjects.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
            <label><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="subject">Subject</option><option value="topic">Topic</option><option value="newest">Recently saved</option></select></label>
          </div>
        </div>
        <div className="library-results-line"><span>{visible.length} {visible.length === 1 ? "question" : "questions"}</span>{(query || subject !== "all") && <button type="button" onClick={() => { setQuery(""); setSubject("all"); }}>Clear filters</button>}</div>
        {visible.length ? <div className="bookmark-grid">{visible.map((item, index) => <article className="bookmark-item" key={item.id}>
          <div className="bookmark-item-top"><span className="bookmark-index">{String(index + 1).padStart(2, "0")}</span><div className="bookmark-tags">{item.subject_name && <span className="bookmark-tag subject-tag">{item.subject_name}</span>}{item.exam_year && <span className="bookmark-tag">{item.exam_year}</span>}{item.exam_type && <span className="bookmark-tag">{item.exam_type}</span>}</div><button type="button" className="bookmark-remove" onClick={() => onRemove(item)} aria-label={`Remove bookmark: ${String(item.question_text || "question").slice(0, 70)}`} title="Remove bookmark"><Bookmark size={17} fill="currentColor" /></button></div>
          <p className="bookmark-question">{item.question_text}</p>
          <div className="bookmark-item-footer"><span>{item.topic_name || "Topic not specified"}</span><button type="button" className="bookmark-remove-text" onClick={() => onRemove(item)}>Remove from shelf</button></div>
        </article>)}</div> : <div className="bookmark-empty">{bookmarks.length ? <EmptyState title="No saved questions match" text="Try a different search or remove a subject filter." action="Clear filters" onAction={() => { setQuery(""); setSubject("all"); }} /> : <EmptyState title="Your revision shelf is empty" text="Save questions from the PYQs workspace and they’ll be collected here for revision." />}</div>}
      </section>
    </div>
  );
}
