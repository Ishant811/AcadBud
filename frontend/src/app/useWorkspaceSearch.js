import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { locationForPage } from "./routes.js";

const EMPTY_RESULTS = { subjects: [], topics: [], questions: [] };

/** Owns global search input state and cached server results. */
export function useWorkspaceSearch({
  searchApi,
  token,
  user,
  paperCategory,
  navigate,
  locationSearch,
  setMobileSearchOpen,
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const queryText = search.trim();

  useEffect(() => {
    const nextValue = queryText.length >= 2 ? queryText : "";
    const timer = window.setTimeout(
      () => setDebouncedSearch(nextValue),
      queryText.length >= 2 ? 220 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [queryText]);

  const searchQuery = useQuery({
    queryKey: ["global-search", debouncedSearch, paperCategory],
    queryFn: () => searchApi.search(debouncedSearch, paperCategory),
    enabled: Boolean(token && user && debouncedSearch.length >= 2),
    staleTime: 15_000,
    retry: false,
  });
  const isWaitingForDebounce =
    queryText.length >= 2 && queryText !== debouncedSearch;
  const searchResults =
    isWaitingForDebounce || queryText.length < 2
      ? EMPTY_RESULTS
      : (searchQuery.data ?? EMPTY_RESULTS);
  const searchLoading = isWaitingForDebounce || searchQuery.isFetching;
  const searchError = Boolean(
    queryText.length >= 2 &&
    !isWaitingForDebounce &&
    searchQuery.isError,
  );
  const retrySearch = useCallback(async () => {
    const result = await searchQuery.refetch();
    if (result.error) throw result.error;
    return result.data;
  }, [searchQuery.refetch]);

  const clearSearch = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");
  }, []);

  const openSearchResult = useCallback(
    (result, kind) => {
      setMobileSearchOpen(false);
      clearSearch();
      const queryPatch =
        kind === "subject"
          ? { subject_id: result.id, topic_id: null, category: null }
          : {
              subject_id: result.subject_id,
              topic_id: result.topic_id ?? result.id,
              category: result.category || paperCategory,
            };
      const targetPage = kind === "subject" ? "subjects" : "papers";
      navigate(locationForPage(targetPage, locationSearch, queryPatch));
    },
    [clearSearch, locationSearch, navigate, paperCategory, setMobileSearchOpen],
  );

  return {
    clearSearch,
    openSearchResult,
    search,
    searchLoading,
    searchError,
    retrySearch,
    searchResults,
    setSearch,
  };
}
