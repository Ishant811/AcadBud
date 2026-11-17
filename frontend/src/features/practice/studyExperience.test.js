import { readQuestionLabFeature, readSyllabusFeature, readActiveStyles, readQuestionBankFeature } from "../../../scripts/source-contracts.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(resolve(here, path), "utf8");
const styles = readActiveStyles();
const dashboard = (read("../overview/OverviewPage.jsx") + read("../overview/StudentOverview.jsx")).replace(/\s+/g, " ");
const questionLab = readQuestionLabFeature();

test("student dashboard provides useful next actions from available syllabus and commitment data", () => {

 assert.match(dashboard,/const completedTopicIds = new Set\(\s*progressKnown \?/);assert.match(dashboard,/const firstIncompleteTopic = syllabusTopicRows\.find/);assert.match(dashboard,/const allSyllabusTopicsComplete = progressKnown/);assert.match(dashboard,/className="ab-resume"/);assert.match(dashboard,/subject_id: suggestedTopic\?\.subject_id/);assert.match(dashboard,/topic_id: suggestedTopic\?\.id/);assert.match(dashboard,/Practise questions/);assert.match(dashboard,/setPage\("deadlines"\)/);assert.match(dashboard,/Progress unavailable/);assert.match(dashboard,/dashboardProgressSummary\.status === "known"/);

});

test("Question Lab practice mode supports focused choice and written attempts without exposing answers up front", () => {
  assert.match(questionLab, /aria-label="Question display mode"/);
  assert.match(questionLab, /Browse list/);
  assert.match(questionLab, /Practice mode/);
  assert.match(questionLab, /One question at a time/);
  assert.match(questionLab, /Select all that apply/);
  assert.match(questionLab, /Choose one answer/);
  assert.match(questionLab, /Your attempt/);
  assert.match(questionLab, /Previous/);
  assert.match(questionLab, /Next question/);
  assert.match(questionLab, /async function checkPracticeAnswer\(item\)/);
  assert.match(questionLab, /const recorded = await recordPracticeAttempt\(/);
  assert.match(questionLab, /if \(!answers\[key\]\)/);
  assert.match(questionLab, /const canSelectOptions = Array\.isArray\(item\.options\) && item\.options\.length > 0/);
  assert.match(questionLab, /const gradeablePracticeQuestion = practiceQuestion && \(!practiceHasOptions \|\| !isChoiceQuestion\(practiceQuestion\)\)/, "only option-bearing records with a supported choice type may be auto-graded");
  assert.match(questionLab, /AcadBud only requests the verified answer after you check your attempt/);
  assert.match(questionLab, /busyAnswers\[practiceKey\]/);
  assert.match(questionLab, /practiceAttemptStorageKey/);
  assert.match(questionLab, /readPracticeAttempts/);
  assert.match(questionLab, /writePracticeAttempts/);
  assert.match(questionLab, /fresh-practice-session-summary/);
  assert.match(questionLab, /Clear drafts/);
  assert.match(questionLab, /Submitted answers are saved to your account · not auto-graded/);
  assert.match(questionLab, /practiceHistoryLoading/);
  assert.match(questionLab, /Last recorded:/);
});

test("practice grading is grounded in verified answer data and leaves written responses ungraded", () => {
  const helper = read("questionPractice.js");
  assert.match(helper, /answer\?\.answer_verified !== true/);
  assert.match(helper, /correct_option_keys/);
  assert.match(helper, /Descriptive\/numerical\/matrix attempts are comparison-only/);
  assert.match(helper, /status: answer\?\.answer_verified \|\| answer\?\.solution_verified \? "compare" : "unverified"/);
});

test("syllabus topic actions and Question Lab return navigation preserve the selected topic", () => {
  const syllabus = readSyllabusFeature();
  assert.match(syllabus, /setPage\("papers", \{ subject_id: selectedSubjectId, topic_id: activeTopic\.id \}\)/);
  assert.match(syllabus, /Practice this topic/);
  assert.match(syllabus, /Study this topic with AI/);
  assert.match(questionLab, /Back to syllabus/);
  assert.match(questionLab, /setPage\("subjects", \{ subject_id: selectedSubjectId \|\| null, topic_id: selectedTopicId \}\)/);
});

test("study dashboard and focused practice include responsive and reduced-motion treatments", () => {
  assert.match(styles, /\.ab-dashboard-grid/);
  assert.match(styles, /@media\s*\(max-width: 760px\)/);
  assert.match(styles, /@media \(max-width: 640px\)[\s\S]*?\.fresh-practice-navigation/);
  assert.match(styles, /:focus-visible/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.fresh-practice-option/);
});

test("practice submissions persist through the authenticated API and load user-scoped history", () => {
  const workspaceApi = read("../../lib/api/workspace.js");
  const controller = read("../../app/useWorkspaceController.js");
  assert.match(workspaceApi, /record: \(body\) => api\("\/practice-attempts", json\("POST", body\)\)/);
  assert.match(workspaceApi, /practiceAttempts:\s*\{[\s\S]*?list:\s*\(\{/);
  assert.match(questionLab, /const recorded = await recordPracticeAttempt\(/);
  assert.match(questionLab, /selected_option_keys: canSelectOptions \? selectedKeys : null/);
  assert.match(questionLab, /submitted_answer: canSelectOptions \? null : writtenAttempt/);
  assert.match(questionLab, /practiceHistoryLoading/);
  assert.match(questionLab, /Last recorded:/);
  assert.match(controller, /workspaceApi\.practiceAttempts\.record\(body\)/);
  assert.match(controller, /retryPracticeSummary\(\), loadBookmarks\(\)/);
});

test("dashboard analytics use persisted attempts and distinguish verified accuracy from review-only answers", () => {

 assert.match(dashboard,/className="ab-practice-metrics"/);assert.match(dashboard,/w\.practiceSummaryLoading/);assert.match(dashboard,/w\.practiceSummaryError/);assert.match(dashboard,/verifiedGradedAttempts/);assert.match(dashboard,/verifiedAccuracy == null \? "Unavailable"/);assert.match(dashboard,/attempts with verified outcomes/);assert.match(dashboard,/Submit a practice attempt to start your activity history/);

});

test("Revision Queue filters by saved attempt status without revealing answer keys", () => {
  const revision = read("../revision/SavedQuestionsPage.jsx");
  const filtering = read("../revision/revisionLibrary.js");
  assert.match(revision, /Attempt status/);
  assert.match(revision, /Never attempted/);
  assert.match(revision, /Needs review/);
  assert.match(revision, /Last attempt correct/);
  assert.match(filtering, /item\.last_attempt_outcome/);
  assert.doesNotMatch(revision, /item\.answer_text|item\.solution_text|correct_option_keys/);
});

test("Study Companion can be opened with syllabus, Question Lab and Revision Queue context without embedding protected answers", () => {
  const syllabus = readSyllabusFeature();
  const revision = read("../revision/SavedQuestionsPage.jsx");
  assert.match(syllabus, /Study this topic with AI/);
  assert.match(syllabus, /createTopicStudyContext/);
  assert.match(questionLab, /Ask Study assistant/i);
  assert.match(questionLab, /createQuestionStudyContext/);
  assert.match(revision, /Ask Study Assistant/);
  assert.match(revision, /createQuestionStudyContext/);
  assert.doesNotMatch(questionLab, /w\.setAiContent\?\.\([^)]*answer_text/s);
  const contextHelper = read("../../lib/studyCompanionContext.js");
  assert.match(contextHelper, /Official summary:/);
  assert.match(contextHelper, /correctness is intentionally not included/);
  assert.match(contextHelper, /No answer key or solution is included in this context/);
  assert.match(read("../study-assistant/StudyAssistantPage.jsx"), /Review source text sent with the request/);
  assert.match(read("../study-assistant/StudyAssistantPage.jsx"), /Generated with\s+\{aiResultContext\.sourcePage\}\s+context/);
});

test("Question Bank presents non-destructive quality warnings for likely metadata and structure issues", () => {
  const bank = readQuestionBankFeature();
  const quality = read("../question-bank/questionQuality.js");
  assert.match(bank, /getQuestionQualityWarnings\(q, \{ knownTopicIds, knownQuestions: catalogueBaseQuestions \}\)/);
  assert.match(bank, /fresh-question-quality-details/);
  assert.match(bank, /fresh-quality-workspace/);
  assert.match(bank, /Counts describe the current loaded search result/);
  assert.match(bank, /questionMatchesQualityFilter/);
  assert.match(quality, /summarizeQuestionQuality/);
  assert.match(quality, /Official paper metadata is incomplete/);
  assert.match(quality, /Option keys contain duplicates/);
  assert.match(quality, /Matrix rows have inconsistent structure/);
  assert.match(quality, /Source-based checks only; this helper never reads or returns answer contents/);
});


test("Question Bank quality workspace filters loaded records by issue category without changing records", () => {
  const bank = readQuestionBankFeature();
  assert.match(bank, /const QUALITY_FILTERS =/);
  assert.match(bank, /aria-pressed=\{qualityFilter === filter.value\}/);
  assert.match(bank, /Question quality/);
  assert.match(bank, /Non-destructive checks flag records for human review/);
  assert.match(bank, /Search or change subjects to inspect other records/);
});
