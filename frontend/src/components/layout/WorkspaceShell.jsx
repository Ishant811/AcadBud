import { LegalLinks } from "@/features/legal/LegalPages.jsx";
import {
  WorkspaceLoading,
  StatusNotice, WorkspaceToast,
} from "@/components/ui/WorkspacePrimitives.jsx";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpRight,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  FileQuestion,
  Layers3,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Sun,
  UserRound,
  SlidersHorizontal,
  Search,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import WorkspacePageRoutes from "@/app/WorkspacePageRoutes.jsx";
import { PAGE_LABELS, roleFor, groupsFor } from "@/app/navigation.js";
import { matchQuickNavigation } from "@/app/quickNavigation.js";
import { formatDateTime } from "@/lib/format.js";

function SidebarScrollArea({ children, id, label }) {
  const viewport = useRef(null);
  const content = useRef(null);
  const drag = useRef(null);
  const [metrics, setMetrics] = useState({
    viewport: 0,
    content: 0,
    offset: 0,
  });
  const measure = useCallback(() => {
    const node = viewport.current;
    if (!node) return;
    const next = {
      viewport: node.clientHeight,
      content: node.scrollHeight,
      offset: Math.max(
        0,
        Math.min(node.scrollTop, node.scrollHeight - node.clientHeight),
      ),
    };
    setMetrics((current) =>
      current.viewport === next.viewport &&
      current.content === next.content &&
      current.offset === next.offset
        ? current
        : next,
    );
  }, []);
  useLayoutEffect(() => {
    const node = viewport.current;
    const timer = window.setTimeout(measure, 0);
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    if (node) observer?.observe(node);
    if (content.current) observer?.observe(content.current);
    window.addEventListener("resize", measure);
    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);
  const maximum = Math.max(0, metrics.content - metrics.viewport);
  const thumb = metrics.content
    ? Math.min(
        metrics.viewport,
        Math.max(26, (metrics.viewport * metrics.viewport) / metrics.content),
      )
    : 0;
  const travel = metrics.viewport - thumb;
  const top = maximum ? (metrics.offset / maximum) * travel : 0;
  function scrollTo(offset) {
    const node = viewport.current;
    if (!node) return;
    node.scrollTop = Math.max(
      0,
      Math.min(node.scrollHeight - node.clientHeight, offset),
    );
    measure();
  }
  return (
    <div className="ab-sidebar-scroll">
      <nav
        ref={viewport}
        id={id}
        className="ab-navigation"
        aria-label={label}
        onScroll={measure}
      >
        <div className="ab-navigation-content" ref={content}>
          {children}
        </div>
      </nav>
      {maximum > 0 && metrics.viewport > 0 && (
        <div
          className="ab-sidebar-scrollbar"
          role="scrollbar"
          aria-label="Scroll sidebar navigation"
          aria-controls={id}
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={maximum}
          aria-valuenow={Math.round(metrics.offset)}
          tabIndex={0}
          onKeyDown={(event) => {
            const offsets = {
              ArrowDown: metrics.offset + 40,
              ArrowUp: metrics.offset - 40,
              PageDown: metrics.offset + metrics.viewport,
              PageUp: metrics.offset - metrics.viewport,
              Home: 0,
              End: maximum,
            };
            if (!Object.hasOwn(offsets, event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            scrollTo(offsets[event.key]);
          }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.focus({ preventScroll: true });
            if (event.target === event.currentTarget && travel > 0)
              scrollTo(
                ((event.clientY -
                  event.currentTarget.getBoundingClientRect().top -
                  thumb / 2) /
                  travel) *
                  maximum,
              );
            drag.current = {
              pointerId: event.pointerId,
              y: event.clientY,
              offset: viewport.current.scrollTop,
            };
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (
              !drag.current ||
              event.pointerId !== drag.current.pointerId ||
              travel <= 0
            )
              return;
            scrollTo(
              drag.current.offset +
                ((event.clientY - drag.current.y) / travel) * maximum,
            );
          }}
          onPointerUp={(event) => {
            drag.current = null;
            if (event.currentTarget.hasPointerCapture?.(event.pointerId))
              event.currentTarget.releasePointerCapture(event.pointerId);
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <span
            className="ab-sidebar-scroll-thumb"
            aria-hidden="true"
            style={{ height: `${thumb}px`, transform: `translateY(${top}px)` }}
          />
        </div>
      )}
    </div>
  );
}

export default function WorkspaceShell({ workspace }) {
  const {
    busy,
    context,
    deadlines = [],
    error,
    logout,
    mobileDrawerOpen,
    mobileDrawerRef,
    mobileSearchOpen,
    notice,
    noticeAction,
    openSearchResult,
    page,
    search,
    searchInputRef,
    searchLoading,
    searchError,
    retrySearch,
    searchResults = {},
    setMobileDrawerOpen,
    setMobileSearchOpen,
    setSearch,
    setSidebarCollapsed,
    setError,
    setNotice,
    setPage,
    sidebarCollapsed,
    theme,
    setTheme,
    user,
    notifications = [],
    notificationsLoading,
    notificationsError,
    retryNotifications,
    markRead,
  } = workspace;
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);
  const accountTriggerRef = useRef(null);
  const searchBoxRef = useRef(null);
  const mobileSearchbarRef = useRef(null);
  const mobileSearchInputRef = useRef(null);
  const mobileSearchTriggerRef = useRef(null);
  const wasMobileSearchOpenRef = useRef(false);
  const contentMotionRef = useRef(null);
  const inboxRef = useRef(null);
  const inboxTriggerRef = useRef(null);
  const previousInboxOpen = useRef(false);
  const role = roleFor(context);
  const groups = useMemo(() => groupsFor(role, context), [role, context]);
  const roleLabels = {
    student: "Student workspace",
    faculty: "Faculty workspace",
    college: "College management",
    platform: "Platform management",
  };
  const openDeadlines = deadlines.filter((item) => !item.done).length;
  const unread = notifications.filter((item) => !item.read_at).length;
  const name = user?.full_name || user?.email?.split("@")[0] || "Your account";
  const initials = name
    .split(/[\s._-]+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const quickPageResults = useMemo(
    () => matchQuickNavigation(search, groups),
    [search, groups],
  );
  const searchOptions = useMemo(
    () => [
      ...quickPageResults.map((item) => ({ kind: "page", item })),
      ...["subjects", "topics", "questions"].flatMap((kind) =>
        (searchResults[kind] || []).map((item) => ({
          kind: kind.slice(0, -1),
          item,
        })),
      ),
    ],
    [quickPageResults, searchResults],
  );
  const showSearchResults = search.trim().length >= 2 && searchFocused;
  const safeSearchIndex = Math.min(
    activeSearchIndex,
    Math.max(0, searchOptions.length - 1),
  );
  function navigate(id, queryPatch) {
    setPage(id, queryPatch);
    setAccountOpen(false);
    setSearch("");
    setSearchFocused(false);
    setActiveSearchIndex(0);
    setMobileDrawerOpen(false);
    setMobileSearchOpen(false);
    setInboxOpen(false);
    setError("");
  }
  function activateSearchOption(option) {
    if (!option) return;
    if (option.kind === "page") navigate(option.item.id);
    else {
      openSearchResult(option.item, option.kind);
      setSearchFocused(false);
      setMobileSearchOpen(false);
    }
  }
  function handleSearchKeyDown(event) {
    if (event.key === "Escape") {
      setSearchFocused(false);
      return;
    }
    if (!showSearchResults || !searchOptions.length) return;
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? searchOptions.length - 1
            : Math.max(
                0,
                Math.min(
                  searchOptions.length - 1,
                  safeSearchIndex + (event.key === "ArrowDown" ? 1 : -1),
                ),
              );
      setActiveSearchIndex(next);
      document
        .getElementById(`workspace-result-${next}`)
        ?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter") {
      event.preventDefault();
      activateSearchOption(searchOptions[safeSearchIndex]);
    }
  }

  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (window.matchMedia("(max-width: 760px)").matches)
          setMobileSearchOpen(true);
        else {
          searchInputRef.current?.focus();
          setSearchFocused(true);
        }
      }
      if (event.key === "Escape") {
        setInboxOpen(false);
        setAccountOpen(false);
        if (accountRef.current?.contains(document.activeElement))
          accountTriggerRef.current?.focus();
        setSearchFocused(false);
        setMobileSearchOpen(false);
      }
    };
    const outside = (event) => {
      if (
        !searchBoxRef.current?.contains(event.target) &&
        !mobileSearchbarRef.current?.contains(event.target)
      )
        setSearchFocused(false);
      if (!inboxRef.current?.contains(event.target)) setInboxOpen(false);
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", outside);
    };
  }, [searchInputRef, setMobileSearchOpen]);
  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
      setSearchFocused(true);
    } else if (wasMobileSearchOpenRef.current)
      mobileSearchTriggerRef.current?.focus();
    wasMobileSearchOpenRef.current = mobileSearchOpen;
  }, [mobileSearchOpen]);
  useEffect(() => {
    if (
      !inboxOpen &&
      previousInboxOpen.current &&
      inboxRef.current?.contains(document.activeElement)
    )
      inboxTriggerRef.current?.focus();
    previousInboxOpen.current = inboxOpen;
  }, [inboxOpen]);
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 760) {
        setMobileSearchOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [setMobileSearchOpen, setMobileDrawerOpen]);

  useEffect(() => {
    if (accountOpen)
      accountRef.current?.querySelector(".ab-quick-settings button")?.focus();
  }, [accountOpen]);

  const renderNav = () =>
    groups.map((group) => (
      <section className="ab-navigation-group" key={group.label}>
        <h2>{group.label}</h2>
        <div className="ab-navigation-items">
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`ab-navigation-link${page === item.id ? " is-current" : ""}`}
                aria-current={page === item.id ? "page" : undefined}
                aria-label={item.label}
                title={item.label}
              >
                <i className="ab-navigation-icon" aria-hidden="true">
                  <Icon size={18} />
                </i>
                <span className="ab-navigation-label">{item.label}</span>
                {item.id === "deadlines" && openDeadlines > 0 && (
                  <small>{openDeadlines > 99 ? "99+" : openDeadlines}</small>
                )}
              </button>
            );
          })}
        </div>
      </section>
    ));
  const brand = (
    <a
      href="/home"
      className="ab-wordmark"
      onClick={(event) => {
        event.preventDefault();
        navigate("home");
      }}
      aria-label="AcadBud home"
    >
      <span className="ab-monogram" aria-hidden="true">
        a
      </span>
      <strong>AcadBud</strong>
    </a>
  );
  const results = (
    <div
      className="ab-command-results"
      role="region"
      aria-label="Search results"
    >
      {searchLoading && (
        <WorkspaceLoading compact label="Searching your workspace" />
      )}
      {searchError && (
        <StatusNotice
          tone="error"
          title="Search unavailable"
          action={
            <button
              type="button"
              onClick={() => void retrySearch().catch(() => {})}
            >
              Retry search
            </button>
          }
        >
          Your search is kept. Try the request again.
        </StatusNotice>
      )}
      <div
        id="workspace-search-options"
        role="listbox"
        aria-label="Pages and academic results"
      >
        {searchOptions.map((option, index) => {
          const { item, kind } = option;
          const Icon = {
            page: ArrowUpRight,
            subject: BookOpen,
            topic: Layers3,
            question: FileQuestion,
          }[kind];
          return (
            <button
              id={`workspace-result-${index}`}
              key={`${kind}-${item.id}`}
              role="option"
              tabIndex={-1}
              type="button"
              aria-selected={safeSearchIndex === index}
              onMouseEnter={() => setActiveSearchIndex(index)}
              onClick={() => activateSearchOption(option)}
            >
              <span className="ab-command-icon">
                <Icon size={17} />
              </span>
              <span>
                <b>
                  {kind === "page"
                    ? item.label
                    : item.question_text || item.name || item.code}
                </b>
                <small>
                  {kind === "page" ? item.group : item.subject_code || kind}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          );
        })}
      </div>
      {!searchLoading && !searchError && !searchOptions.length && (
        <div className="ab-command-empty">
          <Search size={22} />
          <strong>No results for “{search}”</strong>
          <span>Try a subject name, topic or question.</span>
        </div>
      )}
      <div className="ab-command-foot">
        <span>↑ ↓ to move · Enter to open</span>
        <span>Esc to close</span>
      </div>
    </div>
  );
  function searchInput(mobile = false) {
    return (
      <>
        <Search size={17} />
        <input
          ref={mobile ? mobileSearchInputRef : searchInputRef}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setActiveSearchIndex(0);
          }}
          onFocus={() => setSearchFocused(true)}
          placeholder="Find a subject, topic or question"
          aria-label="Search subjects, topics and questions"
          role="combobox"
          aria-autocomplete="list"
          aria-controls={
            showSearchResults ? "workspace-search-options" : undefined
          }
          aria-activedescendant={
            showSearchResults && searchOptions[safeSearchIndex]
              ? `workspace-result-${safeSearchIndex}`
              : undefined
          }
          aria-expanded={showSearchResults}
          onKeyDown={handleSearchKeyDown}
        />
        {search ? (
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        ) : (
          <kbd>⌘ K</kbd>
        )}
        {showSearchResults && results}
      </>
    );
  }

  return (
    <div
      className={`ab-shell${sidebarCollapsed ? " is-compact" : ""} role-${role}`}
    >
      <a className="ab-skip-link" href="#workspace-content">
        Skip to main content
      </a>
      <aside className="ab-sidebar" aria-label="Workspace navigation">
        <div className="ab-sidebar-brand">
          {brand}
          <button
            type="button"
            className="ab-icon-button ab-collapse"
            aria-expanded={!sidebarCollapsed}
            aria-controls="desktop-workspace-navigation"
            aria-label={
              sidebarCollapsed ? "Expand navigation" : "Collapse navigation"
            }
            onClick={() => setSidebarCollapsed((value) => !value)}
          >
            {sidebarCollapsed ? (
              <ArrowRightToLine size={15} />
            ) : (
              <ArrowLeftToLine size={15} />
            )}
          </button>
        </div>
        <div className="ab-workspace-id">
          <div>
            <span className="ab-workspace-caption">WORKSPACE</span>
            <b>{roleLabels[role]}</b>
            <small>
              {context?.college?.name ||
                context?.student_selection?.college_name ||
                "Personal academic space"}
            </small>
          </div>
        </div>
        <SidebarScrollArea
          id="desktop-workspace-navigation"
          label="Main destinations"
        >
          {renderNav()}
        </SidebarScrollArea>
        <div className="ab-sidebar-account">
          <button
            type="button"
            onClick={() => navigate("settings")}
            aria-label="Open account settings"
            title="Account settings"
          >
            <span className="ab-avatar">{initials}</span>
            <span>
              <b>{name}</b>
              <small>Manage your account</small>
            </span>
            <Settings2 size={16} />
          </button>
          <button
            type="button"
            className="ab-icon-button"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      {mobileDrawerOpen && (
        <div className="ab-navigation-overlay">
          <button
            type="button"
            className="ab-overlay-backdrop"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation"
          />
          <aside
            ref={mobileDrawerRef}
            className="ab-mobile-drawer"
            id="workspace-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace destinations"
          >
            <div className="ab-drawer-heading">
              {brand}
              <button
                type="button"
                className="ab-icon-button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation"
              >
                <X size={20} />
              </button>
            </div>
            <SidebarScrollArea
              id="mobile-workspace-destinations"
              label="All destinations"
            >
              {renderNav()}
            </SidebarScrollArea>
            <button type="button" className="ab-signout" onClick={logout}>
              <LogOut size={17} /> Sign out
            </button>
          </aside>
        </div>
      )}
      <div className="ab-workspace-body">
        <header className="ab-workspace-bar">
          <div className="ab-bar-location">
            <button
              type="button"
              className="ab-icon-button ab-menu-toggle"
              aria-label="Open navigation"
              aria-expanded={mobileDrawerOpen}
              aria-controls="workspace-navigation"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{PAGE_LABELS[page] || "Overview"}</b>
          </div>
          <div className="ab-command-search" ref={searchBoxRef} role="search">
            {!mobileSearchOpen && searchInput()}
          </div>
          <div className="ab-bar-actions">
            <button
              type="button"
              ref={mobileSearchTriggerRef}
              className="ab-icon-button ab-mobile-search-toggle"
              aria-label={mobileSearchOpen ? "Close search" : "Open search"}
              aria-expanded={mobileSearchOpen}
              onClick={() => setMobileSearchOpen((value) => !value)}
            >
              <Search size={19} />
            </button>
            <div className="ab-inbox-anchor" ref={inboxRef}>
              <button
                type="button"
                ref={inboxTriggerRef}
                className="ab-icon-button ab-inbox-trigger"
                onClick={() => {
                  setAccountOpen(false);
                  setInboxOpen((value) => !value);
                }}
                aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
                aria-expanded={inboxOpen}
                aria-controls={inboxOpen ? "workspace-inbox" : undefined}
              >
                <Bell size={19} />
                {unread > 0 && <i />}
              </button>
              {inboxOpen && (
                <section
                  className="ab-inbox-popover"
                  id="workspace-inbox"
                  aria-label="Your notifications"
                >
                  <header>
                    <div>
                      <span className="ab-eyebrow">Your inbox</span>
                      <h2>
                        Notifications{" "}
                        <small>
                          {notificationsLoading || notificationsError
                            ? ""
                            : unread}
                        </small>
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="ab-icon-button"
                      onClick={() => setInboxOpen(false)}
                      aria-label="Close notifications"
                    >
                      <X size={17} />
                    </button>
                  </header>
                  {notificationsLoading ? (
                    <WorkspaceLoading compact label="Loading notifications" />
                  ) : notificationsError ? (
                    <StatusNotice
                      tone="error"
                      title="Inbox unavailable"
                      action={
                        <button
                          type="button"
                          onClick={() =>
                            void retryNotifications().catch(() => {})
                          }
                        >
                          Retry inbox
                        </button>
                      }
                    >
                      Your unread count could not be confirmed.
                    </StatusNotice>
                  ) : notifications.length ? (
                    <div className="ab-inbox-items">
                      {notifications.slice(0, 8).map((item) => (
                        <article
                          key={item.id}
                          className={item.read_at ? "is-read" : ""}
                        >
                          <span className="ab-inbox-dot" />
                          <div>
                            <h3>{item.title}</h3>
                            {item.body && <p>{item.body}</p>}
                            <time>{formatDateTime(item.created_at)}</time>
                            {!item.read_at && (
                              <button
                                type="button"
                                onClick={() => void markRead(item)}
                              >
                                <Check size={13} /> Mark read
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="ab-inbox-empty">
                      <Bell size={23} />
                      <strong>You’re all caught up</strong>
                      <p>New class updates and personal alerts appear here.</p>
                    </div>
                  )}
                  <button
                    type="button"
                    className="ab-inbox-all"
                    onClick={() => navigate("announcements")}
                  >
                    Open updates & inbox <ArrowUpRight size={15} />
                  </button>
                </section>
              )}
            </div>
            <div
              className="ab-account-anchor"
              ref={accountRef}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  setAccountOpen(false);
              }}
            >
              <button
                type="button"
                className="ab-avatar ab-account-trigger"
                ref={accountTriggerRef}
                aria-label="Quick settings"
                aria-haspopup="dialog"
                aria-expanded={accountOpen}
                aria-controls={
                  accountOpen ? "workspace-quick-settings" : undefined
                }
                onClick={() => {
                  setInboxOpen(false);
                  setAccountOpen((value) => !value);
                }}
              >
                {initials}
              </button>
              {accountOpen && (
                <section
                  className="ab-quick-settings"
                  id="workspace-quick-settings"
                  role="dialog"
                  aria-label="Quick settings"
                >
                  <header>
                    <span className="ab-avatar" aria-hidden="true">
                      {initials}
                    </span>
                    <div>
                      <b>{name}</b>
                      <small>{user?.email}</small>
                    </div>
                  </header>
                  <div className="ab-quick-links">
                    <button
                      type="button"
                      onClick={() =>
                        navigate("settings", { section: "account" })
                      }
                    >
                      <UserRound size={16} />
                      <span>Account settings</span>
                      <ChevronRight size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate("settings", { section: "security" })
                      }
                    >
                      <ShieldCheck size={16} />
                      <span>Security & sessions</span>
                      <ChevronRight size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate("settings", { section: "appearance" })
                      }
                    >
                      <SlidersHorizontal size={16} />
                      <span>Reading & accessibility</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="ab-quick-appearance">
                    <b>Appearance</b>
                    <div role="group" aria-label="Display mode">
                      {[
                        ["light", "Light", Sun],
                        ["dark", "Dark", Moon],
                        ["system", "System", Monitor],
                      ].map(([value, label, Icon]) => (
                        <button
                          type="button"
                          key={value}
                          aria-pressed={(theme || "system") === value}
                          onClick={() => setTheme(value)}
                        >
                          <Icon size={16} />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <footer>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        void logout();
                      }}
                    >
                      <LogOut size={16} /> Sign out
                    </button>
                  </footer>
                </section>
              )}
            </div>
          </div>
        </header>
        {mobileSearchOpen && (
          <div
            className="ab-mobile-searchbar"
            ref={mobileSearchbarRef}
            role="search"
          >
            {searchInput(true)}
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              className="ab-search-close"
            >
              Done
            </button>
          </div>
        )}
        {busy && (
          <div className="ab-operation-state" role="status">
            <span className="ab-operation-pulse" />
            <span>Updating your workspace…</span>
          </div>
        )}
        {error && <div className="ab-workspace-error"><StatusNotice tone="error" title="Action needs attention" onDismiss={() => setError("")}>{error}</StatusNotice></div>}
        {notice && <div className="ab-toast-region"><WorkspaceToast key={notice} message={notice} action={noticeAction} onDismiss={() => setNotice("")} onError={setError} /></div>}
        <main
          className="ab-content"
          id="workspace-content"
          ref={contentMotionRef}
          tabIndex={-1}
          data-page={page}
        >
          <WorkspacePageRoutes workspace={workspace} />
        </main>
        <footer className="ab-workspace-footer">
          <span>AcadBud</span>
          <span>{roleLabels[role]}</span>
          <LegalLinks />
        </footer>
      </div>
    </div>
  );
}
