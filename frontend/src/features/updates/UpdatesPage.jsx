import { useState } from "react";
import {
  ArrowDownRight,
  Check,
  CheckCircle2,
  CircleAlert,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";
import {
  PageHeader,
  Action,
  Surface,
  Eyebrow,
  BlankSlate,
  StaleDataNotices,
  Field,
} from "@/components/workspace/WorkspacePageUI.jsx";
import { formatDateTime } from "@/lib/format.js";
import { useInbox } from "./useInbox.js";

export default function UpdatesPage({ workspace: w }) {
  const {
    announcements = [],
    announcementsLoading,
    announcementsError,
    announcementsStale,
    retryAnnouncements,
    notifications = [],
    notificationsLoading,
    notificationsError,
    notificationsStale,
    retryNotifications,
    context,
    publishAnnouncement,
    markRead,
    runAction,
    workspaceApi,
    loadNotifications,
  } = w;
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState("all");
  const [noteFilter, setNoteFilter] = useState(
    w.preferences?.inbox_default || "unread",
  );
  const [compose, setCompose] = useState(false);
  const {
    allNotifications,
    unread,
    olderNotificationsLoading,
    olderNotificationsError,
    hasMoreNotifications,
    loadOlderNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useInbox({
    notifications,
    notificationsLoading,
    notificationsError,
    markRead,
    runAction,
    workspaceApi,
    loadNotifications,
  });
  const targets = [
    ...new Map(
      [
        ...(context?.classes || []).filter((c) => c.role === "cr"),
        ...(context?.faculty_assignments || []).map((a) => ({
          ...a,
          cohort_id: a.cohort_id,
        })),
      ].map((item) => [String(item.cohort_id), item]),
    ).values(),
  ];
  const visible = announcements.filter(
    (item) =>
      (scope === "all" || item.audience_scope === scope) &&
      `${item.title} ${item.body}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const visibleNotes = noteFilter === "unread" ? unread : allNotifications;
  return (
    <div className="fresh-workspace ab-updates" data-workspace="campus-wire">
      <PageHeader
        page="announcements"
        title="Announcements"
        description="Class notices, college updates and your personal inbox."
        actions={
          targets.length > 0 && (
            <Action
              onClick={() => setCompose(!compose)}
              ariaExpanded={compose}
              ariaControls="announcement-composer"
            >
              <Plus size={16} /> Write an update
            </Action>
          )
        }
      />
      <StaleDataNotices
        items={[
          {
            stale: announcementsStale,
            label: "announcements",
            retry: retryAnnouncements,
          },
          {
            stale: notificationsStale,
            label: "notifications",
            retry: retryNotifications,
          },
        ]}
      />
      {compose && (
        <Surface className="ab-update-composer" id="announcement-composer">
          <header className="fresh-section-title">
            <div>
              <Eyebrow>NEW ANNOUNCEMENT</Eyebrow>
              <h2>Keep your class in the loop</h2>
              <p>Your message will be visible to the selected class.</p>
            </div>
            <Action
              variant="icon"
              ariaLabel="Close announcement composer"
              onClick={() => setCompose(false)}
              disabled={w.busy}
            >
              <X size={17} />
            </Action>
          </header>
          <form
            onSubmit={async (event) => {
              if (await publishAnnouncement(event)) setCompose(false);
            }}
          >
            <fieldset disabled={w.busy}>
              <div className="ab-composer-fields">
                <Field label="Publish to">
                  <WorkspaceSelect
                    aria-label="Class"
                    name="cohort_id"
                    defaultValue={targets[0]?.cohort_id || ""}
                    required
                  >
                    {targets.map((item) => (
                      <option key={item.cohort_id} value={item.cohort_id}>
                        {[item.college_name, item.branch, item.admission_year]
                          .filter(Boolean)
                          .join(" / ") || "Assigned class"}
                      </option>
                    ))}
                  </WorkspaceSelect>
                </Field>
                <Field label="Headline">
                  <input
                    name="title"
                    maxLength="180"
                    required
                    placeholder="What does your class need to know?"
                  />
                </Field>
              </div>
              <Field label="Message">
                <textarea
                  name="body"
                  rows="6"
                  maxLength="20000"
                  required
                  placeholder="Include the details, dates and any action students need to take."
                />
              </Field>
              <div className="fresh-form-actions">
                <Action type="submit" disabled={w.busy}>
                  <MessageSquareText size={15} />
                  {w.busy ? "Publishing..." : "Publish announcement"}
                </Action>
                <Action
                  variant="quiet"
                  onClick={() => setCompose(false)}
                  disabled={w.busy}
                >
                  Cancel
                </Action>
              </div>
            </fieldset>
          </form>
        </Surface>
      )}
      <div className="ab-updates-layout">
        <section
          className="ab-announcement-feed"
          aria-labelledby="announcement-feed-heading"
        >
          <header className="ab-feed-heading">
            <div>
              <Eyebrow>NOTICEBOARD</Eyebrow>
              <h2 id="announcement-feed-heading">Latest updates</h2>
            </div>
            <span className="ab-feed-count">
              {announcementsLoading
                ? "Loading"
                : announcementsError
                  ? "Unavailable"
                  : `${visible.length} of ${announcements.length} updates`}
            </span>
          </header>
          <div className="ab-feed-toolbar">
            <div
              className="ab-update-filters"
              role="group"
              aria-label="Announcement audience"
            >
              {[
                ["all", "All updates"],
                ["cohort", "My class"],
                ["college", "College"],
              ].map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  className={scope === id ? "is-active" : ""}
                  onClick={() => setScope(id)}
                  aria-pressed={scope === id}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="ab-update-search">
              <Search size={16} aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search announcements"
                aria-label="Search announcements"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear announcement search"
                >
                  <X size={14} />
                </button>
              )}
            </label>
          </div>
          <div className="ab-announcement-list">
            {announcementsLoading ? (
              <WorkspaceLoading variant="list" label="Loading announcements" />
            ) : announcementsError ? (
              <BlankSlate
                icon={CircleAlert}
                title="Announcements unavailable"
                body="We could not load your class updates."
                action={
                  <Action
                    variant="outline"
                    onClick={() => {
                      void retryAnnouncements().catch(() => {});
                    }}
                  >
                    Retry announcements <RefreshCw size={14} />
                  </Action>
                }
              />
            ) : visible.length ? (
              visible.map((item) => (
                <article className="ab-announcement" key={item.id}>
                  <header>
                    <span
                      className={`ab-audience-label${item.audience_scope === "college" ? " is-college" : ""}`}
                    >
                      <span aria-hidden="true" />
                      {item.audience_scope === "college"
                        ? "College-wide"
                        : "Class update"}
                    </span>
                    <time dateTime={item.published_at || item.created_at}>
                      {formatDateTime(item.published_at || item.created_at)}
                    </time>
                  </header>
                  <h3>{item.title}</h3>
                  <div className="ab-announcement-message">{item.body}</div>
                </article>
              ))
            ) : (
              <BlankSlate
                icon={MessageSquareText}
                title={
                  announcements.length
                    ? "No matching updates"
                    : "Your noticeboard is clear"
                }
                body={
                  announcements.length
                    ? "Try another search or audience filter."
                    : "Published class and college announcements will appear here."
                }
                action={
                  search || scope !== "all" ? (
                    <Action
                      variant="quiet"
                      onClick={() => {
                        setSearch("");
                        setScope("all");
                      }}
                    >
                      Clear filters
                    </Action>
                  ) : null
                }
              />
            )}
          </div>
        </section>
        <aside className="ab-inbox" aria-labelledby="personal-inbox-heading">
          <header className="ab-inbox-heading">
            <span className="ab-inbox-symbol">
              <MessageSquareText size={19} />
            </span>
            <div>
              <h2 id="personal-inbox-heading">Your inbox</h2>
              <p>Personal notifications</p>
            </div>
            {!notificationsLoading && !notificationsError && (
              <span
                className="ab-inbox-count"
                title="Unread notifications loaded in this view"
              >
                {unread.length}
              </span>
            )}
          </header>
          <div className="ab-inbox-controls">
            <div
              className="ab-update-filters"
              role="group"
              aria-label="Inbox filter"
            >
              <button
                type="button"
                className={noteFilter === "unread" ? "is-active" : ""}
                aria-pressed={noteFilter === "unread"}
                onClick={() => setNoteFilter("unread")}
              >
                Unread
              </button>
              <button
                type="button"
                className={noteFilter === "all" ? "is-active" : ""}
                aria-pressed={noteFilter === "all"}
                onClick={() => setNoteFilter("all")}
              >
                All
              </button>
            </div>
            <button
              className="ab-inbox-read-all"
              type="button"
              onClick={markAllNotificationsRead}
              disabled={
                w.busy ||
                notificationsLoading ||
                notificationsError ||
                (!unread.length && !hasMoreNotifications)
              }
            >
              Mark all read
            </button>
          </div>
          <div className="ab-inbox-list">
            {notificationsLoading ? (
              <WorkspaceLoading variant="list" label="Loading your inbox" />
            ) : notificationsError ? (
              <BlankSlate
                icon={CircleAlert}
                title="Inbox unavailable"
                body="Your personal notifications could not be loaded."
                action={
                  <Action
                    variant="outline"
                    onClick={() => {
                      void retryNotifications().catch(() => {});
                    }}
                  >
                    Retry inbox <RefreshCw size={14} />
                  </Action>
                }
              />
            ) : visibleNotes.length ? (
              visibleNotes.map((item) => (
                <article
                  className={`ab-inbox-item${item.read_at ? " is-read" : ""}`}
                  key={item.id}
                >
                  <span
                    className="ab-inbox-dot"
                    role="img"
                    aria-label={item.read_at ? "Read" : "Unread"}
                  />
                  <div>
                    <h3>{item.title}</h3>
                    {item.body && <p>{item.body}</p>}
                    <footer>
                      <time dateTime={item.created_at}>
                        {formatDateTime(item.created_at)}
                      </time>
                      {!item.read_at && (
                        <button
                          type="button"
                          disabled={w.busy}
                          onClick={() => markNotificationRead(item)}
                          aria-label={`Mark ${item.title} as read`}
                        >
                          <Check size={13} /> Mark read
                        </button>
                      )}
                    </footer>
                  </div>
                </article>
              ))
            ) : (
              <BlankSlate
                icon={CheckCircle2}
                title={
                  noteFilter === "unread"
                    ? "You're all caught up"
                    : "Inbox is empty"
                }
                body={
                  noteFilter === "unread"
                    ? "No unread notifications in your loaded inbox."
                    : "Personal notifications will appear here."
                }
              />
            )}
          </div>
          {!notificationsLoading &&
            !notificationsError &&
            allNotifications.length > 0 && (
              <footer className="ab-inbox-pagination">
                <small>{allNotifications.length} notifications loaded</small>
                {olderNotificationsError && (
                  <p className="fresh-inline-error" role="alert">
                    {olderNotificationsError}
                  </p>
                )}
                {hasMoreNotifications ? (
                  <Action
                    variant="outline"
                    onClick={loadOlderNotifications}
                    disabled={olderNotificationsLoading}
                  >
                    {olderNotificationsLoading ? (
                      <>
                        <RefreshCw size={14} /> Loading older notifications...
                      </>
                    ) : (
                      <>
                        Load older notifications <ArrowDownRight size={14} />
                      </>
                    )}
                  </Action>
                ) : (
                  <small>
                    You have reached the oldest available notification.
                  </small>
                )}
              </footer>
            )}
        </aside>
      </div>
    </div>
  );
}
