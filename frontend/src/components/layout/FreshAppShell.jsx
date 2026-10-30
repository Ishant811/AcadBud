import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  CircleHelp,
  FileQuestion,
  ClipboardCheck,
  FileUp,
  GraduationCap,
  House,
  Layers3,
  LogOut,
  Megaphone,
  Menu,
  MoreHorizontal,
  Search,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import WorkspacePageRoutes from "@/app/WorkspacePageRoutes.jsx";
import { matchQuickNavigation } from "@/app/quickNavigation.js";

const STUDENT_GROUPS = [
  { label: "LEARN", items: [{ id: "home", label: "Overview", icon: House }, { id: "subjects", label: "Syllabus studio", icon: BookOpen }, { id: "papers", label: "Question lab", icon: FileQuestion }, { id: "quiz-lab", label: "Quiz Lab", icon: ClipboardCheck }, { id: "classroom", label: "Assignments", icon: ClipboardCheck }] },
  { label: "STAY ON TRACK", items: [{ id: "deadlines", label: "Commitments", icon: CalendarClock }, { id: "planner", label: "Study calendar", icon: CalendarDays }, { id: "announcements", label: "Campus wire", icon: Megaphone }] },
  { label: "YOUR TOOLS", items: [{ id: "bookmarks", label: "Revision queue", icon: Bookmark }, { id: "ai", label: "Study companion", icon: Sparkles }, { id: "imports", label: "Paper intake", icon: FileUp }] },
];
const FACULTY_GROUPS = [
  { label: "TEACHING", items: [{ id: "home", label: "Teaching overview", icon: House }, { id: "subjects", label: "Curriculum", icon: BookOpen }, { id: "classroom", label: "Classroom assessments", icon: ClipboardCheck }, { id: "question-bank", label: "Question authoring", icon: FileQuestion, capability: "can_manage_question_bank" }, { id: "imports", label: "Paper intake", icon: FileUp }] },
  { label: "CLASSROOM", items: [{ id: "deadlines", label: "Class commitments", icon: CalendarClock }, { id: "planner", label: "Study plans", icon: CalendarDays }, { id: "announcements", label: "Class updates", icon: Megaphone }] },
  { label: "TOOLS", items: [{ id: "ai", label: "Study companion", icon: Sparkles }, { id: "bookmarks", label: "Revision queue", icon: Bookmark }] },
];
const COLLEGE_ADMIN_GROUPS = [
  { label: "COLLEGE OPERATIONS", items: [{ id: "home", label: "College overview", icon: House }, { id: "admin", label: "College control room", icon: ShieldCheck }, { id: "subjects", label: "Published syllabus", icon: BookOpen }, { id: "papers", label: "Question catalogue", icon: FileQuestion }] },
  { label: "ACADEMIC DELIVERY", items: [{ id: "deadlines", label: "Deadlines", icon: CalendarClock }, { id: "announcements", label: "Announcements", icon: Megaphone }, { id: "planner", label: "Study plans", icon: CalendarDays }] },
];
const PLATFORM_GROUPS = [
  { label: "PLATFORM", items: [{ id: "home", label: "Operations overview", icon: House }, { id: "admin", label: "Control room", icon: ShieldCheck }, { id: "question-bank", label: "Question stewardship", icon: FileQuestion }, { id: "imports", label: "Paper intake", icon: FileUp }] },
  { label: "CATALOGUE", items: [{ id: "subjects", label: "Curriculum preview", icon: BookOpen }, { id: "papers", label: "Question lab", icon: Layers3 }] },
];
const ACCOUNT_GROUP = { label: "ACCOUNT", items: [{ id: "settings", label: "Preferences", icon: Settings2 }] };
const PAGE_LABELS = {
  home: "Overview", subjects: "Syllabus studio", papers: "Question lab", deadlines: "Commitments",
  planner: "Study calendar", announcements: "Campus wire", ai: "Study companion", imports: "Paper intake",
  bookmarks: "Revision queue", "quiz-lab": "Quiz Lab", classroom: "Classroom assessments", settings: "Preferences", admin: "Control room", "question-bank": "Question authoring",
};

