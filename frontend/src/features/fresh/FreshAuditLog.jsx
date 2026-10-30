import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ChevronLeft, ChevronRight, Filter, RefreshCw, Search, ShieldCheck } from "lucide-react";

const PAGE_SIZE = 25;
const EMPTY_FILTERS = { q: "", action: "", resource_type: "", actor_user_id: "", college_id: "", from_date: "", to_date: "" };

function dateLabel(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}
function actionLabel(value) {
  return String(value || "unknown action").replace(/[._-]+/g, " ").replace(/\b\w/g, (match) => match.toUpperCase());
}
function eventSummary(event) {
  const resource = [event.resource_type, event.resource_id ? `#${event.resource_id}` : ""].filter(Boolean).join(" ");
  return resource || "General operation";
}

export default function FreshAuditLog({ adminApi, colleges = [], collegeId = null, collegeName = "", scoped = false }) {
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState({});
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState({ items: [], total: 0, limit: PAGE_SIZE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const requestVersion = useRef(0);

  const load = useCallback(async () => {
    if (scoped && !collegeId) {
      setPage({ items: [], total: 0, limit: PAGE_SIZE, offset: 0 });
      setLoading(false);
      setError("Choose a college grant to review its activity.");
      return;
    }
    const request = ++requestVersion.current;
    setLoading(true);
    setError("");
    try {
      const params = { ...filters, limit: PAGE_SIZE, offset };
      const result = scoped
        ? await adminApi.listCollegeAuditEvents(collegeId, params)
        : await adminApi.listAuditEvents(params);
      if (request !== requestVersion.current) return;
      setPage({ items: Array.isArray(result?.items) ? result.items : [], total: Number(result?.total) || 0, limit: Number(result?.limit) || PAGE_SIZE, offset: Number(result?.offset) || 0 });
    } catch (cause) {
      if (request !== requestVersion.current) return;
      setError(cause?.message || "Audit activity could not be loaded.");
      setPage((current) => ({ ...current, items: [] }));
    } finally {
      if (request === requestVersion.current) setLoading(false);
    }
  }, [adminApi, collegeId, filters, offset, refreshKey, scoped]);

  useEffect(() => {
    void load();
    return () => { requestVersion.current += 1; };
  }, [load]);

  function applyFilters(event) {
    event.preventDefault();
    if (draft.from_date && draft.to_date && draft.to_date < draft.from_date) {
      setError("The end date must be on or after the start date.");
      return;
    }
    const clean = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value && !(scoped && key === "college_id")));
    setOffset(0);
    setFilters(clean);
  }
  function resetFilters() {
    setDraft(EMPTY_FILTERS);
    setOffset(0);
    setFilters({});
    setError("");
  }
  const first = page.total ? page.offset + 1 : 0;
  const last = Math.min(page.offset + page.items.length, page.total);
  const previous = () => setOffset((value) => Math.max(0, value - PAGE_SIZE));
  const next = () => setOffset((value) => value + PAGE_SIZE);

  return <div className="fresh-audit-log" data-audit-scope={scoped ? "college" : "platform"}>
    <section className="fresh-surface fresh-audit-intro">
      <div className="fresh-audit-intro-mark"><Activity size={20} /></div>
      <div className="fresh-audit-intro-copy"><span className="fresh-overline">SECURITY / ACCOUNTABILITY</span><h2>{scoped ? `${collegeName || "College"} activity` : "Audit & activity"}</h2><p>{scoped ? "Administrative events for this college only. Other colleges and platform-wide events are excluded by the server." : "A searchable, read-only history of administrative and academic changes. Sensitive credential-like values are redacted."}</p></div>
      <button className="fresh-action fresh-action-outline" type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}><RefreshCw size={14} /> {loading ? "Refreshing…" : "Refresh"}</button>
    </section>

    <section className="fresh-surface fresh-audit-filter-panel">
      <div className="fresh-section-title"><div><span className="fresh-overline">NARROW THE HISTORY</span><h3>Filters</h3></div><Filter size={18} /></div>
      <form className="fresh-audit-filters" onSubmit={applyFilters}>
        <label className="fresh-field fresh-audit-filter-search"><span>Search events</span><div className="fresh-search"><Search size={15} /><input value={draft.q} onChange={(event) => setDraft((state) => ({ ...state, q: event.target.value }))} placeholder="Actor, resource, event or college" /></div></label>
        <label className="fresh-field"><span>Action contains</span><input value={draft.action} onChange={(event) => setDraft((state) => ({ ...state, action: event.target.value }))} placeholder="e.g. syllabus.published" /></label>
        <label className="fresh-field"><span>Resource type</span><input value={draft.resource_type} onChange={(event) => setDraft((state) => ({ ...state, resource_type: event.target.value }))} placeholder="e.g. question" /></label>
        <label className="fresh-field"><span>Actor user ID</span><input type="number" min="1" value={draft.actor_user_id} onChange={(event) => setDraft((state) => ({ ...state, actor_user_id: event.target.value }))} placeholder="Any actor" /></label>
        {!scoped && <label className="fresh-field"><span>Institution</span><select value={draft.college_id} onChange={(event) => setDraft((state) => ({ ...state, college_id: event.target.value }))}><option value="">All institutions</option>{colleges.map((college) => <option key={college.id} value={college.id}>{college.name}</option>)}</select></label>}
        <label className="fresh-field"><span>From date</span><input type="date" value={draft.from_date} onChange={(event) => setDraft((state) => ({ ...state, from_date: event.target.value }))} /></label>
        <label className="fresh-field"><span>To date</span><input type="date" value={draft.to_date} onChange={(event) => setDraft((state) => ({ ...state, to_date: event.target.value }))} /></label>
        <div className="fresh-audit-filter-actions"><button className="fresh-action fresh-action-solid" type="submit" disabled={loading}><Search size={14} /> Apply filters</button><button className="fresh-action fresh-action-outline" type="button" onClick={resetFilters} disabled={loading}>Clear</button></div>
      </form>
    </section>

    <section className="fresh-surface fresh-audit-results">
      <div className="fresh-section-title"><div><span className="fresh-overline">READ-ONLY EVENT HISTORY</span><h3>Recorded activity</h3><p>{loading ? "Loading audit events…" : error ? "Latest event query failed" : page.total ? `Showing ${first}–${last} of ${page.total} events` : "No events match this view"}</p></div><span className="fresh-audit-count"><ShieldCheck size={16} /> {loading ? "Loading" : error ? "Unavailable" : `${page.total} events`}</span></div>
      {error && <div className="fresh-empty is-unavailable fresh-audit-error" role="alert"><div><h3>Audit history unavailable</h3><p>{error}</p><button className="fresh-action fresh-action-outline" type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}><RefreshCw size={14} /> Retry</button></div></div>}
      {loading && <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /><span /></div><p>Loading authorized event history…</p></div>}
      {!loading && !error && page.items.length === 0 && <div className="fresh-admin-empty"><h3>No matching audit events</h3><p>Try widening the date range or clearing some filters. A genuinely empty result is different from a failed request.</p></div>}
      {!loading && !error && page.items.length > 0 && <div className="fresh-audit-event-list">{page.items.map((event) => <article className="fresh-audit-event" key={event.id}>
        <div className="fresh-audit-event-time">{dateLabel(event.created_at)}<small>Event #{event.id}</small></div>
        <div className="fresh-audit-event-main"><div className="fresh-audit-event-heading"><b>{actionLabel(event.action)}</b><code>{event.action}</code></div><p>{eventSummary(event)}</p><div className="fresh-audit-event-meta"><span>{event.actor_email || (event.actor_user_id ? `User #${event.actor_user_id}` : "System / unknown actor")}</span>{event.college_name && <span>{event.college_name}</span>}{event.college_id && <span>College #{event.college_id}</span>}</div>{event.event_data && <details className="fresh-audit-details"><summary>Event details</summary><pre>{JSON.stringify(event.event_data, null, 2)}</pre></details>}</div>
      </article>)}</div>}
      {!loading && !error && page.total > PAGE_SIZE && <div className="fresh-audit-pagination"><span>{first}–{last} of {page.total}</span><div><button className="fresh-action fresh-action-outline" type="button" onClick={previous} disabled={offset === 0 || loading}><ChevronLeft size={15} /> Previous</button><button className="fresh-action fresh-action-outline" type="button" onClick={next} disabled={last >= page.total || loading}>Next <ChevronRight size={15} /></button></div></div>}
    </section>
  </div>;
}
