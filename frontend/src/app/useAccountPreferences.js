import { useLayoutEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

export const DEFAULT_PREFERENCES = Object.freeze({
  reading_size: "standard",
  motion: "system",
  study_items_per_day: 2,
  quiz_question_count: 10,
  quiz_duration_minutes: 20,
  inbox_default: "unread",
  show_announcement_alerts: true,
  show_deadline_alerts: true,
  assessment_duration_minutes: 30,
  assessment_attempt_limit: 1,
  assessment_publish_immediately: false,
});

export function useAccountPreferences(accountApi, userId) {
  const queryClient = useQueryClient();
  const key = ["account-preferences", userId];
  const query = useQuery({
    queryKey: key,
    queryFn: accountApi.getPreferences,
    enabled: Boolean(userId),
    staleTime: 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const preferences =
    userId && query.data
      ? { ...DEFAULT_PREFERENCES, ...query.data }
      : DEFAULT_PREFERENCES;
  useLayoutEffect(() => {
    document.documentElement.dataset.readingSize = preferences.reading_size;
    document.documentElement.dataset.motionPreference = preferences.motion;
  }, [preferences.reading_size, preferences.motion]);
  async function savePreferences(patch) {
    const saved = await accountApi.savePreferences(patch);
    queryClient.setQueryData(key, saved);
    return saved;
  }
  return {
    preferences,
    preferencesLoading:
      Boolean(userId) &&
      query.isPending &&
      !query.errorUpdatedAt &&
      !query.dataUpdatedAt,
    preferencesError:
      query.error?.message ||
      (query.isFetching && !query.data && query.errorUpdatedAt
        ? "Reloading your saved preferences…"
        : ""),
    retryPreferences: query.refetch,
    savePreferences,
  };
}
