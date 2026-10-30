import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "..");
const read = (path) => readFileSync(resolve(src, path), "utf8");
const readBackend = (path) => readFileSync(resolve(src, "../../backend/app", path), "utf8");

test("the active unauthenticated and first-run routes use Study Nook entry screens", () => {
  const app = read("App.jsx");
  assert.match(app, /import FreshAuthScreen from "\.\/features\/fresh\/FreshAuthScreen\.jsx"/);
  assert.match(app, /import FreshStudentOnboarding from "\.\/features\/fresh\/FreshStudentOnboarding\.jsx"/);
  assert.match(app, /<FreshAuthScreen/);
  assert.match(app, /<FreshStudentOnboarding/);
  assert.doesNotMatch(app, /features\/auth\/(AuthScreen|StudentOnboarding)\.jsx/);
});

test("the verified Supabase auth flow uses a fresh native form presentation", () => {
  const auth = read("features/fresh/FreshAuthScreen.jsx");
  const provider = read("features/fresh/FreshSupabaseEmailAuthPanel.jsx");
  assert.match(auth, /import FreshSupabaseEmailAuthPanel from "@\/features\/fresh\/FreshSupabaseEmailAuthPanel\.jsx"/);
  assert.match(auth, /<FreshSupabaseEmailAuthPanel/);
  assert.doesNotMatch(auth, /<SupabaseEmailAuthPanel/);
  assert.match(provider, /export default function FreshSupabaseEmailAuthPanel/);
  for (const behavior of ["signInWithPassword", "signUp", "verifyOtp", "requestPasswordRecovery", "updatePassword", "submitInvitationToken", "submitLegacyLink"]) {
    assert.ok(provider.includes(behavior), `verified auth flow missing ${behavior}`);
  }
  assert.match(read("styles/fresh-entry-experience.css"), /\.fresh-provider-auth/);
});

test("active workspace routes use the new workspace family for student, faculty and admin pages", () => {
  const routes = read("app/WorkspacePageRoutes.jsx");
  assert.match(routes, /FreshWorkspacePages/);
  assert.match(routes, /FreshQuestionBank/);
  assert.match(routes, /FreshAdmin/);
  assert.match(routes, /FreshCollegeAdmin/);
  assert.match(routes, /is_platform_admin/);
  assert.match(routes, /can_manage_question_bank/);
  assert.doesNotMatch(routes, /features\/(dashboard|syllabus|pyqs|deadlines|planner|announcements|bookmarks|ai|imports)\//);
});

test("active app stylesheet no longer imports the legacy page-style stack", () => {
  const css = read("styles/app.css");
  assert.match(css, /fresh-interface\.css/);
  assert.match(css, /fresh-entry-experience\.css/);
  assert.doesNotMatch(css, /theme-pages|theme-shell|study-nook-fullsite|feature-styles|shell\.css/);
});

test("platform workstream links correspond to deep-linkable admin sections", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const admin = read("features/fresh/FreshAdmin.jsx");
  for (const section of ["requests", "institutions", "curriculum", "invitations", "users"]) {
    assert.ok(pages.includes(`section: "${section}"`), `missing dashboard link to ${section}`);
    assert.ok(admin.includes(`"${section}"`), `missing admin section ${section}`);
  }
  assert.match(admin, /useSearchParams/);
  assert.match(admin, /setSearchParams/);
});

test("the platform overview imports the icon used by its protected branch", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  assert.match(pages, /import\s*\{[\s\S]*?ShieldCheck[\s\S]*?\}\s*from "lucide-react"/);
});

test("Question lab exposes tested client-side ordering without changing answer authorization", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const ordering = read("features/fresh/questionOrdering.js");
  assert.match(pages, /value="newest">Newest paper/);
  assert.match(pages, /filterAndSortQuestions\(questions, \{ year, query, order: questionOrder \}\)/);
  assert.match(ordering, /Missing years are consistently kept after dated questions/);
  assert.match(pages, /await revealAnswer\(item\.id\)/);
});

