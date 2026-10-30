import Select from "@/components/ui/Select.jsx";
import { useState } from "react";
import { EmptyState, PanelHeader } from "@/components/shared/Primitives.jsx";
import { formatDateTime } from "@/lib/format.js";

export function AnnouncementsPage({
  announcements,
  notifications,
  context,
  onPublish,
  onRead,
  onReadAll,
}) {
  const unread = notifications.filter((n) => !n.read_at);
  const [showComposer, setShowComposer] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState("unread");
  const [announcementScope, setAnnouncementScope] = useState("all");
  const [announcementSearch, setAnnouncementSearch] = useState("");
  const visibleNotifications =
    notificationFilter === "unread" ? unread : notifications;
  const normalizedAnnouncementSearch = announcementSearch
    .trim()
    .toLocaleLowerCase();
  const visibleAnnouncements = announcements.filter((announcement) => {
    const scopeMatches =
      announcementScope === "all" ||
      announcement.audience_scope === announcementScope;
    const textMatches =
      !normalizedAnnouncementSearch ||
      `${announcement.title} ${announcement.body}`
        .toLocaleLowerCase()
        .includes(normalizedAnnouncementSearch);
    return scopeMatches && textMatches;
  });
  const targets = [
    ...new Map(
      [
        ...(context?.classes || []).filter((c) => c.role === "cr"),
        ...(context?.faculty_assignments || []).map((a) => ({
          cohort_id: a.cohort_id,
          branch: a.branch,
          admission_year: a.admission_year,
          college_name: a.college_name,
          role: "faculty",
        })),
      ].map((c) => [c.cohort_id, c]),
    ).values(),
  ];
  return (
    <div className="page-stack announcements-page nook-page-rebuild" data-workspace="announcements">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">CLASS UPDATES</span>
          <h2>Stay in the loop.</h2>
          <p>
            Announcements are scoped to your college/class. Notifications are
            private to your account.
          </p>
        </div>
        <div className="button-row">
          {targets.length > 0 && (
            <button
              className="btn btn-primary"
              onClick={() => setShowComposer(!showComposer)}
            >
              ＋ New announcement
            </button>
          )}
          <button
            className="btn btn-quiet"
            onClick={onReadAll}
            disabled={!unread.length}
          >
            Mark all read
          </button>
        </div>
      </div>
      {showComposer && (
        <form
          className="panel announcement-composer"
          onSubmit={async (e) => {
            if (await onPublish(e)) setShowComposer(false);
          }}
        >
          <h2>Publish to your class</h2>
          <p className="muted">
            Your announcement will be visible to the selected cohort and create
            in-app notifications.
          </p>
          <label className="field-label">
            Class
            <Select name="cohort_id" required>
              {targets.map((c) => (
                <option key={c.cohort_id} value={c.cohort_id}>
                  {c.college_name} · {c.branch} · intake {c.admission_year}
                </option>
              ))}
            </Select>
          </label>
          <label className="field-label">
            Title
            <input
              name="title"
              maxLength="180"
              required
              placeholder="e.g. Lab submission update"
            />
          </label>
          <label className="field-label">
            Message
            <textarea
              name="body"
              maxLength="20000"
              rows="4"
              required
              placeholder="Write the details for your class…"
            />
          </label>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => setShowComposer(false)}
            >
              Cancel
            </button>
            <button className="btn btn-primary">Publish announcement</button>
          </div>
        </form>
      )}
      <section className="panel announcements-list-panel">
        <PanelHeader
          title="Announcements"
          subtitle={`${announcements.length} available`}
        />
        {announcements.length > 0 && (
          <div className="announcement-tools">
            <label className="announcement-search">
              <input
                type="search"
                aria-label="Search announcements"
                value={announcementSearch}
                onChange={(event) => setAnnouncementSearch(event.target.value)}
                placeholder="Search announcements"
              />
            </label>
            <div
              className="announcement-scope-filter"
              role="group"
              aria-label="Filter announcement audience"
            >
              {[
                ["all", "All"],
                ["cohort", "My class"],
                ["college", "College-wide"],
              ].map(([scope, label]) => (
                <button
                  type="button"
                  key={scope}
                  className={announcementScope === scope ? "active" : ""}
                  aria-pressed={announcementScope === scope}
                  onClick={() => setAnnouncementScope(scope)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {visibleAnnouncements.length ? (
          visibleAnnouncements.map((a) => (
            <article className="announcement-card" key={a.id}>
              <div className="announcement-icon" aria-hidden="true">
                ◉
              </div>
              <div>
                <div className="announcement-meta">
                  <span>
                    {a.audience_scope === "college"
                      ? "College-wide"
                      : "Class announcement"}
                  </span>
                  <span>{formatDateTime(a.published_at || a.created_at)}</span>
                </div>
                <h3>{a.title}</h3>
                <p>{a.body}</p>
              </div>
            </article>
          ))
        ) : (
          <EmptyState
            title={
              announcements.length
                ? "No matching announcements"
                : "No announcements yet"
            }
            text={
              announcements.length
                ? "Try another audience filter or search term."
                : "When your class representative or faculty posts an update, it will appear here."
            }
            action={
              announcements.length &&
              (announcementScope !== "all" || announcementSearch)
                ? "Clear filters"
                : undefined
            }
            onAction={() => {
              setAnnouncementScope("all");
              setAnnouncementSearch("");
            }}
          />
        )}
      </section>
      <section className="panel notifications-list-panel">
        <PanelHeader
          title="Your notifications"
          subtitle={`${unread.length} unread · latest ${notifications.length}`}
        />
        <div
          className="notification-tools"
          role="group"
          aria-label="Filter notifications"
        >
          <button
            type="button"
            className={notificationFilter === "unread" ? "active" : ""}
            aria-pressed={notificationFilter === "unread"}
            onClick={() => setNotificationFilter("unread")}
          >
            Unread <span>{unread.length}</span>
          </button>
          <button
            type="button"
            className={notificationFilter === "all" ? "active" : ""}
            aria-pressed={notificationFilter === "all"}
            onClick={() => setNotificationFilter("all")}
          >
            All <span>{notifications.length}</span>
          </button>
        </div>
        {visibleNotifications.length ? (
          visibleNotifications.map((n) => (
            <div
              className={`notification-row ${n.read_at ? "read" : "unread"}`}
              key={n.id}
            >
              <span className="notification-dot" aria-hidden="true" />
              <div>
                <b>{n.title}</b>
                <p>{n.body}</p>
                <small>{formatDateTime(n.created_at)}</small>
              </div>
              {!n.read_at && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => onRead(n)}
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        ) : (
          <EmptyState
            title={
              notificationFilter === "unread" && notifications.length
                ? "All caught up"
                : "No notifications yet"
            }
            text={
              notificationFilter === "unread" && notifications.length
                ? "You have read all notifications in your inbox."
                : "New deadline and class updates will appear here."
            }
            action={
              notificationFilter === "unread" && notifications.length
                ? "View all"
                : undefined
            }
            onAction={() => setNotificationFilter("all")}
          />
        )}
      </section>
    </div>
  );
}
