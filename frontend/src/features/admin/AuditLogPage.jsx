import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { WorkspaceSelect, WorkspaceDateField } from "@/components/ui/WorkspaceControls.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ChevronLeft, ChevronRight, Copy, Download, Filter, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { AUDIT_CATEGORIES, auditLabel, auditValue, auditDate, auditFacts, auditChanges, auditTranscript, auditPageTranscript } from "@/lib/auditPresentation.js";

const PAGE_SIZE = 25;
const EMPTY_FILTERS = { q: "", category: "", action: "", resource_type: "", actor_user_id: "", college_id: "", from_date: "", to_date: "" };
const EMPTY_PAGE = { items: [], total: 0, offset: 0, filter_options: {}, scope: null };

function dateLabel(value) {
  const date = auditDate(value);
  return date ? date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Time not recorded";
}
function dayLabel(value) {
  const date = auditDate(value);
  return date ? date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "Date not recorded";
}

export function AuditEntry({ event, onCopy }) {
  const changes = auditChanges(event);
  const facts = auditFacts(event);
  const category = AUDIT_CATEGORIES.find(([key]) => key === event.category)?.[1] || "Other administration";
  return <article className="fresh-audit-event">
    <div className="fresh-audit-event-time"><time dateTime={auditDate(event.created_at)?.toISOString()}>{dateLabel(event.created_at)}</time><small>Event #{event.id}</small></div>
    <div className="fresh-audit-event-main">
      <div className="fresh-audit-event-heading"><h4>{event.title || auditLabel(event.action)}</h4><span className={`fresh-audit-category is-${event.category || "other"}`}>{category}</span></div>
      <p className="fresh-audit-target">{event.target_label || `${auditLabel(event.resource_type)}${event.resource_id ? ` #${event.resource_id}` : ""}`}</p>
      <div className="fresh-audit-event-meta"><span>By <strong>{event.actor_label || event.actor_email || "Actor not recorded"}</strong></span><span>{event.college_name || (event.college_id ? `College #${event.college_id}` : "Platform / unscoped")}</span></div>
      {changes.length > 0 && <p className="fresh-audit-change-preview">{changes.length} recorded field {changes.length === 1 ? "change" : "changes"}: {changes.slice(0, 3).map((item) => auditLabel(item.field)).join(", ")}{changes.length > 3 ? ` +${changes.length - 3} more` : ""}</p>}
      <details className="fresh-audit-details">
        <summary>View activity record <span>{changes.length ? "Changes and context" : "Context and reference"}</span></summary>
        <div className="fresh-audit-detail-body">
          <div className="fresh-audit-detail-title"><h5>What changed</h5><button type="button" className="fresh-action fresh-action-outline" onClick={() => onCopy(event)} aria-label={`Copy transcript for event ${event.id}`}><Copy size={13} /> Copy transcript</button></div>
          {changes.length ? <div className="fresh-audit-changes">{changes.map((change) => <div className="fresh-audit-change" key={change.field}><strong>{auditLabel(change.field)}</strong>{change.values_recorded === true ? <div><span className="fresh-audit-before"><small>Before</small>{auditValue(change.before)}</span><span className="fresh-audit-after"><small>After</small>{auditValue(change.after)}</span></div> : <p>Content changed. Its contents are not retained in the audit trail.</p>}</div>)}</div> : <p className="fresh-audit-evidence-note">No field comparison was recorded for this event. The context below is the available evidence.</p>}
          {facts.length > 0 && <><h5>Recorded context</h5><dl className="fresh-audit-facts">{facts.map((fact, index) => <div key={`${fact.label}-${index}`}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl></>}
          <h5>Record reference</h5><dl className="fresh-audit-facts"><div><dt>Action reference</dt><dd>{event.action}</dd></div><div><dt>Resource reference</dt><dd>{auditLabel(event.resource_type)}{event.resource_id ? ` #${event.resource_id}` : " / no ID recorded"}</dd></div>{event.actor_user_id && <div><dt>Actor user ID</dt><dd>{event.actor_user_id}</dd></div>}<div><dt>Time in UTC</dt><dd>{auditDate(event.created_at)?.toISOString() || "Not recorded"}</dd></div></dl>
          <p className="fresh-audit-evidence-note">{event.record_version ? "Uses recorded identity and resource context where available. Only explicitly captured changes appear above." : "Earlier record: names may reflect current records. Missing names and changes cannot be reconstructed."}</p>
        </div>
      </details>
    </div>
  </article>;
}

export default function AuditLogPage({ adminApi, colleges = [], collegeId = null, collegeName = "", scoped = false }) {
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState({});
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const requestVersion = useRef(0);
  const scope = scoped ? `college:${collegeId}` : "platform";
  const queryKey = `${scope}:${offset}:${JSON.stringify(filters)}`;
  const scopeLabel = scoped ? collegeName || `College #${collegeId}` : "All authorized platform activity";
  const ready = !loading && !error && page.scope === scope && page.queryKey === queryKey;

  const load = useCallback(async () => {
    const request = ++requestVersion.current;
    setNotice("");
    if (scoped && !collegeId) {
      setPage(EMPTY_PAGE);
      setLoading(false);
      setError("Choose a college grant to review its activity.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const params = { ...filters, limit: PAGE_SIZE, offset };
      const result = scoped ? await adminApi.listCollegeAuditEvents(collegeId, params) : await adminApi.listAuditEvents(params);
      if (request !== requestVersion.current) return;
      const total = Number(result?.total) || 0;
      if (offset > 0 && offset >= total) {
        setOffset(total ? Math.floor((total - 1) / PAGE_SIZE) * PAGE_SIZE : 0);
        return;
      }
      setPage({ items: Array.isArray(result?.items) ? result.items : [], total, offset: Number(result?.offset) || 0, filter_options: result?.filter_options || {}, scope, queryKey });
    } catch (cause) {
      if (request !== requestVersion.current) return;
      setError(cause?.message || "Audit activity could not be loaded.");
      setPage(EMPTY_PAGE);
    } finally {
      if (request === requestVersion.current) setLoading(false);
    }
  }, [adminApi, collegeId, filters, offset, refreshKey, scoped, scope, queryKey]);

  useEffect(() => { void load(); return () => { requestVersion.current += 1; }; }, [load]);

  function applyFilters(event) {
    event.preventDefault();
    if (draft.from_date && draft.to_date && draft.to_date < draft.from_date) {
      setValidation("The end date must be on or after the start date.");
      return;
    }
    setValidation("");
    setOffset(0);
    setFilters(Object.fromEntries(Object.entries(draft).filter(([key, value]) => value && !(scoped && key === "college_id"))));
  }
  function resetFilters() {
    setDraft(EMPTY_FILTERS); setOffset(0); setFilters({}); setValidation("");
  }
  function update(key, value) {
    setDraft((state) => ({ ...state, [key]: value }));
    setValidation("");
  }
  async function copyEvent(event) {
    setNotice("");
    try { await navigator.clipboard.writeText(auditTranscript(event)); setNotice(`Event #${event.id} transcript copied.`); }
    catch { setNotice("Clipboard access is unavailable. Use Download this page to save the readable transcript."); }
  }
  function downloadPage() {
    if (!ready || !page.items.length) return;
    const text = auditPageTranscript(page.items, { scope: scopeLabel, total: page.total, first, last, filters });
    let url;
    let link;
    try {
      url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
      link = document.createElement("a"); link.href = url; link.download = `acadbud-audit-${scoped ? `college-${collegeId}` : "platform"}-${page.offset + 1}.txt`;
      document.body.appendChild(link); link.click(); setNotice(`Downloaded events ${first}–${last}. Other pages are not included.`);
    } catch { setNotice("The transcript could not be downloaded. Try copying an individual activity record."); }
    finally { link?.remove(); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  const first = page.total ? page.offset + 1 : 0;
  const last = Math.min(page.offset + page.items.length, page.total);
  const actions = page.scope === scope ? page.filter_options.actions || [] : [];
  const resources = page.scope === scope ? page.filter_options.resources || [] : [];
  const groups = [];
  for (const event of ready ? page.items : []) {
    const day = dayLabel(event.created_at);
    if (groups.at(-1)?.day !== day) groups.push({ day, events: [] });
    groups.at(-1).events.push(event);
  }
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return <div className="fresh-audit-log" data-audit-scope={scoped ? "college" : "platform"}>
    <section className="fresh-surface fresh-audit-intro">
      <div className="fresh-audit-intro-mark"><Activity size={20} /></div>
      <div className="fresh-audit-intro-copy"><span className="fresh-overline">ADMINISTRATION / ACTIVITY HISTORY</span><h2>{scoped ? `${collegeName || "College"} activity` : "Audit & activity"}</h2><p>See who changed content, managed access or updated the curriculum. Open a record for captured changes and a readable transcript.</p><span className="fresh-audit-scope"><ShieldCheck size={13} /> {scopeLabel}</span></div>
      <button className="fresh-action fresh-action-outline" type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}><RefreshCw size={14} /> {loading ? "Refreshing…" : "Refresh"}</button>
    </section>
    <section className="fresh-surface fresh-audit-filter-panel">
      <div className="fresh-section-title"><div><span className="fresh-overline">FIND AN ACTION</span><h3>Search the history</h3></div><Filter size={18} /></div>
      <form className="fresh-audit-filters" onSubmit={applyFilters}>
        <label className="fresh-field fresh-audit-filter-search"><span>Search events</span><div className="fresh-search"><Search size={15} /><input maxLength={160} value={draft.q} onChange={(event) => update("q", event.target.value)} placeholder="Person, saved resource name or reference" /></div></label>
        <label className="fresh-field"><span>Activity category</span><WorkspaceSelect aria-label="Activity category" value={draft.category} onChange={(event) => update("category", event.target.value)}>{AUDIT_CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</WorkspaceSelect></label>
        <label className="fresh-field"><span>Action</span><WorkspaceSelect aria-label="Action" value={draft.action} onChange={(event) => update("action", event.target.value)}><option value="">All recorded actions</option>{actions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</WorkspaceSelect></label>
        <label className="fresh-field"><span>Resource type</span><WorkspaceSelect aria-label="Resource type" value={draft.resource_type} onChange={(event) => update("resource_type", event.target.value)}><option value="">All resource types</option>{resources.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</WorkspaceSelect></label>
        {!scoped && <label className="fresh-field"><span>Institution</span><WorkspaceSelect aria-label="Institution" value={draft.college_id} onChange={(event) => update("college_id", event.target.value)}><option value="">All institutions and platform</option>{colleges.map((college) => <option key={college.id} value={college.id}>{college.name}</option>)}</WorkspaceSelect></label>}
        <label className="fresh-field"><span>From date (UTC)</span><WorkspaceDateField aria-label="From date" type="date" value={draft.from_date} onChange={(event) => update("from_date", event.target.value)} /></label>
        <label className="fresh-field"><span>To date (UTC)</span><WorkspaceDateField aria-label="To date" type="date" value={draft.to_date} onChange={(event) => update("to_date", event.target.value)} /></label>
        <label className="fresh-field"><span>Actor user ID (optional)</span><input type="number" min="1" step="1" value={draft.actor_user_id} onChange={(event) => update("actor_user_id", event.target.value)} placeholder="Or search by name above" /></label>
        <div className="fresh-audit-filter-actions"><button className="fresh-action fresh-action-solid" type="submit" disabled={loading}><Search size={14} /> Apply filters</button><button className="fresh-action fresh-action-outline" type="button" onClick={resetFilters} disabled={loading}>Clear</button></div>
        {validation && <p className="fresh-audit-validation" role="alert">{validation}</p>}
      </form>
    </section>
    <section className="fresh-surface fresh-audit-results" aria-busy={loading}>
      <div className="fresh-section-title"><div><span className="fresh-overline">RECORDED ACTIONS</span><h3>Activity timeline</h3><p>{loading ? "Loading audit events…" : error ? "History could not be loaded" : ready && page.total ? `Showing ${first}–${last} of ${page.total} events` : "No events match this view"}</p><p className="fresh-audit-timezone">Times shown in {timeZone}. Date filters use UTC.</p></div><button type="button" className="fresh-action fresh-action-outline" disabled={!ready || !page.items.length} onClick={downloadPage}><Download size={14} /> Download this page</button></div>
      <p className="fresh-audit-notice" role="status" aria-live="polite">{notice}</p>
      {error && <div className="fresh-empty is-unavailable fresh-audit-error" role="alert"><div><h3>Audit history unavailable</h3><p>{error}</p><button className="fresh-action fresh-action-outline" type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}><RefreshCw size={14} /> Retry</button></div></div>}
      {(loading || (!error && !ready)) && <WorkspaceLoading variant="table" label="Loading authorized event history" />}
      {ready && page.items.length === 0 && <div className="fresh-admin-empty"><h3>No matching audit events</h3><p>{Object.keys(filters).length ? "Widen the date range or clear the filters to see more activity." : "Recorded administrative actions will appear here as they happen. Earlier actions without audit records cannot be recovered."}</p>{Object.keys(filters).length > 0 && <button type="button" className="fresh-action fresh-action-outline" onClick={resetFilters}>Clear filters</button>}</div>}
      {groups.map((group) => <section className="fresh-audit-day" key={group.day}><h3>{group.day}</h3>{group.events.map((event) => <AuditEntry key={event.id} event={event} onCopy={copyEvent} />)}</section>)}
      {ready && page.total > PAGE_SIZE && <nav className="fresh-audit-pagination" aria-label="Audit history pages"><span>{first}–{last} of {page.total}</span><div><button className="fresh-action fresh-action-outline" type="button" onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))} disabled={offset === 0}><ChevronLeft size={15} /> Previous</button><button className="fresh-action fresh-action-outline" type="button" onClick={() => setOffset((value) => value + PAGE_SIZE)} disabled={last >= page.total}>Next <ChevronRight size={15} /></button></div></nav>}
      <p className="fresh-audit-coverage-note">Scope: staff, content and access actions. Study progress, quiz responses, AI prompts and personal notes are excluded. This history is not a complete security monitoring log.</p>
    </section>
  </div>;
}