test("Study Nook uses scannable stat cards and a continuous question reading surface", () => {
  const css = read("styles/fresh-interface.css");
  assert.match(css, /\.fresh-metric-grid\.four\s*\{[\s\S]*?gap:\s*10px/);
  assert.match(css, /\.fresh-metric-grid\.four\s*>\s*\.fresh-metric\s*\{[\s\S]*?border-radius:\s*14px/);
  assert.doesNotMatch(css, /background:\s*transparent\s*!important/);
  assert.match(css, /\.fresh-question-stream\s*\{[\s\S]*?flex-direction:\s*column/);
  assert.match(css, /\.fresh-progress-hero::after\s*\{\s*display:\s*none/);
});


test("mobile search keeps one visible search surface and closes results on escape or outside interaction", () => {
  const shell = read("components/layout/FreshAppShell.jsx");
  const workspaceShell = read("app/useWorkspaceShell.js");
  const styles = read("styles/fresh-finish-polish.css");
  assert.match(shell, /mobileSearchbarRef/);
  assert.match(shell, /closeOnOutsidePointer/);
  assert.match(shell, /if \(mobileSearchOpen\) setMobileSearchOpen\(false\)/);
  assert.match(shell, /searchResultsContent\("fresh-global-search-results"\)/);
  assert.match(shell, /searchResultsContent\("fresh-mobile-search-results"\)/);
  assert.doesNotMatch(workspaceShell, /if \(mobileSearchOpen\) searchInputRef\.current\?\.focus\(\)/);
  assert.match(styles, /\.fresh-global-search,\s*\.fresh-global-search\.is-open\s*\{\s*display:\s*none !important/);
});

test("responsive finish pass provides tablet stat reflow, larger touch targets and reduced-motion support", () => {
  const styles = read("styles/fresh-finish-polish.css");
  assert.match(styles, /@media \(min-width: 761px\) and \(max-width: 1020px\)/);
  assert.match(styles, /\.fresh-mobile-bottom-nav button\s*\{[^}]*min-height:\s*52px/s);
  assert.match(styles, /@media \(prefers-contrast: more\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
});


test("admin and question catalogues distinguish load failure from a genuine empty result", () => {
  const collegeAdmin = read("features/fresh/FreshCollegeAdmin.jsx");
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  const platformAdmin = read("features/fresh/FreshAdmin.jsx");
  assert.match(collegeAdmin, /activeGrantError && !activeCohorts\.length/);
  assert.match(collegeAdmin, /Promise\.allSettled\(grants\.map/);
  assert.match(collegeAdmin, /Showing the last confirmed cohort list/);
  assert.match(collegeAdmin, /Could not load cohorts/);
  assert.match(questionBank, /questionLoadError \? <div className="fresh-empty is-unavailable" role="alert"/);
  assert.match(questionBank, /Question records unavailable/);
  assert.match(questionBank, /onClick=\{reload\}/);
  assert.match(platformAdmin, /is-unavailable/);
  assert.match(platformAdmin, /Platform institutions unavailable/);
  assert.match(platformAdmin, /resourceErrors\.accessPolicy/);
  assert.match(platformAdmin, /Some platform resources could not be loaded/);
});

test("loading states use accessible skeletons and mobile hero details reflow compactly", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const css = read("styles/fresh-finish-polish.css");
  assert.match(pages, /Loading the selected syllabus/);
  assert.match(pages, /fresh-loading-panel-compact/);
  assert.match(pages, /Progress could not be loaded/);
  assert.match(pages, /Questions could not be loaded/);
  assert.match(css, /\.fresh-loading-panel\s*\{/);
  assert.match(css, /\.fresh-hero-detail > div:not\(\.fresh-hero-divider\)\s*\{\s*display:\s*contents/);
  assert.match(css, /@media \(max-width: 380px\)/);
  assert.match(css, /\.fresh-progress-hero h2 \{[^}]*font-size:\s*19px/s);
});


test("academic views preserve unknown data as unavailable instead of rendering zero or empty states", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const study = read("features/syllabus/useStudyWorkspace.js");
  assert.match(study, /progressError: Boolean\(progressQuery\.isError && progressQuery\.data === undefined\)/);
  assert.match(study, /questionsError: Boolean\(questionsQuery\.isError && questionsQuery\.data === undefined\)/);
  assert.match(pages, /progressKnown = !progressLoading && !progressError/);
  assert.match(pages, /Paper signals unavailable/);
  assert.match(pages, /frequency requests failed/);
  assert.match(pages, /Retry questions/);
});

test("failed background refreshes are announced and can be retried without hiding cached data", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const collections = read("app/useWorkspaceCollections.js");
  const study = read("features/syllabus/useStudyWorkspace.js");
  assert.match(pages, /function StaleDataNotices\(\{ items = \[\] \}\)/);
  assert.match(pages, /The latest refresh for \{label\} failed/);
  assert.match(pages, /Showing the last successfully loaded data, which may be out of date/);
  assert.match(pages, /Promise\.resolve\(\)\.then\(onRetry\)\.catch/);
  assert.match(collections, /dashboardStale: Boolean\(dashboardQuery\.error && dashboardQuery\.data !== undefined\)/);
  assert.match(collections, /deadlinesStale: Boolean\(deadlinesQuery\.error && deadlinesQuery\.data !== undefined\)/);
  assert.match(collections, /bookmarksStale: Boolean\(bookmarksQuery\.error && bookmarksQuery\.data !== undefined\)/);
  assert.match(study, /questionsStale: Boolean\(questionsQuery\.error && questionsQuery\.data !== undefined\)/);
  assert.match(pages, /questionsStale \? `\$\{visibleQuestions\.length\} \$\{visibleQuestions\.length === 1 \? "question" : "questions"\} · last loaded`/);
  assert.match(pages, /catalogueStale \? `\$\{subjects\.length\} subjects · last loaded`/);
});

test("stale syllabus progress cannot enable completion filters or completion writes", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  assert.match(pages, /const progressKnown = !progressLoading && !progressError && !progressStale/);
  assert.match(pages, /!progressKnown \? <>Progress unavailable<\/>/);
  assert.match(pages, /disabled=\{!progressKnown \|\| Boolean\(pendingTopics\[String\(activeTopic\.id\)\]\)\}/);
  assert.match(pages, /key !== "all" && !progressKnown/);
});

test("global search errors can be retried and keyboard users have a skip link", () => {
  const shell = read("components/layout/FreshAppShell.jsx");
  const search = read("app/useWorkspaceSearch.js");
  assert.match(shell, /Search could not be completed/);
  assert.match(shell, /retrySearch\(\)/);
  assert.match(shell, /fresh-skip-link/);
  assert.match(shell, /id="fresh-main-content" tabIndex=\{-1\}/);
  assert.match(search, /const retrySearch = useCallback/);
});


test("paper intake keeps a single layout grid and a balanced workspace shell", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const start = pages.indexOf("function FreshImports(");
  const end = pages.indexOf("function FreshSettings(", start);
  assert.ok(start >= 0 && end > start, "paper-intake component boundaries should be present");
  const imports = pages.slice(start, end);
  assert.match(imports, /className="fresh-intake-layout">\s*<Surface className="fresh-upload-station"/);
  assert.doesNotMatch(imports, /className="fresh-intake-layout"><div className="fresh-intake-layout"/);
});

test("PDF candidate review requires verified metadata instead of inventing an exam year, question number, marks, or type", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const start = pages.indexOf("function FreshImports(");
  const end = pages.indexOf("function FreshSettings(", start);
  assert.ok(start >= 0 && end > start, "paper-intake component boundaries should be present");
  const imports = pages.slice(start, end);
  assert.match(imports, /Select verified type/);
  assert.match(imports, /Select question category/);
  assert.match(imports, /candidateCategories\[key\] === "practice"/);
  assert.ok(imports.includes('name="college"') && imports.includes("value={candidateColleges[key] || \"\"}"), "practice candidates must collect a college name");
  assert.match(imports, /defaultValue=\{candidate\.exam_year \?\? ""\}/);
  assert.match(imports, /defaultValue=\{candidate\.question_no \?\? ""\}/);
  assert.match(imports, /defaultValue=\{candidate\.marks \?\? ""\}/);
  assert.doesNotMatch(imports, /defaultValue=\{new Date\(\)\.getFullYear\(\)\}/);
  assert.doesNotMatch(imports, /defaultValue=\{candidate\.question_no \|\| `Q\$\{index \+ 1\}`\}/);
  assert.doesNotMatch(imports, /defaultValue=\{candidate\.marks \?\? 0\}/);
  const schema = readBackend("schemas/pdf_review.py");
  assert.match(schema, /if self\.category == "practice" and not \(self\.college or ""\)\.strip\(\)/);
  assert.match(schema, /if self\.category == "pyq" and self\.college/);
});

test("Paper Intake surfaces extraction truncation, warnings, reported source pages, and no-candidate outcomes", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const start = pages.indexOf("function FreshImports(");
  const end = pages.indexOf("function FreshSettings(", start);
  assert.ok(start >= 0 && end > start, "paper-intake component boundaries should be present");
  const imports = pages.slice(start, end);
  assert.match(imports, /summary\.text_truncated === true/);
  assert.match(imports, /Only the beginning of the extracted text was sent/);
  assert.match(imports, /summary\.warnings\) \? summary\.warnings\.filter/);
  assert.match(imports, /Pages reported by extraction/);
  assert.match(imports, /No question candidates extracted/);
  assert.match(imports, /MathContent as="div" className="fresh-candidate-math-preview"/);
});

test("Paper Intake approval uses a canonical syllabus-topic picker and blocks saves when catalogue data is unavailable", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const start = pages.indexOf("function FreshImports(");
  const end = pages.indexOf("function FreshSettings(", start);
  assert.ok(start >= 0 && end > start, "paper-intake component boundaries should be present");
  const imports = pages.slice(start, end);
  assert.match(imports, /questionBankApi\.listSubjects\(\)/);
  assert.match(imports, /questionBankApi\.getSubjectSyllabus\(subject\.id\)/);
  assert.match(imports, /name="topic_id" defaultValue="" required disabled=\{reviewTopicsLoading \|\| Boolean\(reviewTopicsError\) \|\| !reviewTopics\.length\}/);
  assert.match(imports, /Canonical syllabus topic/);
  assert.match(imports, /Retry topic list/);
  assert.match(imports, /Approve & add/);
  assert.doesNotMatch(imports, /name="topic_id" type="number"/);
  assert.match(imports, /candidate\.review_status \? \(expandedNow \?/);
});

test("faculty dashboard never treats failed deadline requests as an empty queue", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const start = pages.indexOf('if (teaching) return');
  const end = pages.indexOf('const firstScoped = context?.classes?.[0]', start);
  assert.ok(start >= 0 && end > start, "faculty dashboard branch should be present");
  const faculty = pages.slice(start, end);
  assert.match(faculty, /deadlinesLoading \?/);
  assert.match(faculty, /deadlinesError \?/);
  assert.match(faculty, /Retry commitments/);
  assert.match(faculty, /officialDeadlinesUnavailable/);
});

test("manual question authoring does not prefill unknown academic metadata", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  assert.match(questionBank, /topic_id: "", exam_year: "", exam_type: "", question_no: ""/);
  assert.match(questionBank, /marks: "", category: ""/);
  assert.match(questionBank, /exam_year: q\.exam_year == null \? "" : String\(q\.exam_year\)/);
  assert.match(questionBank, /marks: q\.marks == null \? "" : String\(q\.marks\)/);
  assert.match(questionBank, /Select verified type/);
  assert.match(questionBank, /Select question category/);
  assert.doesNotMatch(questionBank, /String\(new Date\(\)\.getFullYear\(\)\)/);
  assert.doesNotMatch(questionBank, /question_no: q\.question_no \|\| "1"/);
  assert.doesNotMatch(questionBank, /marks: String\(q\.marks \?\? 5\)/);
});

