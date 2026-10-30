import Select from "@/components/ui/Select.jsx";
import { useEffect } from "react";
import {
  CheckCircle2,
  CircleAlert,
  GraduationCap,
  Info,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { NAV, LIBRARY_NAV, ACCOUNT_NAV, MOBILE_NAV } from "@/app/navigation.js";
import WorkspacePageRoutes from "@/app/WorkspacePageRoutes.jsx";

export default function AppShell({ workspace }) {
  const {
    activeCohortId,
    busy,
    cohortOptions,
    context,
    deadlines,
    error,
    logout,
    mobileDrawerOpen,
    mobileDrawerRef,
    mobileSearchOpen,
    notice,
    openSearchResult,
    page,
    search,
    searchInputRef,
    searchLoading,
    searchResults,
    setSelectedSubjectId,
    setError,
    setMobileDrawerOpen,
    setMobileSearchOpen,
    setNotice,
    setSyllabusMessage,
    setPage,
    setSearch,
    setSelectedCohortId,
    setSidebarCollapsed,
    sidebarCollapsed,
    syllabusMessage,
    user,
  } = workspace;

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 4200);
    return () => window.clearTimeout(timer);
  }, [notice, setNotice]);

  useEffect(() => {
    if (!error) return undefined;
    const timer = window.setTimeout(() => setError(""), 8000);
    return () => window.clearTimeout(timer);
  }, [error, setError]);

  useEffect(() => {
    if (!syllabusMessage || !["subjects", "papers"].includes(page)) {
      return undefined;
    }
    const timer = window.setTimeout(() => setSyllabusMessage(""), 7200);
    return () => window.clearTimeout(timer);
  }, [page, setSyllabusMessage, syllabusMessage]);

  const pageTitles = {
    home: ["Home", "Your study space, at a glance"],
    subjects: ["Syllabus", "Your syllabus, topic by topic"],
    papers: ["PYQs & practice", "Official PYQs organized by topic"],
    deadlines: ["Deadlines", "Keep your academic commitments in one place"],
    planner: ["Study planner", "Turn the syllabus into a realistic plan"],
    announcements: ["Announcements", "Updates from your class and college"],
    ai: ["AI study buddy", "Explain, summarize, and quiz yourself"],
    imports: ["PDF imports", "Turn papers into reviewed question drafts"],
    "question-bank": [
      "Question bank",
      "Create and manage structured questions",
    ],
    admin: ["Admin panel", "Manage AcadBud institutions and access"],
    bookmarks: ["Bookmarks", "Questions you saved for revision"],
    settings: ["Account & settings", "Your account and connection settings"],
  };

  const [title, subtitle] = pageTitles[page] || pageTitles.home;

  const allowedNav = NAV.filter(
    (item) => !item.capability || context?.[item.capability],
  );
  const primaryNav = ["home", "subjects", "papers", "deadlines", "planner"]
    .map((id) => allowedNav.find((item) => item.id === id))
    .filter(Boolean);

  const goTo = (id) => {
    if (id === "more") {
      setMobileDrawerOpen(true);
      setMobileSearchOpen(false);
      return;
    }
    setPage(id);
    setError("");
    setMobileDrawerOpen(false);
    setMobileSearchOpen(false);
  };

  const navGroups = ["STUDY", "ORGANIZE", "TOOLS", "ADMIN"];

  const renderNavItem = (item, compact = false) => {
    const Icon = item.icon;
    const active = page === item.id;
    const openDeadlines = deadlines.filter((d) => !d.done).length;
    return (
      <button
        key={item.id}
        type="button"
        className={`nav-item${active ? " active" : ""}`}
        onClick={() => goTo(item.id)}
        aria-current={active ? "page" : undefined}
        title={sidebarCollapsed && !compact ? item.label : undefined}
      >
        <Icon className="nav-icon" aria-hidden="true" />
        <span className="nav-copy">{item.label}</span>
        {item.id === "deadlines" && openDeadlines > 0 && (
          <span className="nav-count">
            {openDeadlines > 99 ? "99+" : openDeadlines}
          </span>
        )}
        {active && <span className="nav-active-dot" aria-hidden="true" />}
      </button>
    );
  };

  const renderSidebarContents = (compact = false) => (
    <>
      {!compact && (
        <div className="brand-row">
          <a
            className="brand"
            href="#home"
            onClick={(event) => {
              event.preventDefault();
              goTo("home");
            }}
            aria-label="AcadBud home"
          >
            <span className="logo-mark">
              <GraduationCap size={20} strokeWidth={2.2} />
            </span>
            <span className="brand-wordmark">AcadBud</span>
            <span className="brand-beta">BETA</span>
          </a>
          <button
            type="button"
            className="sidebar-collapse-button"
            onClick={() => setSidebarCollapsed((value) => !value)}
            aria-label={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
          </button>
        </div>
      )}
      <div className="sidebar-scroll">
        {navGroups.map((group) => {
          const items = allowedNav.filter((item) => item.group === group);
          if (!items.length) return null;
          return (
            <section className="nav-section" key={group}>
              <div className="nav-label">{group}</div>
              <nav className="side-nav" aria-label={group.toLowerCase()}>
                {items.map((item) => renderNavItem(item, compact))}
              </nav>
            </section>
          );
        })}
        <section className="nav-section library-section">
          <div className="nav-label">LIBRARY</div>
          <nav className="side-nav" aria-label="Your library">
            {LIBRARY_NAV.map((item) => renderNavItem(item, compact))}
          </nav>
        </section>
        <section className="nav-section account-section">
          <div className="nav-label">ACCOUNT</div>
          <nav className="side-nav" aria-label="Account">
            {ACCOUNT_NAV.map((item) => renderNavItem(item, compact))}
          </nav>
        </section>
      </div>
      <div className="sidebar-bottom">
        <div className="sidebar-study-note">
          <span className="sidebar-note-icon">
            <Sparkles size={15} />
          </span>
          <span className="sidebar-note-copy">
            <b>Small steps add up.</b>
            <small>Keep your next goal in sight.</small>
          </span>
        </div>
        <div className="sidebar-footer">
          <div className="avatar">
            {(user.email || "A").slice(0, 1).toUpperCase()}
          </div>
          <div className="profile-copy">
            <b>{user.email}</b>
            <small>{context?.college?.name || "College not linked yet"}</small>
          </div>
          <button
            type="button"
            className="icon-button sidebar-logout"
            title="Sign out"
            aria-label="Sign out"
            onClick={logout}
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div
      className={`app-shell${sidebarCollapsed ? " sidebar-is-collapsed" : ""}`}
    >
      <aside className="sidebar" aria-label="Application navigation">
        {renderSidebarContents()}
      </aside>
      {mobileDrawerOpen && (
        <div className="mobile-drawer-layer">
          <button
            className="drawer-backdrop"
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside
            ref={mobileDrawerRef}
            className="mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="All AcadBud destinations"
          >
            <div className="mobile-drawer-head">
              <a
                className="brand"
                href="#home"
                onClick={(event) => {
                  event.preventDefault();
                  goTo("home");
                }}
              >
                <span className="mobile-wordmark">
                  acadbud<span>.</span>
                </span>
              </a>
              <button
                type="button"
                className="icon-button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation"
              >
                <X size={19} />
              </button>
            </div>
            {renderSidebarContents(true)}
          </aside>
        </div>
      )}

      <main className="main-area nook-rebuild-main">
        <header
          data-current-page={page}
          className={`topbar nook-rebuild-topbar${mobileSearchOpen ? " mobile-search-open search-open" : ""}`}
        >
          <div className="mobile-brand">
            <button
              type="button"
              className="mobile-menu-trigger"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation"
              aria-expanded={mobileDrawerOpen}
            >
              <Menu size={20} />
            </button>
            <a
              className="mobile-wordmark"
              href="#home"
              onClick={(event) => {
                event.preventDefault();
                goTo("home");
              }}
              aria-label="AcadBud home"
            >
              acadbud<span>.</span>
            </a>
          </div>
          {page !== "home" && (
            <div className="page-heading route-page-heading">
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          )}
          <a
            className="desktop-brand"
            href="#home"
            onClick={(event) => {
              event.preventDefault();
              goTo("home");
            }}
            aria-label="AcadBud home"
          >
            acadbud<span>.</span>
          </a>
          <nav className="desktop-primary-nav" aria-label="Primary navigation">
            {primaryNav.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`desktop-nav-item${page === item.id ? " active" : ""}`}
                onClick={() => goTo(item.id)}
                aria-current={page === item.id ? "page" : undefined}
              >
                {item.id === "papers"
                  ? "PYQs"
                  : item.id === "planner"
                    ? "Planner"
                    : item.id === "subjects"
                      ? "Syllabus"
                      : item.label}
              </button>
            ))}
            <button
              type="button"
              className={`desktop-nav-item${!primaryNav.some((item) => item.id === page) ? " active" : ""}`}
              onClick={() => goTo("more")}
              aria-expanded={mobileDrawerOpen}
              aria-label="More destinations"
            >
              <MoreHorizontal size={16} aria-hidden="true" /> More
            </button>
          </nav>
          {cohortOptions.length > 1 && (
            <label className="cohort-switcher">
              Class
              <Select
                value={activeCohortId}
                onChange={(e) => {
                  setSelectedCohortId(e.target.value);
                  setSelectedSubjectId("");
                }}
              >
                <option value="">Standard catalogue</option>
                {cohortOptions.map((c) => (
                  <option key={c.cohort_id} value={c.cohort_id}>
                    {c.college_name} · {c.branch} · {c.admission_year}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <div className="top-actions">
            <div
              className={`global-search${mobileSearchOpen ? " is-open" : ""}`}
            >
              <div className="search-field">
                <Search size={17} aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search subjects, topics, questions…"
                  aria-label="Search subjects, topics, and questions"
                />
                <button
                  type="button"
                  className="search-shortcut"
                  aria-label="Focus search field"
                  onClick={() => searchInputRef.current?.focus()}
                >
                  /
                </button>
              </div>
              {search.trim().length >= 2 && (
                <div
                  className="global-search-results"
                  role="listbox"
                  aria-label="Search results"
                >
                  {searchLoading && (
                    <p className="global-search-status">Searching…</p>
                  )}
                  {!searchLoading &&
                    !searchResults.subjects.length &&
                    !searchResults.topics.length &&
                    !searchResults.questions.length && (
                      <p className="global-search-status">
                        No matching subjects, topics, or questions.
                      </p>
                    )}
                  {searchResults.subjects.length > 0 && (
                    <div className="global-search-group">
                      <small>SUBJECTS</small>
                      {searchResults.subjects.map((item) => (
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          key={`s-${item.id}`}
                          onClick={() => openSearchResult(item, "subject")}
                        >
                          <b>{item.code}</b>
                          <span>{item.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.topics.length > 0 && (
                    <div className="global-search-group">
                      <small>TOPICS</small>
                      {searchResults.topics.map((item) => (
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          key={`t-${item.id}`}
                          onClick={() => openSearchResult(item, "topic")}
                        >
                          <b>{item.name}</b>
                          <span>
                            {item.subject_code} · {item.unit_title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.questions.length > 0 && (
                    <div className="global-search-group">
                      <small>QUESTIONS</small>
                      {searchResults.questions.map((item) => (
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          key={`q-${item.id}`}
                          onClick={() => openSearchResult(item, "question")}
                        >
                          <b>{item.question_text}</b>
                          <span>
                            {item.subject_code} · {item.topic_name} ·{" "}
                            {item.exam_year}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              className="icon-button desktop-search-trigger"
              title="Search"
              aria-label={mobileSearchOpen ? "Close search" : "Open search"}
              aria-expanded={mobileSearchOpen}
              onClick={() => setMobileSearchOpen((value) => !value)}
            >
              {mobileSearchOpen ? <X size={17} /> : <Search size={17} />}
              <span>{mobileSearchOpen ? "Close" : "Search"}</span>
              {!mobileSearchOpen && <kbd>/</kbd>}
            </button>
            <button
              type="button"
              className="icon-button mobile-search-trigger"
              title="Search"
              aria-label={mobileSearchOpen ? "Close search" : "Open search"}
              aria-expanded={mobileSearchOpen}
              onClick={() => setMobileSearchOpen((value) => !value)}
            >
              {mobileSearchOpen ? <X size={18} /> : <Search size={18} />}
            </button>
            <button
              type="button"
              className="profile-button"
              title="Account settings"
              aria-label="Open account settings"
              onClick={() => goTo("settings")}
            >
              {(user.email || "A").slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>
        {(error ||
          notice ||
          (syllabusMessage && ["subjects", "papers"].includes(page))) && (
          <div className="toast-viewport" aria-label="Notifications">
            {error && (
              <div className="app-toast app-toast-error" role="alert">
                <span className="app-toast-icon">
                  <CircleAlert size={17} />
                </span>
                <p className="app-toast-message">{error}</p>
                <button
                  className="app-toast-close"
                  onClick={() => setError("")}
                  aria-label="Dismiss error"
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {notice && (
              <div className="app-toast app-toast-success" role="status">
                <span className="app-toast-icon">
                  <CheckCircle2 size={17} />
                </span>
                <p className="app-toast-message">{notice}</p>
                <button
                  className="app-toast-close"
                  onClick={() => setNotice("")}
                  aria-label="Dismiss notification"
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {syllabusMessage && ["subjects", "papers"].includes(page) && (
              <div className="app-toast app-toast-info" role="status">
                <span className="app-toast-icon">
                  <Info size={17} />
                </span>
                <p className="app-toast-message">{syllabusMessage}</p>
                <button
                  className="app-toast-close"
                  onClick={() => setSyllabusMessage("")}
                  aria-label="Dismiss information"
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        )}
        {busy && (
          <div
            className="loading-line"
            role="progressbar"
            aria-label="Loading data"
          >
            <span />
          </div>
        )}
        {page !== "home" && (
          <div className="route-heading-row">
            <div className="page-heading">
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>
        )}
        <div className={`content-area nook-rebuild-content page-${page}`}>
          <WorkspacePageRoutes workspace={workspace} />
        </div>
        <footer className="footer-note">
          <span>AcadBud</span>
          <span>Small steps. Strong semesters.</span>
        </footer>
      </main>
      <nav className="mobile-nav" aria-label="Primary navigation">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            item.id === "more"
              ? mobileDrawerOpen ||
                !["home", "subjects", "papers", "deadlines"].includes(page)
              : page === item.id;
          return (
            <button
              type="button"
              key={item.id}
              className={`mobile-nav-item${active ? " active" : ""}`}
              onClick={() => goTo(item.id)}
              aria-current={active && item.id !== "more" ? "page" : undefined}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
              <small>{item.label}</small>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
