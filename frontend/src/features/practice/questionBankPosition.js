export function memoryKey(w) {
  if (!w.user?.id) return null;
  return JSON.stringify(["bank-position", w.user.id, w.activeCohortId || "public",
    w.versionedSyllabus?.syllabus_version?.id, w.versionedSyllabus?.semester]);
}

export function preference(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; }
  catch { return {}; }
}

export function rememberUnit(key, subject, unit) {
  if (!key) return;
  const old = preference(key);
  try {
    localStorage.setItem(key, JSON.stringify({ subject, units: { ...old.units, [subject]: unit } }));
  } catch { /* Browsing still works when storage is unavailable. */ }
}