test("question-bank search is debounced and does not reload every syllabus topic on each keystroke", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  assert.match(questionBank, /setTimeout\(\(\) => setDebouncedSearch\(search\.trim\(\)\), 250\)/);
  assert.match(questionBank, /const loadQuestions = useCallback\(async \(query = ""\)/);
  assert.match(questionBank, /void loadQuestions\(debouncedSearch\)\.catch\(\(\) => \{\}\)/);
  assert.match(questionBank, /questionRequestRef\.current/);
  assert.match(questionBank, /const reload = useCallback\(async \(query = debouncedSearchRef\.current\)/);
});

test("structured question authoring validates answer keys and rectangular matrix data before saving", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  assert.match(questionBank, /Select exactly one correct option for a single-choice question/);
  assert.match(questionBank, /Select at least one correct option for a multiple-choice question/);
  assert.match(questionBank, /Complete every answer option before saving/);
  assert.match(questionBank, /Every matrix row must have the same number of columns/);
});

test("Fresh workspace and entry screens consume the shared semantic palette tokens", () => {
  const workspaceCss = read("styles/fresh-interface.css");
  const entryCss = read("styles/fresh-entry-experience.css");
  assert.match(workspaceCss, /--f-bg:\s*var\(--bg\)/);
  assert.match(workspaceCss, /--f-sage-strong:\s*var\(--accent\)/);
  assert.match(workspaceCss, /--f-sidebar:\s*var\(--dark\)/);
  assert.match(entryCss, /--f-bg:\s*var\(--bg\)/);
  assert.match(entryCss, /--f-sage-strong:\s*var\(--accent\)/);
  assert.doesNotMatch(workspaceCss, /#[0-9a-fA-F]{3,8}/, "workspace stylesheet should not duplicate palette hex values");
  assert.doesNotMatch(entryCss, /#[0-9a-fA-F]{3,8}/, "entry stylesheet should not duplicate palette hex values");
});

test("syllabus progress is unavailable rather than zero when there are no eligible topics", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  assert.match(pages, /progressKnown && ids\.length \? percent\(done, ids\.length\) : null/);
  assert.match(pages, /progressKnown && allTopics\.length \? percent\(done, allTopics\.length\) : null/);
  assert.match(pages, /No topics available to measure progress/);
  assert.match(pages, /No topics available" : progressKnown/);
});

test("dashboard frequency treats missing or malformed paper totals as unavailable, not zero", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  assert.match(pages, /const rawTotal = result\?\.total_papers/);
  assert.match(pages, /rawTotal == null \|\| rawTotal === "" \|\| !Number\.isFinite\(Number\(rawTotal\)\) \|\| Number\(rawTotal\) < 0/);
  assert.match(pages, /if \(total === 0\) continue/);
});


test("Question Bank never silently accepts partial subject topic data or presents stale results as the current search", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  assert.match(questionBank, /const failed = results\.filter\(\(result\) => result\.status === "rejected"\)/);
  assert.match(questionBank, /if \(failed\.length\) throw new Error\(`Canonical topic data could not be refreshed/);
  assert.match(questionBank, /const \[topicError, setTopicError\] = useState\(""\)/);
  assert.match(questionBank, /if \(topicError\) throw new Error\("The canonical topic list is not current/);
  assert.match(questionBank, /disabled=\{Boolean\(topicError\)\}/);
  assert.match(questionBank, /Previous results are hidden until this request succeeds/);
  assert.match(questionBank, /topicError && selectedSubject !== "all"/);
});

test("college-admin cohort data and totals remain confined to current grants", () => {
  const collegeAdmin = read("features/fresh/FreshCollegeAdmin.jsx");
  assert.match(collegeAdmin, /Object\.entries\(current\)\.filter\(\(\[collegeId\]\) => grants\.some\(\(grant\) => String\(grant\.college_id\) === collegeId\)\)/);
  assert.match(collegeAdmin, /grants\.reduce\(\(sum, grant\) => sum \+ \(cohortsByCollege\[String\(grant\.college_id\)\]/);
  assert.match(collegeAdmin, /cohortCountNeedsAttention \? "—" : totalCohorts/);
});

test("settings connection health check provides recovery after an unavailable response", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const start = pages.indexOf("function FreshSettings(");
  const end = pages.indexOf("export default function FreshWorkspacePages", start);
  assert.ok(start >= 0 && end > start, "settings component boundaries should be present");
  const settings = pages.slice(start, end);
  assert.match(settings, /const \[healthAttempt, setHealthAttempt\] = useState\(0\)/);
  assert.match(settings, /\[healthAttempt\]/);
  assert.match(settings, /health === "Unavailable" && <Action variant="outline" onClick=\{\(\) => \{ setHealth\("Checking"\); setHealthAttempt/);
});

test("question authoring reports partial image failure without inviting a duplicate create", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  assert.match(questionBank, /const created = await questionBankApi\.createQuestion\(payload\)/);
  assert.match(questionBank, /setEditingId\(created\.id\)/);
  assert.match(questionBank, /was created\. Its image could not be attached yet; the editor remains open so you can retry without creating a duplicate/);
  assert.match(questionBank, /The write succeeded, but the catalogue could not be refreshed/);
});

test("question verification, deletion, and CSV import distinguish committed writes from failed refreshes", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  assert.match(questionBank, /await action\(\);\s*setNotice\(message\);\s*try \{ await loadQuestions\(debouncedSearch\); \}\s*catch \{ setNotice\(`\$\{message\} The change was saved, but the catalogue could not be refreshed/);
  assert.match(questionBank, /const report = `CSV processed: \$\{result\.created\} created/);
  assert.match(questionBank, /Import processing completed, but the catalogue could not be refreshed/);
});

test("opening a new question cannot silently discard an in-progress editor", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  assert.match(questionBank, /\{!showEditor && <button className="fresh-action fresh-action-solid" onClick=\{\(\) => \{ resetEditor\(\); setShowEditor\(true\); \}\}/);
  assert.doesNotMatch(questionBank, /resetEditor\(\); setShowEditor\(!showEditor\)/);
  assert.match(questionBank, /loading \|\| questionLoadError \|\| \(topicError && selectedSubject !== "all"\) \? "—" : visibleQuestions\.length/);
});

test("legacy question-authoring screens require confirmation of missing academic metadata", () => {
  const legacyBank = read("components/AdminQuestionBank.jsx");
  assert.match(legacyBank, /exam_year: "",\s*exam_type: "",\s*question_no: ""/);
  assert.match(legacyBank, /marks: "",\s*category: ""/);
  assert.match(legacyBank, /exam_year: question\.exam_year == null \? "" : String\(question\.exam_year\)/);
  assert.match(legacyBank, /question_no: question\.question_no \?\? ""/);
  assert.doesNotMatch(legacyBank, /String\(new Date\(\)\.getFullYear\(\)\)/);
  assert.doesNotMatch(legacyBank, /question_no: "1"|marks: "5"|category: "pyq"/);

  const legacyImports = read("features/imports/ImportsPage.jsx");
  assert.match(legacyImports, /useState\(candidate\.exam_year \?\? ""\)/);
  assert.match(legacyImports, /useState\(candidate\.exam_type \?\? ""\)/);
  assert.match(legacyImports, /useState\(candidate\.question_no \?\? ""\)/);
  assert.match(legacyImports, /useState\(candidate\.marks \?\? ""\)/);
  assert.match(legacyImports, /useState\(candidate\.category \?\? ""\)/);
  assert.match(legacyImports, /Select verified exam type/);
  assert.match(legacyImports, /Select question category/);
  assert.doesNotMatch(legacyImports, /new Date\(\)\.getFullYear\(\)|`Q\$\{index \+ 1\}`|candidate\.marks \?\? 0/);
});

test("platform-admin aggregates do not report zero while source resources are unavailable or refreshing", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  assert.match(admin, /loading \|\| resourceErrors\.universities \? "—" : universities\.length/);
  assert.match(admin, /loading \|\| resourceErrors\.colleges \? "—" : colleges\.length/);
  assert.match(admin, /loading \|\| resourceErrors\.cohorts \? "—" : cohorts\.length/);
  assert.match(admin, /resourceErrors\.betaRequests \|\| resourceErrors\.accessRequests \? "—"/);
  assert.doesNotMatch(admin, /setLoading\(true\); setError\(""\); setResourceErrors\(\{\}\)/);
  assert.match(admin, /Cohort records unavailable:/);
  assert.match(admin, /Records unavailable/);
  assert.match(admin, /disabled=\{busy \|\| loading \|\| !cohorts\.length \|\| Boolean\(resourceErrors\.cohorts \|\| resourceErrors\.colleges\)\}/);
});

test("platform user lookup clears stale matches and has a dedicated retryable failure state", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  assert.match(admin, /async function runUserSearch\(\)/);
  assert.match(admin, /setUserSearchLoading\(true\); setUserSearchError\(""\); setUsers\(\[\]\)/);
  assert.match(admin, /setUserSearchError\(e\.message \|\| "User search could not be completed\."\)/);
  assert.match(admin, /<h3>User search unavailable<\/h3>/);
  assert.match(admin, /Retry search/);
  assert.match(admin, /!userSearchLoading && !userSearchError && users\.length === 0/);
  assert.match(admin, /const \[userSearchPerformed, setUserSearchPerformed\] = useState\(false\)/);
  assert.match(admin, /userSearchPerformed \? "No matching users" : "Find a user"/);
});

test("beta access requests distinguish catalogue failures and never retain cohorts from a previous college", () => {
  const auth = read("features/fresh/FreshAuthScreen.jsx");
  assert.match(auth, /const \[collegesError, setCollegesError\] = useState\(""\)/);
  assert.match(auth, /const \[cohortsError, setCohortsError\] = useState\(""\)/);
  assert.match(auth, /Retry college list/);
  assert.match(auth, /Retry cohort list/);
  assert.match(auth, /cohortsError \? "Cohort list unavailable — retry below"/);
  assert.match(auth, /cohorts\.length \? "Choose your cohort" : "No cohorts configured for this college"/);
  assert.match(auth, /setSelectedCollege\(e\.target\.value\); setCohorts\(\[\]\); setCohortsError\(""\)/);
  assert.match(auth, /chosenCohort\.college_id/);
});


test("beta access requests cannot be submitted before the selected college's cohort list is ready", () => {
  const auth = read("features/fresh/FreshAuthScreen.jsx");
  assert.match(auth, /disabled=\{requestBusy \|\| !API \|\| collegesLoading \|\| Boolean\(collegesError\) \|\| !selectedCollege \|\| cohortsLoading \|\| Boolean\(cohortsError\) \|\| !cohorts\.length/);
});

test("registration UI waits for the actual access policy and exposes a retry on failure", () => {
  const auth = read("features/fresh/FreshAuthScreen.jsx");
  assert.match(auth, /const \[registrationMode, setRegistrationMode\] = useState\(""\)/);
  assert.match(auth, /const \[registrationPolicyLoading, setRegistrationPolicyLoading\] = useState\(true\)/);
  assert.match(auth, /if \(!\["open", "invite_only", "approval_required"\]\.includes\(policy\?\.registration_mode\)\)/);
  assert.match(auth, /Registration options are temporarily unavailable/);
  assert.match(auth, /Retry access settings/);
  assert.doesNotMatch(auth, /useState\("invite_only"\)/);
});


test("platform user-access tab declares its search state before rendering controls", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  assert.match(admin, /const \[userSearchLoading, setUserSearchLoading\] = useState\(false\)/);
  assert.match(admin, /const \[userSearchError, setUserSearchError\] = useState\(""\)/);
  assert.match(admin, /!userSearchLoading && !userSearchError && users\.length === 0/);
});

test("legacy signup includes the configured Turnstile action and sends its token to the API", () => {
  const auth = read("features/fresh/FreshAuthScreen.jsx");
  const actions = read("app/workspaceActions.js");
  assert.match(auth, /TurnstileWidget action="legacy_register" onToken=\{setAccountCaptchaToken\}/);
  assert.match(auth, /name="captcha_token" value=\{accountCaptchaToken\}/);
  assert.match(auth, /TURNSTILE_REQUIRED && !accountCaptchaToken/);
  assert.match(actions, /data\.get\("captcha_token"\)/);
  assert.match(actions, /captcha_token: data\.get\("captcha_token"\)\.trim\(\)/);
});


test("signup challenges refresh after each attempt and supported policy modes remain aligned", () => {
  const widget = read("features/auth/components/TurnstileWidget.jsx");
  const legacyAuth = read("features/fresh/FreshAuthScreen.jsx");
  const providerAuth = read("features/fresh/FreshSupabaseEmailAuthPanel.jsx");
  const betaSchema = readBackend("schemas/beta.py");
  assert.match(widget, /resetKey = 0/);
  assert.match(widget, /\[action, siteKey, resetKey\]/);
  assert.match(legacyAuth, /setAccountCaptchaResetKey\(\(value\) => value \+ 1\)/);
  assert.match(providerAuth, /TurnstileWidget action="auth_signup" onToken=\{setCaptchaToken\} resetKey=\{captchaResetKey\}/);
  assert.match(providerAuth, /setCaptchaResetKey\(\(value\) => value \+ 1\)/);
  assert.match(betaSchema, /Literal\["invite_only", "approval_required", "open"\]/);
  assert.match(legacyAuth, /"open", "invite_only", "approval_required"/);
});

test("signup has full-name and password confirmation fields and stores only display-name metadata", () => {
  const auth = read("features/fresh/FreshSupabaseEmailAuthPanel.jsx");
  const authClient = read("lib/auth/supabaseAuthClient.js");
  const userModel = readBackend("models/user.py");
  const provisioning = readBackend("services/supabase_provisioning.py");
  assert.match(auth, /const \[fullName, setFullName\] = useState\(""\)/);
  assert.match(auth, /Confirm password/);
  assert.match(auth, /password !== signupPasswordConfirmation/);
  assert.match(authClient, /userMetadata\.full_name = normalizedName/);
  assert.match(authClient, /userMetadata\.acadbud_invitation_token/);
  assert.match(userModel, /full_name: Mapped\[str \| None\]/);
  assert.match(provisioning, /full_name=display_name/);
});

test("signup and academic onboarding share the four-step progress and a saved completion screen", () => {
  const provider = read("features/fresh/FreshSupabaseEmailAuthPanel.jsx");
  const onboarding = read("features/fresh/FreshStudentOnboarding.jsx");
  const app = read("App.jsx");
  assert.match(provider, /STEP \{signupProgressStep\} OF 4/);
  assert.match(provider, /STEP 2 \/ 4 · VERIFY EMAIL/);
  assert.match(onboarding, /STEP 3 OF 4 · ACADEMIC SETUP/);
  assert.match(onboarding, /STEP 4 OF 4 · REVIEW YOUR SPACE/);
  assert.match(onboarding, /fresh-onboarding-complete/);
  assert.match(onboarding, /await saveProfile\(true\);/);
  assert.match(onboarding, /await onComplete\(\)/);
  assert.match(app, /hasPendingSignupJourney/);
});

test("both curriculum import surfaces use the same robust CSV parser and validate required headers", () => {
  const freshAdmin = read("features/fresh/FreshAdmin.jsx");
  const catalogueManager = read("features/admin/components/CurriculumCatalogueManager.jsx");
  assert.match(freshAdmin, /import \{ CURRICULUM_CSV_HEADERS, parseCsvRows, validateCurriculumCsvRows \} from "@\/lib\/csv\.js"/);
  assert.match(catalogueManager, /import \{ CURRICULUM_CSV_HEADERS, parseCsvRows, validateCurriculumCsvRows \} from "@\/lib\/csv\.js"/);
  assert.match(freshAdmin, /validateCurriculumCsvRows\(rows\)/);
  assert.match(catalogueManager, /file\.size > 10 \* 1024 \* 1024/);
});


test("dashboard paper-signal lookup caps fan-out to the intended subject sample", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  assert.match(pages, /const frequencySubjects = subjects\.slice\(0, 8\)/);
  assert.match(pages, /Promise\.allSettled\(frequencySubjects\.map/);
  assert.match(pages, /requested: Math\.min\(subjects\.length, 8\)/);
});

test("platform admin authoring controls pause when required reference catalogues are unavailable", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  assert.match(admin, /inviteRole === "faculty" && resourceErrors\.subjects/);
  assert.match(admin, /resourceErrors\.cohorts \|\| resourceErrors\.colleges \|\| resourceErrors\.subjects/);
  assert.match(admin, /!subjects\.length/);
});

test("authentication transitions remain independent from optional browser session persistence", () => {
  const actions = read("app/workspaceActions.js");
  const controller = read("app/useWorkspaceController.js");
  const storage = read("lib/sessionStorage.js");
  assert.match(actions, /writeSessionValue\("acadbud_token", result\.access_token\)/);
  assert.match(actions, /setToken\(result\.access_token\)/);
  assert.match(controller, /removeSessionValue\("acadbud_token"\)/);
  assert.match(controller, /writeSessionValue\("acadbud_token", session\.access_token\)/);
  assert.match(storage, /catch\s*\{\s*return false;\s*\}/);
});

test("progress indicators expose contextual labels and text values to assistive technology", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  assert.match(pages, /role="progressbar" aria-label=\{label\}[^>]*aria-valuetext=\{`\$\{safe\}% complete`\}/);
  assert.match(pages, /label=\{`\$\{subject\.name\} completion`\}/);
  assert.match(pages, /label=\{`\$\{selected\.name\} syllabus coverage`\}/);
  assert.match(pages, /label=\{`\$\{unit\.title\} completion`\}/);
});

test("date-only UI defaults use local ISO date keys rather than locale-dependent strings", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const admin = read("features/fresh/FreshAdmin.jsx");
  assert.match(pages, /import \{ formatDateTime, localDateKey \} from "@\/lib\/format\.js"/);
  assert.match(admin, /import \{ localDateKey \} from "@\/lib\/format\.js"/);
  assert.doesNotMatch(`${pages}\n${admin}`, /toLocaleDateString\("en-CA"\)/);
});

test("question authoring form uses full-width section layout and responsive five-field metadata grid", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  const css = read("styles/fresh-finish-polish.css");
  assert.match(questionBank, /className="fresh-admin-form fresh-question-editor-form" onSubmit=\{submitQuestion\}/);
  assert.match(questionBank, /className="fresh-admin-form five-col"/);
  assert.match(css, /\.fresh-question-editor > \.fresh-question-editor-form\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(css, /\.fresh-admin-form\.five-col\s*\{[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /@media \(max-width: 480px\)\s*\{[^}]*\.fresh-admin-form\.five-col/s);
});

test("invitation and author rows do not reserve a missing avatar column", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  const css = read("styles/fresh-finish-polish.css");
  assert.match(admin, /fresh-admin-record fresh-admin-record-compact" key=\{item\.id\}/);
  assert.match(admin, /fresh-admin-record fresh-admin-record-compact" key=\{item\.user_id\}/);
  assert.match(css, /\.fresh-admin-record\.fresh-admin-record-compact\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto auto/s);
});

test("curriculum unit tree has explicit layout semantics and add forms span the subject browser", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  const css = read("styles/fresh-finish-polish.css");
  assert.match(admin, /className="fresh-unit-admin-item"/);
  assert.match(admin, /className="fresh-unit-admin-heading"/);
  assert.match(admin, /className="fresh-topic-admin-item"/);
  assert.match(admin, /className="fresh-curriculum-mutation-form"/);
  assert.match(css, /\.fresh-curriculum-mutation-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.fresh-topic-admin-list > \.fresh-topic-admin-item/);
  assert.match(css, /\.fresh-curriculum-setup-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(admin, /fresh-curriculum-structure-header/);
  assert.match(admin, /fresh-curriculum-form-heading/);
});


test("admin authoring screens use intentional task-based layouts instead of inherited generic grids", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  const styles = read("styles/fresh-finish-polish.css");
  assert.match(admin, /fresh-curriculum-setup-form fresh-curriculum-program-form/);
  assert.match(admin, /fresh-curriculum-setup-form fresh-curriculum-subject-form/);
  assert.match(admin, /fresh-curriculum-structure-header/);
  assert.match(admin, /fresh-curriculum-mutation-grid/);
  assert.match(admin, /fresh-invitation-create/);
  assert.match(admin, /fresh-invitation-history/);
  assert.match(admin, /fresh-invitation-form/);
  assert.match(questionBank, /fresh-question-topic-row/);
  assert.match(questionBank, /fresh-question-primary-grid/);
  assert.match(questionBank, /fresh-question-metadata-panel/);
  assert.match(questionBank, /fresh-question-answer-panel/);
  assert.match(styles, /\.fresh-question-primary-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.4fr\)\s+minmax\(280px,\s*\.85fr\)/s);
  assert.match(styles, /\.fresh-invitation-form\s*\{[^}]*grid-template-columns:[^}]+/s);
  assert.match(styles, /\.fresh-admin-form\.fresh-question-editor-form\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(styles, /@media \(max-width:\s*760px\)[\s\S]*?\.fresh-admin-layout\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(styles, /\.fresh-question-editor-form > \.fresh-form-actions\s*\{[^}]*position:\s*static/s);
  assert.match(styles, /\.fresh-curriculum-form-footer \{[^}]*justify-content:\s*flex-start/s);

  assert.match(styles, /\.fresh-admin-form\.fresh-question-editor-form\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(styles, /@media \(max-width:\s*760px\)[\s\S]*?\.fresh-admin-layout\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
});


test("admin work-area navigation stays fully visible and touch-friendly on mobile", () => {
  const css = read("styles/fresh-finish-polish.css");
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.fresh-admin-rail\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)[^}]*overflow:\s*visible/s);
  assert.match(css, /\.fresh-admin-rail button\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /\.fresh-admin-rail button\s*\{[^}]*white-space:\s*normal/s);
});


test("Question Lab topic index stacks within the mobile viewport without horizontal clipping", () => {
  const css = read("styles/fresh-finish-polish.css");
  assert.match(css, /\.fresh-topic-index\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*minmax\(0, 1fr\);/s);
  assert.match(css, /\.fresh-topic-index\s*\{[^}]*overflow-x:\s*hidden/s);
  assert.match(css, /\.fresh-topic-index > button\s*\{[^}]*min-width:\s*0/s);
  assert.match(css, /\.fresh-topic-index-copy b,[\s\S]*?overflow-wrap:\s*anywhere/s);
});

test("institution creation forms put submit actions in their own non-overlapping row", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  const css = read("styles/fresh-finish-polish.css");
  assert.equal((admin.match(/fresh-admin-form fresh-institution-form/g) || []).length, 4);
  assert.equal((admin.match(/fresh-institution-form-actions/g) || []).length, 4);
  assert.match(css, /\.fresh-admin-form\.fresh-institution-form\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.fresh-institution-form \.fresh-institution-form-actions\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/s);
  assert.match(css, /\.fresh-admin-form\.fresh-institution-form\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
});

test("editing a question scrolls to and focuses the editor without manual page navigation", () => {
  const questionBank = read("features/fresh/FreshQuestionBank.jsx");
  assert.match(questionBank, /const editorRef = useRef\(null\)/);
  assert.match(questionBank, /editor\.scrollIntoView\(\{ behavior: reducedMotion \? "auto" : "smooth", block: "start" \}\)/);
  assert.match(questionBank, /target\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(questionBank, /ref=\{editorRef\} id="question-editor" tabIndex=\{-1\} aria-labelledby="question-editor-title"/);
  assert.match(questionBank, /data-editor-initial-focus="question"/);
  assert.match(questionBank, /data-editor-initial-focus="topic"/);
});

test("question authoring is denser on mobile without hiding essential fields", () => {
  const css = read("styles/fresh-finish-polish.css");
  assert.match(css, /@media \(max-width: 760px\)\s*\{[\s\S]*?\.fresh-question-editor \{[^}]*padding:\s*13px/s);
  assert.match(css, /\.fresh-admin-form\.five-col \{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.fresh-question-editor-form > \.fresh-form-actions \{[^}]*position:\s*sticky/s);
});

test("very narrow phones collapse exam metadata to one readable column", () => {
  const css = read("styles/fresh-finish-polish.css");
  assert.match(css, /@media \(max-width: 380px\)\s*\{\s*\.fresh-admin-form\.five-col\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\)/s);
});

test("platform user-access results give the full-width disclosure to the record and columns only to its summary", () => {
  const admin = read("features/fresh/FreshAdmin.jsx");
  const css = read("styles/fresh-finish-polish.css");
  assert.match(admin, /className="fresh-user-record" key=\{target\.id\}><summary>/);
  assert.match(admin, /aria-label="Search registered users"/);
  assert.match(css, /\.fresh-user-record\s*\{[^}]*display:\s*block/s);
  assert.match(css, /\.fresh-user-record\s*>\s*summary\s*\{[^}]*grid-template-columns:\s*36px minmax\(0, 1fr\) auto 18px/s);
  assert.match(css, /\.fresh-user-record-body\s*\{[^}]*width:\s*100%/s);
  assert.match(css, /\.fresh-user-record\s*>\s*summary::?-webkit-details-marker/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.fresh-user-record\s*>\s*summary\s*\{[^}]*grid-template-areas:\s*"avatar details arrow" "avatar status arrow"/s);
});

test("question creation uses a searchable canonical-topic combobox with keyboard selection and explicit recovery states", () => {
  const bank = read("features/fresh/FreshQuestionBank.jsx");
  const css = read("styles/fresh-finish-polish.css");
  assert.match(bank, /import \{ filterCanonicalTopics \} from "\.\/topicSearch\.js"/);
  assert.match(bank, /role="combobox"/);
  assert.match(bank, /aria-autocomplete="list"/);
  assert.match(bank, /aria-controls="fresh-question-topic-results"/);
  assert.match(bank, /aria-activedescendant=\{topicPickerOpen && visibleTopics\[activeTopicIndex\]/);
  assert.match(bank, /event\.key === "ArrowDown"/);
  assert.match(bank, /event\.key === "Enter" && topicPickerOpen/);
  assert.match(bank, /function chooseTopic\(topic\)/);
  assert.match(bank, /onClick=\{\(\) => chooseTopic\(topic\)\}/);
  assert.match(bank, /role="listbox" aria-label="Matching canonical topics"/);
  assert.match(bank, /role="option"/);
  assert.match(bank, /No matching topics\. Try a topic name, subject, unit or code\./);
  assert.match(bank, /Topic search is unavailable until the catalogue refresh succeeds\./);
  assert.match(bank, /setForm\(\(current\) => \(\{ \.\.\.current, topic_id: "" \}\)\)/);
  assert.match(bank, /disabled=\{busy \|\| topicLoading \|\| Boolean\(topicError\) \|\| !form\.topic_id/);
  assert.match(css, /\.fresh-topic-picker-results\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.fresh-question-topic-selection\s*\{[^}]*display:\s*grid/);
});


test("student onboarding retries failed catalogues and requests class access before marking setup complete", () => {
  const onboarding = read("features/fresh/FreshStudentOnboarding.jsx");
  assert.match(onboarding, /Retry academic catalogue/);
  const requestIndex = onboarding.indexOf("await onboardingApi.requestCohortAccess()");
  const completeIndex = onboarding.indexOf("await saveProfile(true)");
  assert.ok(requestIndex >= 0 && completeIndex > requestIndex, "access request must succeed before setup is marked complete");
});


test("syllabus frequency panel uses supported year windows, verified counts, and accessible reduced-motion behavior", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const study = read("features/syllabus/useStudyWorkspace.js");
  const controller = read("app/useWorkspaceController.js");
  const styles = read("styles/fresh-finish-polish.css");
  const helper = read("features/fresh/frequencyPanel.js");
  assert.match(study, /queryKey: studyKey\("frequency", activeCohortId \|\| "public", selectedSubjectId, frequencyYears\)/);
  assert.match(study, /studyApi\.getPyqFrequency\(selectedSubjectId, frequencyYears, activeCohortId \|\| null\)/);
  assert.match(controller, /frequencyYears,\s+setFrequencyYears,/);
  assert.match(pages, /FREQUENCY_YEAR_OPTIONS\.map/);
  assert.match(pages, /setInterval\(\(\) => setMetricIndex[\s\S]*?3000\)/);
  assert.match(pages, /getFrequencyAccessibleSummary\(item, years\)/);
  assert.match(pages, /prefers-reduced-motion/);
  assert.match(helper, /frequency_available/);
  assert.match(helper, /hasEnoughVerifiedPapers/);
  assert.doesNotMatch(pages, /papers_with_topic[^\n]{0,80}of \$\{[^}]*total_papers/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?fresh-frequency-metric-deck/);
});


test("college admins can inspect and assign only published syllabi within a scoped cohort", () => {
  const collegeAdmin = read("features/fresh/FreshCollegeAdmin.jsx");
  const api = read("lib/api/admin.js");
  const routes = readBackend("routers/syllabus_versions.py");
  assert.match(collegeAdmin, /Manage syllabus/);
  assert.match(collegeAdmin, /listCollegePublishedSyllabusVersions\(cohort\.college_id\)/);
  assert.match(collegeAdmin, /getCollegeCohortSyllabusSelection\(cohort\.id\)/);
  assert.match(collegeAdmin, /window\.confirm\(message\)/);
  assert.match(collegeAdmin, /The assignment could not be verified/);
  assert.match(collegeAdmin, /No active published syllabus version is assigned/);
  assert.match(collegeAdmin, /draft versions are not listed/i);
  assert.match(api, /listCollegePublishedSyllabusVersions:.*published-syllabus-versions/);
  assert.match(api, /getCollegeCohortSyllabusSelection:.*college-admin\/cohorts/);
  assert.match(routes, /@router\.get\("\/admin\/college-admin\/cohorts\/\{cohort_id\}\/syllabus-selection"\)/);
  assert.match(routes, /_require_college_syllabus_admin\(db, user, cohort\.college_id\)/);
  assert.match(routes, /return \{"selection": None, "version": None\}/);
});


test("study planner can edit and reschedule planned sessions without deleting them", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const plannerStart = pages.indexOf("function FreshPlanner({ w }) {");
  const plannerEnd = pages.indexOf("function FreshAnnouncements({ w })", plannerStart);
  assert.ok(plannerStart >= 0 && plannerEnd > plannerStart, "active planner component should be present");
  const planner = pages.slice(plannerStart, plannerEnd);
  assert.match(planner, /function openEditSession\(item\)/);
  assert.match(planner, /EDIT PLANNED SESSION/);
  assert.match(planner, /workspaceApi\.studyPlan\.update\(editingItem\.id, \{/);
  assert.match(planner, /scheduled_for: String\(form\.get\("scheduled_for"\)/);
  assert.match(planner, /priority: Number\(form\.get\("priority"\)\)/);
  assert.match(planner, /topic_id: form\.get\("topic_id"\) \? Number\(form\.get\("topic_id"\)\) : null/);
  assert.match(planner, /Study session updated\./);
  assert.match(planner, /Edit \$\{item\.title\}/);
  assert.match(planner, /Delete \$\{item\.title\}/);
  assert.match(read("styles/fresh-finish-polish.css"), /\.fresh-study-actions/);
  assert.match(readBackend("schemas/learning_tools.py"), /class StudyPlanUpdate/);
});


test("personal deadlines expose owner-scoped edit and delete controls through existing protected endpoints", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const api = read("lib/api/workspace.js");
  assert.match(api, /update: \(id, body\) => api\(`\/deadlines\/\$\{id\}`, json\("PATCH", body\)\)/);
  assert.match(api, /remove: \(id\) => api\(`\/deadlines\/\$\{id\}`, \{ method: "DELETE" \}\)/);
  assert.match(pages, /canEdit=\{item\.source === "user" && item\.owner_id != null\}/);
  assert.match(pages, /workspaceApi\.deadlines\.update\(editingDeadline\.id/);
  assert.match(pages, /workspaceApi\.deadlines\.remove\(item\.id\)/);
  assert.match(pages, /window\.confirm\(`Delete the personal reminder/);
  assert.match(pages, /Only your personal reminders can be edited here/);
  assert.match(pages, /Personal reminder updated\./);
  assert.match(pages, /Personal reminder deleted\./);
});


test("Campus Wire renders notification bodies and provides offset-based older-notification loading", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const api = read("lib/api/workspace.js");
  const backend = readBackend("routers/notifications.py");
  const start = pages.indexOf("function FreshAnnouncements(");
  const end = pages.indexOf("function FreshAI(", start);
  assert.ok(start >= 0 && end > start, "Campus Wire component boundaries should be present");
  const campusWire = pages.slice(start, end);
  assert.match(campusWire, /item\.body && <p>\{item\.body\}<\/p>/);
  assert.match(campusWire, /Load older notifications/);
  assert.match(campusWire, /workspaceApi\.notifications\.list\(\{ limit: NOTIFICATION_PAGE_SIZE, offset \}\)/);
  assert.match(campusWire, /setOlderNotificationsError/);
  assert.match(api, /limit=\$\{encodeURIComponent\(limit\)\}&offset=\$\{encodeURIComponent\(offset\)\}/);
  assert.match(backend, /offset: int = Query\(0, ge=0, le=100000\)/);
  assert.match(backend, /\.offset\(offset\)\s*\.limit\(limit\)/);
});


