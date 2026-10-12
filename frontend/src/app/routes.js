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
  if (!isStudyPage) return { pathname: pathForPage(page), search: "" };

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
  params.delete("topic_id");
  if (!selection.category || selection.category === "pyq")
    params.delete("category");
  else params.set("category", selection.category);

  let pathname = pathForPage(page);
  if (page === "subjects" && selection.subjectId)
    pathname = `${pathname}/${encodeURIComponent(selection.subjectId)}`;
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