function roleFor(context) {
  if (context?.is_platform_admin) return "platform";
  if (context?.is_college_admin) return "college";
  if ((context?.faculty_assignments || []).length) return "faculty";
  return "student";
}
function groupsFor(role, context) {
  const base = role === "platform" ? PLATFORM_GROUPS : role === "college" ? COLLEGE_ADMIN_GROUPS : role === "faculty" ? FACULTY_GROUPS : STUDENT_GROUPS;
  const groups = base.map((group) => ({ ...group, items: group.items.filter((item) => !item.capability || context?.[item.capability]) }));
  if (role !== "platform" && role !== "college") groups.push(ACCOUNT_GROUP);
  if (role === "college") groups.push(ACCOUNT_GROUP);
  return groups.filter((group) => group.items.length);
}
export default function FreshAppShell({ workspace }) {
  const {
    activeCohortId, busy, cohortOptions, context, deadlines = [], error, logout, mobileDrawerOpen,
    mobileDrawerRef, mobileSearchOpen, notice, openSearchResult, page, search, searchInputRef,
    searchLoading, searchError, retrySearch, searchResults, setMobileDrawerOpen, setMobileSearchOpen, setSearch,
    setSelectedCohortId, setSelectedSubjectId, setSidebarCollapsed, setError, setNotice,
    setPage, sidebarCollapsed, theme, palette = "lavender-orbit", user,
  } = workspace;
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const searchBoxRef = useRef(null);
  const mobileSearchbarRef = useRef(null);
  const mobileSearchInputRef = useRef(null);
  const mobileSearchTriggerRef = useRef(null);
  const wasMobileSearchOpenRef = useRef(false);
  const contentMotionRef = useRef(null);
  const role = roleFor(context);
  const groups = useMemo(() => groupsFor(role, context), [role, context]);
  const openDeadlines = deadlines.filter((item) => !item.done).length;
  const roleLabels = { student: "STUDENT WORKSPACE", faculty: "FACULTY WORKSPACE", college: "COLLEGE CONTROL", platform: "PLATFORM CONTROL" };
  const showSearchResults = search.trim().length >= 2 && searchFocused;
  const quickPageResults = useMemo(() => matchQuickNavigation(search, groups), [search, groups]);
  const searchOptions = useMemo(() => [
    ...quickPageResults.map((item) => ({ kind: "page", item })),
    ...(searchResults.subjects || []).map((item) => ({ kind: "subject", item })),
    ...(searchResults.topics || []).map((item) => ({ kind: "topic", item })),
    ...(searchResults.questions || []).map((item) => ({ kind: "question", item })),
  ], [quickPageResults, searchResults]);
  useEffect(() => setActiveSearchIndex(0), [search, searchResults.subjects, searchResults.topics, searchResults.questions]);
  const activateSearchOption = (option) => {
    if (!option) return;
    if (option.kind === "page") {
      navigate(option.item.id);
      setSearch("");
      return;
    }
    openSearchResult(option.item, option.kind);
    setSearchFocused(false);
  };
  const handleSearchKeyDown = (event) => {
    if (!showSearchResults || !searchOptions.length) {
      if (event.key === "Escape") setSearchFocused(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSearchIndex((index) => Math.min(searchOptions.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSearchIndex((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      activateSearchOption(searchOptions[activeSearchIndex]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setSearchFocused(false);
    }
  };
  const mobileNavItems = ({
    student: [
      { id: "home", label: "Home", icon: House },
      { id: "subjects", label: "Syllabus", icon: BookOpen },
      { id: "papers", label: "Questions", icon: FileQuestion },
      { id: "classroom", label: "Assignments", icon: ClipboardCheck },
      { id: "planner", label: "Planner", icon: CalendarDays },
      { id: "more", label: "More", icon: MoreHorizontal },
    ],
    faculty: context?.can_manage_question_bank
      ? [
          { id: "home", label: "Home", icon: House },
          { id: "classroom", label: "Assessments", icon: ClipboardCheck },
          { id: "subjects", label: "Curriculum", icon: BookOpen },
          { id: "question-bank", label: "Author", icon: FileQuestion },
          { id: "imports", label: "Imports", icon: FileUp },
          { id: "more", label: "More", icon: MoreHorizontal },
        ]
      : [
          { id: "home", label: "Home", icon: House },
          { id: "classroom", label: "Assessments", icon: ClipboardCheck },
          { id: "subjects", label: "Curriculum", icon: BookOpen },
          { id: "deadlines", label: "Deadlines", icon: CalendarClock },
          { id: "imports", label: "Imports", icon: FileUp },
          { id: "more", label: "More", icon: MoreHorizontal },
        ],
    college: [
      { id: "home", label: "Overview", icon: House },
      { id: "admin", label: "Control", icon: ShieldCheck },
      { id: "subjects", label: "Syllabus", icon: BookOpen },
      { id: "papers", label: "Questions", icon: FileQuestion },
      { id: "more", label: "More", icon: MoreHorizontal },
    ],
    platform: [
      { id: "home", label: "Overview", icon: House },
      { id: "admin", label: "Control room", icon: ShieldCheck },
      { id: "question-bank", label: "Questions", icon: FileQuestion },
      { id: "imports", label: "Intake", icon: FileUp },
      { id: "more", label: "More", icon: MoreHorizontal },
    ],
  })[role];
  const primaryMobileIds = mobileNavItems.filter((item) => item.id !== "more").map((item) => item.id);

  useEffect(() => {
    if (!notice) return undefined;
    const id = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(id);
  }, [notice, setNotice]);

  // Route changes trigger one shared entrance. After navigation, move focus to
  // the new page heading so keyboard and screen-reader users know context changed.
  const previousPageRef = useRef(page);
  useEffect(() => {
    const element = contentMotionRef.current;
    if (!element) return undefined;
    const pageChanged = previousPageRef.current !== page;
    previousPageRef.current = page;
    element.classList.remove("fresh-motion-enter");
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const frame = window.requestAnimationFrame(() => {
      if (!reducedMotion) element.classList.add("fresh-motion-enter");
      if (pageChanged) {
        const heading = element.querySelector("h1");
        if (heading) {
          heading.setAttribute("tabindex", "-1");
          heading.focus({ preventScroll: true });
        } else {
          element.focus({ preventScroll: true });
        }
      }
    });
    const cleanupTimer = reducedMotion ? null : window.setTimeout(() => element.classList.remove("fresh-motion-enter"), 1350);
    return () => {
      window.cancelAnimationFrame(frame);
      if (cleanupTimer != null) window.clearTimeout(cleanupTimer);
      element.classList.remove("fresh-motion-enter");
    };
  }, [page]);
  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (window.matchMedia("(max-width: 760px)").matches) {
          setMobileSearchOpen(true);
        } else {
          setSearchFocused(true);
          searchInputRef.current?.focus();
        }
      }
      if (event.key === "Escape") {
        setSearchFocused(false);
        if (mobileSearchOpen) setMobileSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileSearchOpen, searchInputRef, setMobileSearchOpen]);

  useEffect(() => {
    if (!searchFocused) return undefined;
    const closeOnOutsidePointer = (event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (searchBoxRef.current?.contains(target)) return;
      if (mobileSearchbarRef.current?.contains(target)) return;
      setSearchFocused(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [searchFocused]);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    } else if (wasMobileSearchOpenRef.current) {
      mobileSearchTriggerRef.current?.focus();
    }
    wasMobileSearchOpenRef.current = mobileSearchOpen;
  }, [mobileSearchOpen]);

  const navigate = (id) => {
    if (id === "more") { setMobileDrawerOpen(true); return; }
    setPage(id);
    setSearch("");
    setActiveSearchIndex(0);
    setSearchFocused(false);
    setMobileDrawerOpen(false);
    setMobileSearchOpen(false);
    setError("");
  };

  const renderNav = (compact = false) => groups.map((group) => (
    <section className="fresh-nav-group" key={group.label}>
      <div className="fresh-nav-caption">{compact ? group.label.slice(0, 1) : group.label}</div>
      <div className="fresh-nav-list">
        {group.items.map((item) => {
          const Icon = item.icon;
          const active = page === item.id || (item.id === "papers" && page === "question-bank");
          return <button key={item.id} className={`fresh-nav-item${active ? " is-active" : ""}`} type="button" onClick={() => navigate(item.id)} aria-current={active ? "page" : undefined} title={compact ? item.label : undefined}>
            <span className="fresh-nav-icon"><Icon size={18} strokeWidth={active ? 2.2 : 1.8} /></span>
            <span className="fresh-nav-item-label">{item.label}</span>
            {item.id === "deadlines" && openDeadlines > 0 && <span className="fresh-nav-count">{openDeadlines > 99 ? "99+" : openDeadlines}</span>}
            {active && <span className="fresh-nav-active-mark" />}
          </button>;
        })}
      </div>
    </section>
  ));

  const searchResultsContent = (id) => {
    const optionsId = `${id}-options`;
    const renderOption = (option, index, title, detail) => <button
      key={`${option.kind}-${option.item.id}`}
      id={`${id}-option-${index}`}
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={activeSearchIndex === index}
      className={activeSearchIndex === index ? "is-keyboard-active" : ""}
      onMouseEnter={() => setActiveSearchIndex(index)}
      onClick={() => activateSearchOption(option)}
    ><b>{title}</b><small>{detail}</small></button>;
    const indexesFor = (kind) => searchOptions.map((option, index) => option.kind === kind ? index : -1).filter((index) => index >= 0);
    return <div id={id} className="fresh-search-results" role="region" aria-label="Search results">
      {searchLoading && <p className="fresh-search-state" role="status" aria-live="polite">Searching your academic workspace…</p>}
      {!searchLoading && searchError && <div className="fresh-search-failure" role="alert"><p>Search could not be completed. Your workspace is unchanged.</p><button type="button" onClick={() => { void retrySearch().catch(() => {}); }}>Try again <RefreshCw size={13} /></button></div>}
      {!searchError && searchOptions.length === 0 && !searchLoading && <p className="fresh-search-state">No matching pages, subjects, topics or questions.</p>}
      <div id={optionsId} role="listbox" aria-label="Pages and academic results">
        {quickPageResults.length > 0 && <section role="group" aria-label="Quick navigation"><span>PAGES</span>{indexesFor("page").map((index) => { const option = searchOptions[index]; return renderOption(option, index, option.item.label, `${option.item.group} · Open page`); })}</section>}
        {searchResults.subjects.length > 0 && <section role="group" aria-label="Subjects"><span>SUBJECTS</span>{indexesFor("subject").map((index) => { const option = searchOptions[index]; return renderOption(option, index, option.item.code || option.item.name, option.item.name || "Subject"); })}</section>}
        {searchResults.topics.length > 0 && <section role="group" aria-label="Topics"><span>TOPICS</span>{indexesFor("topic").map((index) => { const option = searchOptions[index]; return renderOption(option, index, option.item.name, `${option.item.subject_code || "Subject"} · ${option.item.unit_title || "Topic"}`); })}</section>}
        {searchResults.questions.length > 0 && <section role="group" aria-label="Questions"><span>QUESTIONS</span>{indexesFor("question").map((index) => { const option = searchOptions[index]; return renderOption(option, index, option.item.question_text, `${option.item.subject_code || "Subject"} · ${option.item.topic_name || "Topic"} · ${option.item.exam_year ?? "Year n/a"}`); })}</section>}
      </div>
    </div>;
  };


  return <div className={`fresh-app-shell role-${role}${sidebarCollapsed ? " nav-is-compact" : ""}`} data-theme={theme} data-palette={palette}>
    <a className="fresh-skip-link" href="#fresh-main-content">Skip to main content</a>
    <aside className="fresh-sidebar" aria-label="AcadBud navigation">
      <a href="/home" className="fresh-brand" onClick={(event) => { event.preventDefault(); navigate("home"); }}><span className="fresh-brand-mark"><GraduationCap size={22} /></span>{!sidebarCollapsed && <span className="fresh-brand-copy"><b>acadbud<span>.</span></b><small>STUDY NOOK</small></span>}</a>
      {!sidebarCollapsed && <div className="fresh-role-chip"><span className={`fresh-role-dot ${role}`} />{roleLabels[role]}</div>}
      <div className="fresh-sidebar-scroll">{renderNav(sidebarCollapsed)}</div>
      <div className="fresh-sidebar-bottom">
        {!sidebarCollapsed && <div className="fresh-sidebar-note"><span><Sparkles size={15} /></span><div><b>One clear next step.</b><small>Build momentum, not pressure.</small></div></div>}
        <button type="button" className="fresh-account-row" onClick={() => navigate("settings")} title="Account preferences"><span className="fresh-user-avatar">{String(user?.email || "A").slice(0, 1).toUpperCase()}</span>{!sidebarCollapsed && <span className="fresh-account-copy"><b>{user?.email || "Account"}</b><small>{context?.college?.name || context?.college_admin_grants?.[0]?.college_name || context?.student_selection?.college_name || "Academic profile"}</small></span>}<ArrowUpRight size={15} className="fresh-account-open" /></button>
        <div className="fresh-sidebar-bottom-actions"><button type="button" className="fresh-sidebar-collapse" onClick={() => setSidebarCollapsed((value) => !value)} aria-label={sidebarCollapsed ? "Expand navigation" : "Collapse navigation"}>{sidebarCollapsed ? <ChevronsRight size={17} /> : <><ChevronsLeft size={17} /><span>Collapse</span></>}</button><button type="button" className="fresh-sidebar-logout" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={16} /></button></div>
      </div>
    </aside>

    {mobileDrawerOpen && <div className="fresh-drawer-layer"><button className="fresh-drawer-backdrop" onClick={() => setMobileDrawerOpen(false)} aria-label="Close navigation" /><aside id="fresh-mobile-drawer" className="fresh-mobile-drawer" ref={mobileDrawerRef} role="dialog" aria-modal="true" aria-label="AcadBud destinations"><div className="fresh-drawer-head"><a className="fresh-brand" href="/home" onClick={(event) => { event.preventDefault(); navigate("home"); }}><span className="fresh-brand-mark"><GraduationCap size={22} /></span><span className="fresh-brand-copy"><b>acadbud<span>.</span></b><small>{roleLabels[role]}</small></span></a><button className="fresh-round-icon" onClick={() => setMobileDrawerOpen(false)} aria-label="Close menu"><X size={18} /></button></div><div className="fresh-sidebar-scroll">{renderNav(false)}</div><div className="fresh-drawer-account"><span className="fresh-user-avatar">{String(user?.email || "A").slice(0, 1).toUpperCase()}</span><span><b>{user?.email || "Account"}</b><small>{context?.college?.name || "AcadBud account"}</small></span><button onClick={logout} aria-label="Sign out"><LogOut size={16} /></button></div></aside></div>}

    <main className="fresh-main">
      <header className="fresh-topbar">
        <div className="fresh-topbar-start"><button type="button" className="fresh-mobile-menu" onClick={() => setMobileDrawerOpen(true)} aria-label="Open navigation" aria-expanded={mobileDrawerOpen} aria-controls={mobileDrawerOpen ? "fresh-mobile-drawer" : undefined}><Menu size={20} /></button><div className="fresh-breadcrumb"><span>ACADBUD</span><span>/</span><b>{PAGE_LABELS[page] || "Workspace"}</b></div></div>
        {cohortOptions.length > 0 && role !== "platform" && <label className="fresh-context-switch"><span>ACADEMIC SCOPE</span><select value={activeCohortId} onChange={(event) => { setSelectedCohortId(event.target.value); setSelectedSubjectId(""); }} aria-label="Active academic cohort"><option value="">Public catalogue</option>{cohortOptions.map((item) => <option key={item.cohort_id} value={item.cohort_id}>{item.college_name} · {item.branch} · {item.admission_year}</option>)}</select><ChevronDown size={14} /></label>}
        <div className={`fresh-global-search${showSearchResults ? " is-open" : ""}`} ref={searchBoxRef} role="search"><Search size={17} /><input ref={searchInputRef} value={search} onChange={(event) => setSearch(event.target.value)} onFocus={() => setSearchFocused(true)} placeholder="Search your workspace" aria-label="Search subjects, topics and questions" role="combobox" aria-autocomplete="list" aria-controls={showSearchResults ? "fresh-global-search-results-options" : undefined} aria-activedescendant={showSearchResults && searchOptions[activeSearchIndex] ? `fresh-global-search-results-option-${activeSearchIndex}` : undefined} aria-expanded={showSearchResults} onKeyDown={handleSearchKeyDown} /><kbd>Ctrl / ⌘ K</kbd><button type="button" onClick={() => { setSearch(""); setSearchFocused(false); searchInputRef.current?.blur(); }} aria-label="Clear search" className={search ? "is-visible" : ""}><X size={14} /></button>{showSearchResults && searchResultsContent("fresh-global-search-results")}</div>
        <button className="fresh-round-icon fresh-help-button" title="Help and guidance" aria-label="Help and guidance" onClick={() => navigate("ai")}><CircleHelp size={18} /></button><button ref={mobileSearchTriggerRef} type="button" className="fresh-mobile-search" onClick={() => setMobileSearchOpen((value) => !value)} aria-label={mobileSearchOpen ? "Close search" : "Open search"} aria-expanded={mobileSearchOpen}><Search size={18} /></button><button type="button" className="fresh-top-avatar" onClick={() => navigate("settings")} aria-label="Open account preferences">{String(user?.email || "A").slice(0, 1).toUpperCase()}</button>
      </header>
      {mobileSearchOpen && <div className="fresh-mobile-searchbar" ref={mobileSearchbarRef} role="search"><Search size={16} /><input ref={mobileSearchInputRef} value={search} onChange={(event) => setSearch(event.target.value)} onFocus={() => setSearchFocused(true)} placeholder="Search subjects, topics, questions…" aria-label="Search workspace" role="combobox" aria-autocomplete="list" aria-controls={showSearchResults ? "fresh-mobile-search-results-options" : undefined} aria-activedescendant={showSearchResults && searchOptions[activeSearchIndex] ? `fresh-mobile-search-results-option-${activeSearchIndex}` : undefined} aria-expanded={showSearchResults} onKeyDown={handleSearchKeyDown} /><button onClick={() => { setMobileSearchOpen(false); setSearchFocused(false); }} aria-label="Close search"><X size={17} /></button>{showSearchResults && searchResultsContent("fresh-mobile-search-results")}</div>}
      {(error || notice) && <div className="fresh-toast-stack" aria-label="Status messages">{error && <div className="fresh-toast toast-error" role="alert"><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}{notice && <div className="fresh-toast toast-success" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss message"><X size={15} /></button></div>}</div>}
      {busy && <div className="fresh-progress-line" role="progressbar" aria-label="Loading workspace"><span /></div>}
      <div ref={contentMotionRef} className="fresh-content" id="fresh-main-content" tabIndex={-1}><WorkspacePageRoutes workspace={workspace} /></div>
      <footer className="fresh-footer"><span>STUDY NOOK / ACADBUD</span><span>Small steps. Strong semesters.</span></footer>
    </main>
    <nav className="fresh-mobile-bottom-nav" aria-label="Primary destinations">{mobileNavItems.map((item) => { const Icon = item.icon; const active = item.id === "more" ? mobileDrawerOpen || !primaryMobileIds.includes(page) : page === item.id; return <button key={item.id} className={active ? "is-active" : ""} onClick={() => navigate(item.id)} aria-current={active && item.id !== "more" ? "page" : undefined}><Icon size={19} /><span>{item.label}</span></button>; })}</nav>
  </div>;
}