test("Syllabus Studio subject changes use one coordinated transition without child animation collisions", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const motion = read("styles/fresh-motion-system.css");
  const start = pages.indexOf("function FreshSyllabus({ w }) {");
  const end = pages.indexOf("function FreshPYQs({ w })", start);
  assert.ok(start >= 0 && end > start, "active Syllabus Studio component boundaries should be present");
  const syllabus = pages.slice(start, end);

  assert.match(syllabus, /const \[subjectTransitionKey, setSubjectTransitionKey\] = useState\(0\)/);
  assert.match(syllabus, /const \[subjectTransitionPending, setSubjectTransitionPending\] = useState\(false\)/);
  assert.match(syllabus, /const \[subjectTransitionActive, setSubjectTransitionActive\] = useState\(false\)/);
  assert.match(syllabus, /const subjectTransitionVisible = subjectTransitionActive;/);
  assert.match(syllabus, /if \(nextSubjectId === String\(selectedSubjectId \?\? ""\)\) return/);
  assert.match(syllabus, /setSubjectTransitionPending\(true\)/);
  assert.match(syllabus, /subjectTransitionTimerRef\.current = window\.setTimeout/);
  assert.match(syllabus, /useLayoutEffect\(\(\) => \{/);
  assert.match(syllabus, /setSubjectTransitionKey\(\(current\) => current \+ 1\)/);
  assert.match(syllabus, /className=\{`fresh-syllabus-subject-stage\$\{subjectTransitionVisible \? " is-subject-transitioning" : ""\}`\} key=\{subjectTransitionKey\}/);
  assert.match(syllabus, /subjectChanged \|\| !filterChanged \|\| subjectTransitionVisible/);
  assert.match(syllabus, /fresh-topic-workbench-interaction\$\{topicTransitionActive && !subjectTransitionVisible \? " is-topic-changing" : ""\}/);
  assert.match(syllabus, /const chooseUnit = \(value\) =>/);
  assert.match(syllabus, /const navigateTopic = \(topic\) =>/);

  assert.match(motion, /@keyframes fresh-syllabus-subject-stage-enter/);
  assert.match(motion, /\.fresh-syllabus-subject-stage\.is-subject-transitioning\s*\{[^}]*animation:\s*fresh-syllabus-subject-stage-enter/s);
  assert.doesNotMatch(motion, /fresh-syllabus-subject-selected/);
  assert.match(motion, /data-subject-interacted="true"\] \{/);
  assert.match(motion, /fresh-workspace\[data-workspace="syllabus-studio"\]\[data-subject-interacted="true"\] \.fresh-syllabus-unit-enter/);
  assert.match(motion, /fresh-topic-workbench-interaction\.is-topic-changing\s*\{[^}]*animation:/s);
  assert.doesNotMatch(motion, /fresh-topic-workbench-interaction\s*\{\s*animation:/);
  const reducedMotion = motion.slice(motion.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reducedMotion, /\.fresh-syllabus-subject-stage\.is-subject-transitioning/);
  assert.match(reducedMotion, /\.fresh-topic-workbench-interaction\.is-topic-changing/);
});

test("core study workflow preserves the active topic between Syllabus Studio and Question Lab", () => {
  const routes = read("app/routes.js");
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  assert.match(routes, /if \(selection\.topicId\) params\.set\("topic_id", selection\.topicId\)/);
  assert.match(pages, /selectedTopicId: routeTopicId, setSelectedTopicId/);
  assert.match(pages, /const requestedTopic = topicsOf\(syllabus\)\.find/);
  assert.match(pages, /Back to syllabus/);
  assert.match(pages, /Practice this topic/);
});

test("study actions provide pending state, success feedback, and keyboard-accessible selection", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const actions = read("app/workspaceActions.js");
  const styles = read("styles/fresh-finish-polish.css");
  assert.match(pages, /busyBookmarks/);
  assert.match(pages, /Saving…/);
  assert.match(pages, /Removing…/);
  assert.match(pages, /aria-pressed=\{String\(topic\.id\) === String\(topicId\)\}/);
  assert.match(pages, /hasActiveQuestionFilters/);
  assert.match(actions, /Saved to your revision queue\./);
  assert.match(actions, /Removed from your revision queue\./);
  assert.match(styles, /\.fresh-question-page-actions/);
  assert.match(styles, /\.fresh-question-controls \.fresh-action:focus-visible/);
});

test("study pages reflow question and syllabus controls before tablet content gets cramped", () => {
  const styles = read("styles/fresh-finish-polish.css");
  assert.match(styles, /@media \(max-width: 1120px\)[\s\S]*?\.fresh-syllabus-detail-grid \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(styles, /@media \(max-width: 960px\)[\s\S]*?\.fresh-question-workspace \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(styles, /@media \(max-width: 420px\)[\s\S]*?\.fresh-question-controls \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.fresh-question-entry-actions/);
});
