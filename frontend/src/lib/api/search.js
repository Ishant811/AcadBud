export function createSearchApi(api) {
  return {
    search: (query, category, limit = 6) => {
      const params = new URLSearchParams({
        q: query,
        category,
        limit: String(limit),
      });
      return api(`/search?${params.toString()}`);
    },
  };
}
