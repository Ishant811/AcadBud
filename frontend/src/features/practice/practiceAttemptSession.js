import { readSessionValue, removeSessionValue, writeSessionValue } from "../../lib/sessionStorage.js";

const STORAGE_VERSION = 1;
const MAX_QUESTIONS = 200;
const MAX_OPTION_KEYS = 12;
const MAX_DRAFT_LENGTH = 8000;
const EMPTY_ATTEMPTS = Object.freeze({ selections: {}, drafts: {} });

export function practiceAttemptStorageKey({ userId, subjectId, topicId, category = "pyq" } = {}) {
  if (userId == null || String(userId).trim() === "" || subjectId == null || String(subjectId).trim() === "" || topicId == null || String(topicId).trim() === "") return "";
  const segment = (value) => encodeURIComponent(String(value).trim()).slice(0, 120);
  const safeCategory = category === "practice" ? "practice" : "pyq";
  return `acadbud_practice_attempts_v${STORAGE_VERSION}:${segment(userId)}:${segment(subjectId)}:${segment(topicId)}:${safeCategory}`;
}

function validQuestionMap(value, mode) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.entries(value).slice(0, MAX_QUESTIONS).reduce((result, [questionId, entry]) => {
    if (!questionId || questionId.length > 120) return result;
    if (mode === "selections") {
      if (!Array.isArray(entry)) return result;
      const keys = [...new Set(entry.map((key) => String(key ?? "").trim()).filter((key) => key && key.length <= 24))].slice(0, MAX_OPTION_KEYS);
      if (keys.length) result[questionId] = keys;
    } else if (typeof entry === "string" && entry.trim()) {
      result[questionId] = entry.slice(0, MAX_DRAFT_LENGTH);
    }
    return result;
  }, {});
}

export function normalizePracticeAttempts(value) {
  if (!value || typeof value !== "object" || value.version !== STORAGE_VERSION) return { selections: {}, drafts: {} };
  return {
    selections: validQuestionMap(value.selections, "selections"),
    drafts: validQuestionMap(value.drafts, "drafts"),
  };
}

export function readPracticeAttempts(key, storage) {
  if (!key) return { ...EMPTY_ATTEMPTS };
  try {
    const raw = readSessionValue(key, null, storage);
    return raw ? normalizePracticeAttempts(JSON.parse(raw)) : { selections: {}, drafts: {} };
  } catch {
    return { selections: {}, drafts: {} };
  }
}

export function writePracticeAttempts(key, selections, drafts, storage) {
  if (!key) return false;
  // Deliberately persist attempts only. Protected answer keys, solutions, grading
  // results, auth tokens, and other question data never enter this local snapshot.
  const normalized = normalizePracticeAttempts({ version: STORAGE_VERSION, selections, drafts });
  try {
    return writeSessionValue(key, JSON.stringify({ version: STORAGE_VERSION, ...normalized }), storage);
  } catch {
    return false;
  }
}

export function clearPracticeAttempts(key, storage) {
  if (!key) return false;
  return removeSessionValue(key, storage);
}
