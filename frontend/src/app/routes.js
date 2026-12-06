export const PAGE_PATHS = Object.freeze({
  home: "/home",
  subjects: "/subjects",
  papers: "/papers",
  deadlines: "/deadlines",
  planner: "/planner",
  announcements: "/announcements",
  ai: "/ai",
  imports: "/imports",
  "question-bank": "/question-bank",
  admin: "/admin",
  bookmarks: "/bookmarks",
  flashcards: "/flashcards",
  "quiz-lab": "/quiz-lab",
  classroom: "/classroom",
  settings: "/settings",
});

const FIXED_PATH_PAGES = new Map(
  Object.entries(PAGE_PATHS)
    .filter(([page]) => !["subjects", "papers"].includes(page))
    .map(([page, path]) => [path, page]),
);

export function pageFromPath(pathname) {
  const path = pathname.replace(/\/$/, "") || "/";
  if (path === "/") return "home";
  if (/^\/subjects(?:\/[^/]+)?$/.test(path)) return "subjects";
  if (/^\/papers(?:\/[^/]+(?:\/[^/]+)?)?$/.test(path)) return "papers";
  if (/^\/planner(?:\/[^/]+)?$/.test(path)) return "planner";
  if (/^\/quiz-lab(?:\/[^/]+)?$/.test(path)) return "quiz-lab";
  return FIXED_PATH_PAGES.get(path) || null;
}

export function pathForPage(page) {
  return PAGE_PATHS[page] || PAGE_PATHS.home;
}

export function studySelectionFromSearch(search) {
  const params = new URLSearchParams(search);
  return {
    subjectId: params.get("subject_id") || "",
    topicId: params.get("topic_id") || "",
    category: params.get("category") || "pyq",
  };
}

export function studySelectionFromLocation(pathname, search) {
  const pathMatch = pathname.match(
    /^\/(?:subjects|papers|planner)(?:\/([^/]+))?(?:\/([^/]+))?\/?$/,
  );
  const fromSearch = studySelectionFromSearch(search);
  return {
    subjectId: pathMatch?.[1] || fromSearch.subjectId,
    topicId: pathMatch?.[2] || fromSearch.topicId,
    category: fromSearch.category,
  };
}

export function mergeStudySearch(search, patch = {}) {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === "") params.delete(key);
    else params.set(key, String(value));
  }
  return params.toString();
}

/** Build canonical study paths while keeping category as a query filter. */
export function locationForPage(
  page,
  currentSearch = "",
  queryPatch,
  currentPath = "",
) {
  const isStudyPage = ["subjects", "papers", "planner"].includes(page);
  if (!isStudyPage) {
    if (page === "quiz-lab") {
      const allowedKeys = new Set(["subject_id", "topic_id", "source", "category", "search", "exam_year"]);
      const params = new URLSearchParams();
      const currentParams = new URLSearchParams(currentSearch);
      for (const key of allowedKeys) {
        const value = queryPatch && Object.hasOwn(queryPatch, key)
          ? queryPatch[key]
          : (currentPath.replace(/\/$/, "") === "/quiz-lab" ? currentParams.get(key) : null);
        if (value != null && value !== "") params.set(key, String(value));
      }
      const search = params.toString();
      return { pathname: pathForPage(page), search: search ? `?${search}` : "" };
    }
    if (page === "settings") {
      const allowed = new Set(["account", "security", "study", "notifications", "appearance", "academic", "teaching", "institution", "privacy", "service"]);
      const requested = queryPatch && Object.hasOwn(queryPatch, "section")
        ? queryPatch.section
        : (currentPath.replace(/\/$/, "") === "/settings" ? new URLSearchParams(currentSearch).get("section") : null);
      const params = new URLSearchParams();
      if (allowed.has(requested)) params.set("section", requested);
      return { pathname: "/settings", search: params.size ? `?${params}` : "" };
    }
    // Platform-admin workstreams use a small, explicit deep-link contract.
    // Keep this state when opening the control room, but never carry arbitrary
    // query parameters from a different workspace into a privileged route.
    if (page === "admin") {
      const allowedSections = new Set([
        "requests", "institutions", "curriculum", "invitations", "users", "contributors", "audit",
      ]);
      const currentParams = new URLSearchParams(currentSearch);
      const requestedSection = queryPatch && Object.hasOwn(queryPatch, "section")
        ? queryPatch.section
        : (currentPath.replace(/\/$/, "") === "/admin" ? currentParams.get("section") : null);
      const params = new URLSearchParams();
      if (allowedSections.has(String(requestedSection || ""))) {
        params.set("section", String(requestedSection));
      }
      const search = params.toString();
      return { pathname: pathForPage(page), search: search ? `?${search}` : "" };
    }
    return { pathname: pathForPage(page), search: "" };
  }

  const selection = studySelectionFromLocation(currentPath, currentSearch);
  for (const [key, value] of Object.entries(queryPatch || {})) {
    const target = {
      subject_id: "subjectId",
      topic_id: "topicId",
      category: "category",
    }[key];
    if (target) selection[target] = value == null ? "" : String(value);
  }

  const params = new URLSearchParams(currentSearch);
  params.delete("subject_id");
  for (const key of ["picker","bank","paper","unit","pg","read","q","sort","yr","marks","saved","view"]) {
    if (page !== "papers" || (queryPatch && Object.hasOwn(queryPatch, key))) {
      params.delete(key);
      if (page === "papers" && queryPatch?.[key]) params.set(key, String(queryPatch[key]));
    }
  }
  params.delete("topic_id");
  if (!selection.category || selection.category === "pyq")
    params.delete("category");
  else params.set("category", selection.category);

  let pathname = pathForPage(page);
  if (page === "subjects" && selection.subjectId) {
    pathname = `${pathname}/${encodeURIComponent(selection.subjectId)}`;
    // Preserve the selected topic as a query parameter so the syllabus can
    // restore the user's place when returning from Question Lab.
    if (selection.topicId) params.set("topic_id", selection.topicId);
  }
  if (page === "papers" && selection.subjectId) {
    pathname = `${pathname}/${encodeURIComponent(selection.subjectId)}`;
    if (selection.topicId)
      pathname = `${pathname}/${encodeURIComponent(selection.topicId)}`;
  }
  if (page === "planner" && selection.subjectId)
    pathname = `${pathname}/${encodeURIComponent(selection.subjectId)}`;
  const search = params.toString();
  return { pathname, search: search ? `?${search}` : "" };
}
