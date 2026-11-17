import { useEffect, useState } from "react";

const NOTIFICATION_PAGE_SIZE = 50;

export function useInbox({
  notifications,
  notificationsLoading,
  notificationsError,
  markRead,
  runAction,
  workspaceApi,
  loadNotifications,
}) {
  const [olderNotifications, setOlderNotifications] = useState([]);
  const [olderNotificationsLoading, setOlderNotificationsLoading] =
    useState(false);
  const [olderNotificationsError, setOlderNotificationsError] = useState("");
  const [hasMoreNotifications, setHasMoreNotifications] = useState(false);
  const [paginationInitialized, setPaginationInitialized] = useState(false);
  const [notificationOffset, setNotificationOffset] = useState(null);
  useEffect(() => {
    if (
      !paginationInitialized &&
      !notificationsLoading &&
      !notificationsError
    ) {
      setNotificationOffset(notifications.length);
      setHasMoreNotifications(notifications.length >= NOTIFICATION_PAGE_SIZE);
      setPaginationInitialized(true);
    }
  }, [
    paginationInitialized,
    notificationsLoading,
    notificationsError,
    notifications.length,
  ]);
  const allNotifications = [
    ...new Map(
      [...notifications, ...olderNotifications].map((item) => [
        String(item.id),
        item,
      ]),
    ).values(),
  ];
  const unread = allNotifications.filter((n) => !n.read_at);
  async function loadOlderNotifications() {
    if (olderNotificationsLoading || !hasMoreNotifications) return;
    setOlderNotificationsLoading(true);
    setOlderNotificationsError("");
    try {
      const offset = notificationOffset ?? notifications.length;
      const page = await workspaceApi.notifications.list({
        limit: NOTIFICATION_PAGE_SIZE,
        offset,
      });
      const rows = Array.isArray(page) ? page : [];
      const known = new Set(
        [...notifications, ...olderNotifications].map((item) =>
          String(item.id),
        ),
      );
      setOlderNotifications((current) => [
        ...current,
        ...rows.filter((item) => !known.has(String(item.id))),
      ]);
      setNotificationOffset(offset + rows.length);
      setHasMoreNotifications(rows.length >= NOTIFICATION_PAGE_SIZE);
    } catch (error) {
      setOlderNotificationsError(
        error?.message || "Older notifications could not be loaded.",
      );
    } finally {
      setOlderNotificationsLoading(false);
    }
  }
  async function markNotificationRead(item) {
    const saved = await markRead(item);
    if (
      saved &&
      olderNotifications.some((entry) => String(entry.id) === String(item.id))
    ) {
      const readAt = new Date().toISOString();
      setOlderNotifications((current) =>
        current.map((entry) =>
          String(entry.id) === String(item.id)
            ? { ...entry, read_at: entry.read_at || readAt }
            : entry,
        ),
      );
    }
  }
  async function markAllNotificationsRead() {
    const saved = await runAction(async () => {
      await workspaceApi.notifications.markAllRead();
      await loadNotifications();
    }, "All notifications marked as read.");
    if (saved) {
      const readAt = new Date().toISOString();
      setOlderNotifications((current) =>
        current.map((item) => ({ ...item, read_at: item.read_at || readAt })),
      );
    }
  }
  return {
    allNotifications,
    unread,
    olderNotificationsLoading,
    olderNotificationsError,
    hasMoreNotifications,
    loadOlderNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  };
}
