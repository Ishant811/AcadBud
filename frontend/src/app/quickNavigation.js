const PAGE_ALIASES = {
  home: "dashboard overview next moves progress",
  subjects: "syllabus curriculum course subjects topics unit map",
  papers: "question lab questions practice pyq previous year papers",
  "quiz-lab": "quiz assessment timed test mock exam results history",
  classroom: "classroom assessment assignments faculty cohorts scores submissions",
  deadlines: "commitments due assignments upcoming reminders",
  planner: "study calendar schedule plan sessions",
  announcements: "campus wire announcements notifications class updates",
  ai: "study companion assistant explain help concepts",
  imports: "paper intake pdf import extraction review",
  bookmarks: "revision queue saved questions bookmarks spaced repetition due review",
  flashcards: "flashcards flash card flash cards study cards recall review",
  settings: "preferences appearance themes light dark display account",
  admin: "control room administration access curriculum",
  "question-bank": "question authoring bank catalogue verification",
};

export function matchQuickNavigation(query, groups, limit = 4) {
  const normalized = String(query || "").trim().toLocaleLowerCase();
  if (normalized.length < 2 || !Array.isArray(groups)) return [];
  const seen = new Set();
  const matches = [];
  for (const group of groups) {
    for (const item of group?.items || []) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      const label = String(item.label || item.id).toLocaleLowerCase();
      const id = String(item.id).replaceAll("-", " ").toLocaleLowerCase();
      const aliases = PAGE_ALIASES[item.id] || "";
      const haystack = `${label} ${id} ${aliases}`;
      if (!haystack.includes(normalized)) continue;
      const rank = label.includes(normalized) ? 0 : id.includes(normalized) ? 1 : 2;
      matches.push({ ...item, rank, group: group.label || "Workspace" });
    }
  }
  return matches.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label)).slice(0, Math.max(0, limit));
}
