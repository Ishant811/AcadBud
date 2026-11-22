import { readPlatformAdminFeature, readStudyFeatures, readSyllabusFeature, readQuestionBankFeature } from "../../scripts/source-contracts.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "..");
const read = (path) => readFileSync(resolve(src, path), "utf8");
const readBackend = (path) => readFileSync(resolve(src, "../../backend/app", path), "utf8");

test("the active unauthenticated and first-run routes use AcadBud workspace entry screens", () => {
  const app = read("App.jsx");
  assert.match(app, /import AuthScreen from "\.\/features\/auth\/AuthScreen\.jsx"/);
  assert.match(app, /import StudentOnboarding from "\.\/features\/auth\/StudentOnboarding\.jsx"/);
  assert.match(app, /<AuthScreen/);
  assert.match(app, /<StudentOnboarding/);
  assert.doesNotMatch(app, /features\/workspace\//);
});

test("the verified Supabase auth flow uses a fresh native form presentation", () => {
  const auth = read("features/auth/AuthScreen.jsx");
  const provider = read("features/auth/SupabaseEmailAuthPanel.jsx");
  assert.match(auth, /import SupabaseEmailAuthPanel from "@\/features\/auth\/SupabaseEmailAuthPanel\.jsx"/);
  assert.match(auth, /<SupabaseEmailAuthPanel/);
  assert.doesNotMatch(auth, /@\/features\/fresh\//);
  assert.match(provider, /export default function SupabaseEmailAuthPanel/);
  for (const behavior of ["signInDuringUpgrade", "signUp", "verifyOtp", "requestPasswordRecovery", "completePasswordRecovery", "submitInvitationToken", "submitLegacyLink"]) {
    assert.ok(provider.includes(behavior), `verified auth flow missing ${behavior}`);
  }
  assert.match(read("lib/auth/passwordRecovery.js"), /auth\.updatePassword/);
  assert.match(provider, /revokeSessions\("all"\)/);

});

test("active workspace routes use the new workspace family for student, faculty and admin pages", () => {
  const routes = read("app/WorkspacePageRoutes.jsx");
  assert.match(routes, /SyllabusPage/);
  assert.match(routes, /QuestionLabPage/);
  assert.doesNotMatch(routes, /WorkspacePages/);
  assert.match(routes, /QuestionBankManagement/);
  assert.match(routes, /PlatformAdminPage/);
  assert.match(routes, /CollegeAdminPage/);
  assert.match(routes, /is_platform_admin/);
  assert.match(routes, /can_manage_question_bank/);
  assert.doesNotMatch(routes, /features\/(dashboard|pyqs|deadlines|planner|announcements|bookmarks|ai|imports)\//);
});

test("active app stylesheet no longer imports the legacy page-style stack", () => {
const css=read('styles/app.css');for(const file of ['workspace-foundation.css','workspace-design.css','workspace-features.css'])assert.ok(css.includes(file));assert.doesNotMatch(css,/workspace-interface|workspace-polish|workspace-motion|auth-onboarding|feature-quiz-lab|feature-classroom/);
});

test("platform workstream links correspond to deep-linkable admin sections", () => {
  const pages = read("features/overview/OverviewPage.jsx");
  const admin = readPlatformAdminFeature();
  for (const section of ["requests", "institutions", "curriculum", "invitations", "users"]) {
    assert.ok(pages.includes(`section: "${section}"`), `missing dashboard link to ${section}`);
    assert.ok(admin.includes(`"${section}"`), `missing admin section ${section}`);
  }
  assert.match(admin, /useSearchParams/);
  assert.match(admin, /setSearchParams/);
});

test("the platform overview imports the icon used by its protected branch", () => {
  const pages = read("features/overview/OverviewPage.jsx");
  assert.match(pages, /import\s*\{[\s\S]*?ShieldCheck[\s\S]*?\}\s*from "lucide-react"/);
});

test("Question lab exposes tested client-side ordering without changing answer authorization", () => {
  const pages = readStudyFeatures();
  const ordering = read("features/practice/questionOrdering.js");
  assert.match(pages, /value="newest">Newest paper/);
  assert.match(pages, /filterAndSortQuestions\(questions, \{ year, query, order: questionOrder \}\)/);
  assert.match(ordering, /Missing years are consistently kept after dated questions/);
  assert.match(pages, /await revealAnswer\(item\.id\)/);
});




test("mobile search keeps one visible search surface and closes results on escape or outside interaction", () => {
const shell=read('components/layout/WorkspaceShell.jsx'),css=read('styles/workspace-foundation.css').replace(/\s+/g," ");assert.match(shell,/!mobileSearchOpen && searchInput\(\)/);assert.match(shell,/mobileSearchOpen && \([\s\S]*?className="ab-mobile-searchbar"/);assert.match(shell,/event\.key === "Escape"/);assert.match(shell,/searchBoxRef\.current\?\.contains/);assert.match(shell,/mobileSearchInputRef\.current\?\.focus\(\)/);assert.match(css,/@media \(max-width: 760px\)[\s\S]*\.ab-command-search \{ display: none;/);
});




test("admin and question catalogues distinguish load failure from a genuine empty result", () => {
  const collegeAdmin = read("features/admin/CollegeAdminPage.jsx");
  const questionBank = readQuestionBankFeature();
  const platformAdmin = readPlatformAdminFeature();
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
  assert.match(read("features/admin/usePlatformResources.js"), /Some platform resources could not be loaded/);
});

test("loading states use accessible skeletons and mobile hero details reflow compactly", () => {
const pages=readStudyFeatures(),primitive=read('components/ui/WorkspacePrimitives.jsx'),css=read('styles/workspace-design.css');assert.match(pages,/<WorkspaceLoading/);assert.match(primitive,/role="status"\s+aria-live="polite"\s+aria-busy="true"/);assert.match(primitive,/ab-skeleton-\$\{shape\}`\}\s+aria-hidden="true"/);assert.match(pages,/Questions could not be loaded/);assert.match(pages,/Progress unavailable/);assert.match(css,/\.ab-resume-art\s*\{[^}]*display:\s*none/s);
});


test("academic views preserve unknown data as unavailable instead of rendering zero or empty states", () => {

 const pages=(readStudyFeatures()+read("features/overview/StudentOverview.jsx")).replace(/\s+/g," "),study=read("features/syllabus/useStudyWorkspace.js");assert.match(study,/progressError: Boolean\(progressQuery\.isError && progressQuery\.data === undefined\)/);assert.match(study,/questionsError: Boolean\(questionsQuery\.isError && questionsQuery\.data === undefined\)/);assert.match(pages,/progressKnown = !progressLoading && !progressError/);assert.match(pages,/currentFrequency\.failed === currentFrequency\.requested/);assert.match(pages,/Paper data unavailable/);assert.match(pages,/Retry questions/);

});

test("failed background refreshes are announced and can be retried without hiding cached data", () => {

 const shared=read("components/workspace/WorkspacePageUI.jsx").replace(/\s+/g," "),pages=readStudyFeatures(),collections=read("app/useWorkspaceCollections.js"),study=read("features/syllabus/useStudyWorkspace.js");assert.match(shared,/function StaleDataNotices/);assert.match(shared,/The latest refresh for \{label\} failed/);assert.match(shared,/Showing the last successfully loaded data, which may be out of date/);assert.match(shared,/Promise\.resolve\(\)\s*\.then\(onRetry\)\s*\.catch/);assert.match(collections,/dashboardStale: Boolean\(dashboardQuery\.error && dashboardQuery\.data !== undefined\)/);assert.match(study,/questionsStale: Boolean\(questionsQuery\.error && questionsQuery\.data !== undefined\)/);assert.match(pages,/stale: catalogueStale, label: "subject catalogue", retry: retryCatalogue/);

});

test("stale syllabus progress cannot enable completion filters or completion writes", () => {
  const pages = readStudyFeatures();
  assert.match(pages, /const progressKnown = !progressLoading && !progressError && !progressStale/);
  assert.match(pages, /!progressKnown \? <>Progress unavailable<\/>/);
  assert.match(pages, /disabled=\{!progressKnown \|\| Boolean\(pendingTopics\[String\(activeTopic\.id\)\]\)\}/);
  assert.match(pages, /key !== "all" && !progressKnown/);
});

test("global search errors can be retried and keyboard users have a skip link", () => {
const shell=read('components/layout/WorkspaceShell.jsx'),search=read('app/useWorkspaceSearch.js');assert.match(shell,/Search unavailable/);assert.match(shell,/retrySearch\(\)/);assert.match(shell,/ab-skip-link" href="#workspace-content"/);assert.match(shell,/id="workspace-content"[\s\S]*?tabIndex=\{-1\}/);assert.match(search,/const retrySearch = useCallback/);
});


test("paper intake keeps a single layout grid and a balanced workspace shell", () => {
  const imports = read("features/pdf-imports/PaperImportsPage.jsx").replace(/\s+/g, " ");
  assert.match(imports, /className="fresh-intake-layout">\s*<Surface className="fresh-upload-station"/);
  assert.doesNotMatch(imports, /className="fresh-intake-layout"><div className="fresh-intake-layout"/);
});

test("PDF candidate review requires verified metadata instead of inventing an exam year, question number, marks, or type", () => {
  const imports = read("features/pdf-imports/PaperImportsPage.jsx").replace(/\s+/g, " ");
  assert.match(imports, /Select verified type/);
  assert.match(imports, /Select question category/);
  assert.match(imports, /candidateCategories\[key\] === "practice"/);
  assert.match(imports, /name="college"/);
  assert.match(imports, /value=\{\s*candidateColleges\[key\]\s*\|\|\s*""\s*\}/, "practice candidates must collect a college name");
  assert.match(imports, /defaultValue=\{\s*candidate\.exam_year \?\? ""\s*\}/);
  assert.match(imports, /defaultValue=\{\s*candidate\.question_no \?\? ""\s*\}/);
  assert.match(imports, /defaultValue=\{\s*candidate\.marks \?\? ""\s*\}/);
  assert.doesNotMatch(imports, /defaultValue=\{new Date\(\)\.getFullYear\(\)\}/);
  assert.doesNotMatch(imports, /defaultValue=\{candidate\.question_no \|\| `Q\$\{index \+ 1\}`\}/);
  assert.doesNotMatch(imports, /defaultValue=\{candidate\.marks \?\? 0\}/);
  const schema = readBackend("schemas/pdf_review.py");
  assert.match(schema, /if self\.category == "practice" and not \(self\.college or ""\)\.strip\(\)/);
  assert.match(schema, /if self\.category == "pyq" and self\.college/);
});

test("Paper Intake surfaces extraction truncation, warnings, reported source pages, and no-candidate outcomes", () => {
  const imports = read("features/pdf-imports/PaperImportsPage.jsx").replace(/\s+/g, " ");
  assert.match(imports, /summary\.text_truncated === true/);
  assert.match(imports, /Only the beginning of the extracted text was sent/);
  assert.match(imports, /summary\.warnings\)\s*\?\s*summary\.warnings\s*\.filter/);
  assert.match(imports, /Pages reported by extraction/);
  assert.match(imports, /No question candidates extracted/);
  assert.match(imports, /MathContent as="div" className="fresh-candidate-math-preview"/);
});

test("Paper Intake approval uses a canonical syllabus-topic picker and blocks saves when catalogue data is unavailable", () => {
  const imports = read("features/pdf-imports/PaperImportsPage.jsx").replace(/\s+/g, " ");
  assert.match(read("features/pdf-imports/useReviewTopics.js"), /questionBankApi\.listSubjects\(\)/);
  assert.match(read("features/pdf-imports/useReviewTopics.js"), /questionBankApi\.getSubjectSyllabus\(subject\.id\)/);
  assert.match(imports, /name="topic_id" defaultValue="" required disabled=\{\s*reviewTopicsLoading \|\| Boolean\(reviewTopicsError\) \|\| !reviewTopics\.length\s*\}/);
  assert.match(imports, /Canonical syllabus topic/);
  assert.match(imports, /Retry topic list/);
  assert.match(imports, /Approve & add/);
  assert.doesNotMatch(imports, /name="topic_id" type="number"/);
  assert.match(imports, /candidate\.review_status \? \(\s*expandedNow \?/);
});

test("faculty dashboard never treats failed deadline requests as an empty queue", () => {
  const pages = read("features/overview/OverviewPage.jsx").replace(/\s+/g, " ");
  const start = pages.indexOf('data-workspace="faculty-dashboard"');
  assert.ok(start >= 0);
  const faculty = pages.slice(start);
  assert.match(faculty, /deadlinesLoading \?/);
  assert.match(faculty, /deadlinesError \?/);
  assert.match(faculty, /Retry commitments/);
  assert.match(faculty, /officialDeadlinesUnavailable/);

});

test("manual question authoring does not prefill unknown academic metadata", () => {
  const questionBank = readQuestionBankFeature();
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
  const questionBank = readQuestionBankFeature();
  assert.match(questionBank, /setTimeout\(\(\) => setDebouncedSearch\(search\.trim\(\)\), 250\)/);
  assert.match(questionBank, /const loadQuestions = useCallback\(async \(query = ""\)/);
  assert.match(questionBank, /void loadQuestions\(debouncedSearch\)\.catch\(\(\) => \{\}\)/);
  assert.match(questionBank, /questionRequestRef\.current/);
  assert.match(questionBank, /const reload = useCallback\(async \(query = debouncedSearchRef\.current\)/);
});

test("structured question authoring validates answer keys and rectangular matrix data before saving", () => {
  const questionBank = readQuestionBankFeature();
  assert.match(questionBank, /Select exactly one correct option for a single-choice question/);
  assert.match(questionBank, /Select at least one correct option for a multiple-choice question/);
  assert.match(questionBank, /Complete every answer option before saving/);
  assert.match(questionBank, /Every matrix row must have the same number of columns/);
});



test("syllabus progress is unavailable rather than zero when there are no eligible topics", () => {

 const pages=(readStudyFeatures()+read("features/overview/OverviewPage.jsx")+read("features/overview/StudentOverview.jsx")).replace(/\s+/g," ");assert.match(pages,/progressKnown && ids\.length \? percent\(done, ids\.length\) : null/);assert.match(pages,/progressKnown && allTopics\.length \? percent\(done, allTopics\.length\) : null/);assert.match(pages,/No topics available to measure progress/);assert.match(pages,/p == null \? "Not confirmed"/);assert.match(pages,/subject\.total === 0|subject\.total \?/);

});

test("dashboard frequency treats missing or malformed paper totals as unavailable, not zero", () => {
  const pages = read("features/overview/dashboardFrequency.js").replace(/\s+/g, " ");
  assert.match(pages, /const rawTotal = result\?\.total_papers/);
  assert.match(pages, /rawTotal == null \|\| rawTotal === "" \|\| !Number\.isFinite\(Number\(rawTotal\)\) \|\| Number\(rawTotal\) < 0/);
  assert.match(pages, /if \(total === 0\) continue/);
});


test("Question Bank never silently accepts partial subject topic data or presents stale results as the current search", () => {
  const questionBank = readQuestionBankFeature();
  assert.match(questionBank, /const failed = results\.filter\(\(result\) => result\.status === "rejected"\)/);
  assert.match(questionBank, /if \(failed\.length\) throw new Error\(`Canonical topic data could not be refreshed/);
  assert.match(questionBank, /const \[topicError, setTopicError\] = useState\(""\)/);
  assert.match(questionBank, /if \(topicError\) throw new Error\("The canonical topic list is not current/);
  assert.match(questionBank, /disabled=\{Boolean\(topicError\)\}/);
  assert.match(questionBank, /Previous results are hidden until this request succeeds/);
  assert.match(questionBank, /topicError && selectedSubject !== "all"/);
});

test("college-admin cohort data and totals remain confined to current grants", () => {
  const collegeAdmin = read("features/admin/CollegeAdminPage.jsx");
  assert.match(collegeAdmin, /Object\.entries\(current\)\.filter\(\(\[collegeId\]\) => grants\.some\(\(grant\) => String\(grant\.college_id\) === collegeId\)\)/);
  assert.match(collegeAdmin, /grants\.reduce\(\(sum, grant\) => sum \+ \(cohortsByCollege\[String\(grant\.college_id\)\]/);
  assert.match(collegeAdmin, /cohortCountNeedsAttention \? "—" : totalCohorts/);
});

test("settings connection health check provides recovery after an unavailable response", () => {
  const settings = read("features/settings/ConnectionPanel.jsx");
  assert.match(settings, /const \[attempt, setAttempt\] = useState\(0\)/);
  assert.match(settings, /\[attempt\]/);
  assert.match(settings, /setHealth\("Checking"\);\s*setAttempt/);
  assert.match(settings, /disabled=\{health === "Checking"\}/);
  assert.match(settings, /new AbortController/);
});

test("question authoring reports partial image failure without inviting a duplicate create", () => {
  const questionBank = readQuestionBankFeature();
  assert.match(questionBank, /const created = await questionBankApi\.createQuestion\(payload\)/);
  assert.match(questionBank, /setEditingId\(created\.id\)/);
  assert.match(questionBank, /was created\. Its image could not be attached yet; the editor remains open so you can retry without creating a duplicate/);
  assert.match(questionBank, /The write succeeded, but the catalogue could not be refreshed/);
});

test("question verification, deletion, and CSV import distinguish committed writes from failed refreshes", () => {
  const questionBank = readQuestionBankFeature();
  assert.match(questionBank, /await action\(\);\s*setNotice\(message\);\s*try \{ await loadQuestions\(debouncedSearch\); \}\s*catch \{ setNotice\(`\$\{message\} The change was saved, but the catalogue could not be refreshed/);
  const csv = read("features/question-bank/QuestionCsvImport.jsx");
  assert.match(csv, /await api\.importCsv[\s\S]*setStatus\(message\);[\s\S]*await onImported\(\);[\s\S]*Refresh the question library to see the new records/);
});

test("opening a new question cannot silently discard an in-progress editor", () => {
  const questionBank = readQuestionBankFeature();
  assert.match(questionBank, /\{!showEditor && <button className="fresh-action fresh-action-solid" onClick=\{\(\) => \{ resetEditor\(\); setShowEditor\(true\); \}\}/);
  assert.doesNotMatch(questionBank, /resetEditor\(\); setShowEditor\(!showEditor\)/);
  assert.match(questionBank, /loading \|\| questionLoadError \|\| \(topicError && selectedSubject !== "all"\) \? "—" : visibleQuestions\.length/);
});

test("maintained authoring and PDF review require explicit academic metadata", () => {
  const bank = readQuestionBankFeature();
  const review = read("features/pdf-imports/PaperImportsPage.jsx");
  assert.match(bank, /exam_year: "", exam_type: "", question_no: ""/);
  assert.match(bank, /marks: "", category: ""/);
  assert.doesNotMatch(bank, /question_no: "1"|marks: "5"/);
  for (const field of ["exam_year", "question_no", "marks"]) {
    assert.ok(review.includes(`candidate.${field} ?? ""`));
  }
  assert.match(review, /name="exam_type"/);
  assert.match(review, /Select question category/);
  assert.doesNotMatch(review, /candidate\.marks \?\? 0/);
});

test("platform-admin aggregates do not report zero while source resources are unavailable or refreshing", () => {
  const admin = readPlatformAdminFeature();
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
  const admin = readPlatformAdminFeature();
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
  const auth = read("features/auth/AuthScreen.jsx");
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
  const auth = read("features/auth/AuthScreen.jsx");
  assert.match(auth, /disabled=\{requestBusy \|\| !API \|\| collegesLoading \|\| Boolean\(collegesError\) \|\| !selectedCollege \|\| cohortsLoading \|\| Boolean\(cohortsError\) \|\| !cohorts\.length/);
});

test("registration UI waits for the actual access policy and exposes a retry on failure", () => {
  const auth = read("features/auth/AuthScreen.jsx");
  assert.match(auth, /const \[registrationMode, setRegistrationMode\] = useState\(""\)/);
  assert.match(auth, /const \[registrationPolicyLoading, setRegistrationPolicyLoading\] = useState\(true\)/);
  assert.match(auth, /if \(!\["open", "invite_only", "approval_required"\]\.includes\(policy\?\.registration_mode\)\)/);
  assert.match(auth, /New account options could not be checked/);
  assert.match(auth, /Retry access settings/);
  assert.doesNotMatch(auth, /useState\("invite_only"\)/);
});


test("platform user-access tab declares its search state before rendering controls", () => {
  const admin = readPlatformAdminFeature();
  assert.match(admin, /const \[userSearchLoading, setUserSearchLoading\] = useState\(false\)/);
  assert.match(admin, /const \[userSearchError, setUserSearchError\] = useState\(""\)/);
  assert.match(admin, /!userSearchLoading && !userSearchError && users\.length === 0/);
});

test("legacy signup includes the configured Turnstile action and sends its token to the API", () => {
  const auth = read("features/auth/AuthScreen.jsx");
  const actions = read("app/workspaceActions.js");
  assert.match(auth, /TurnstileWidget action="legacy_register" onToken=\{setAccountCaptchaToken\}/);
  assert.match(auth, /name="captcha_token" value=\{accountCaptchaToken\}/);
  assert.match(auth, /TURNSTILE_REQUIRED && !accountCaptchaToken/);
  assert.match(actions, /data\.get\("captcha_token"\)/);
  assert.match(actions, /captcha_token: data\.get\("captcha_token"\)\.trim\(\)/);
});


test("signup challenges refresh after each attempt and supported policy modes remain aligned", () => {
  const widget = read("features/auth/components/TurnstileWidget.jsx");
  const legacyAuth = read("features/auth/AuthScreen.jsx");
  const providerAuth = read("features/auth/SupabaseEmailAuthPanel.jsx");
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
  const auth = read("features/auth/SupabaseEmailAuthPanel.jsx");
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

test("signup and academic onboarding expose course, preferences, review and saved completion", () => {
  const provider = read("features/auth/SupabaseEmailAuthPanel.jsx");
  const onboarding = read("features/auth/StudentOnboarding.jsx");
  const app = read("App.jsx");
  assert.match(provider, /STEP \{signupProgressStep\} OF 5/);
  assert.match(provider, /STEP 2 \/ 5 · VERIFY EMAIL/);
  assert.match(onboarding, /\["choose", "Your course"/);
  assert.match(onboarding, /\["preferences", "Study preferences"/);
  assert.match(onboarding, /setup-complete/);
  assert.match(onboarding, /await saveProfile\(true\);/);
  assert.match(onboarding, /await onComplete\(\)/);
  assert.match(app, /hasPendingSignupJourney/);
});

test("maintained flat curriculum import uses the shared CSV parser and required headers", () => {
  const admin = readPlatformAdminFeature();
  const parser = read("lib/csv.js");
  assert.match(admin, /parseCsvRows/);
  assert.match(admin, /validateCurriculumCsvRows/);
  assert.match(parser, /CURRICULUM_CSV_HEADERS/);
  assert.match(parser, /export function parseCsvRows/);
  assert.match(parser, /missing required columns/);
});


test("dashboard paper-signal lookup caps fan-out to the intended subject sample", () => {
  const hook = read("features/overview/useDashboardFrequency.js").replace(/\s+/g, " ");
  const rules = read("features/overview/dashboardFrequency.js");
  assert.match(rules, /DASHBOARD_SUBJECT_LIMIT = 8/);
  assert.match(hook, /subjects\.slice\(0, DASHBOARD_SUBJECT_LIMIT\)/);
  assert.match(hook, /Promise\.allSettled\( frequencySubjects\.map/);
  assert.match(hook, /Math\.min\(subjects\.length, DASHBOARD_SUBJECT_LIMIT\)/);

});

test("platform admin authoring controls pause when required reference catalogues are unavailable", () => {
  const admin = readPlatformAdminFeature();
  assert.match(admin, /inviteRole === "faculty" &&\s+resourceErrors\.subjects/);
  assert.match(admin, /resourceErrors\.cohorts \|\| resourceErrors\.colleges \|\| resourceErrors\.subjects/);
  assert.match(admin, /!subjects\.length/);
});

test("authentication transitions remain independent from optional browser session persistence", () => {
  const actions = read("app/workspaceActions.js");
  const controller = read("app/useWorkspaceController.js");
  const storage = read("lib/sessionStorage.js");
  assert.match(actions, /writeSessionValue\(\s*"acadbud_token",\s*result\.access_token,?\s*\)/);
  assert.match(actions, /setToken\(result\.access_token\)/);
  assert.match(controller, /removeSessionValue\("acadbud_token"\)/);
  assert.match(controller, /writeSessionValue\("acadbud_token", session\.access_token\)/);
  assert.match(storage, /catch\s*\{\s*return false;\s*\}/);
});

test("progress indicators expose contextual labels and text values to assistive technology", () => {
  const pages = readStudyFeatures();
  assert.match(read("components/workspace/WorkspacePageUI.jsx"), /role="progressbar"\s+aria-label=\{label\}[^>]*aria-valuetext=\{`\$\{safe\}% complete`\}/);
  assert.match(pages, /label=\{`\$\{subject\.name\} completion`\}/);
  assert.match(pages, /label=\{`\$\{selected\.name\} syllabus coverage`\}/);
  assert.match(pages, /label=\{`\$\{unit\.title\} completion`\}/);
});

test("date-only UI defaults use local ISO date keys rather than locale-dependent strings", () => {
  const pages = read("features/planning/DeadlinesPage.jsx") + read("features/planning/StudyPlannerPage.jsx");
  const admin = readPlatformAdminFeature();
  assert.match(pages, /import \{[^}]*\blocalDateKey\b[^}]*\} from "@\/lib\/format\.js"/);
  assert.match(admin, /import \{ localDateKey \} from "@\/lib\/format\.js"/);
  assert.doesNotMatch(`${pages}\n${admin}`, /toLocaleDateString\("en-CA"\)/);
});

test("question authoring form uses full-width section layout and responsive five-field metadata grid", () => {
  const questionBank = readQuestionBankFeature();

  assert.match(questionBank, /className="fresh-admin-form fresh-question-editor-form" onSubmit=\{submitQuestion\}/);
  assert.match(questionBank, /className="fresh-admin-form five-col"/);



});

test("invitation and author rows do not reserve a missing avatar column", () => {
  const admin = readPlatformAdminFeature();

  assert.match(admin, /fresh-admin-record fresh-admin-record-compact"\s+key=\{item\.id\}/);
  assert.match(admin, /fresh-admin-record fresh-admin-record-compact" key=\{item\.user_id\}/);

});

test("curriculum unit tree has explicit layout semantics and add forms span the subject browser", () => {
  const admin = readPlatformAdminFeature();

  assert.match(admin, /className="fresh-unit-admin-item"/);
  assert.match(admin, /className="fresh-unit-admin-heading"/);
  assert.match(admin, /className="fresh-topic-admin-item"/);
  assert.match(admin, /className="fresh-curriculum-mutation-form"/);



  assert.match(admin, /fresh-curriculum-structure-header/);
  assert.match(admin, /fresh-curriculum-form-heading/);
});


test("admin authoring screens use intentional task-based layouts instead of inherited generic grids", () => {
  const admin = readPlatformAdminFeature();
  const questionBank = readQuestionBankFeature();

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









});







test("institution creation forms put submit actions in their own non-overlapping row", () => {
  const admin = readPlatformAdminFeature();

  assert.equal((admin.match(/fresh-admin-form fresh-institution-form/g) || []).length, 4);
  assert.equal((admin.match(/fresh-institution-form-actions/g) || []).length, 4);



});

test("editing a question scrolls to and focuses the editor without manual page navigation", () => {
  const questionBank = readQuestionBankFeature();
  assert.match(questionBank, /const editorRef = useRef\(null\)/);
  assert.match(questionBank, /editor\.scrollIntoView\(\{ behavior: reducedMotion \? "auto" : "smooth", block: "start" \}\)/);
  assert.match(questionBank, /target\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(questionBank, /ref=\{editorRef\} id="question-editor" tabIndex=\{-1\} aria-labelledby="question-editor-title"/);
  assert.match(questionBank, /data-editor-initial-focus="question"/);
  assert.match(questionBank, /data-editor-initial-focus="topic"/);
});





test("platform user-access results give the full-width disclosure to the record and columns only to its summary", () => {
  const admin = readPlatformAdminFeature();

  assert.match(admin, /className="fresh-user-record" key=\{target\.id\}><summary>/);
  assert.match(admin, /aria-label="Search registered users"/);





});

test("question creation uses a searchable canonical-topic combobox with keyboard selection and explicit recovery states", () => {
  const bank = readQuestionBankFeature();

  assert.match(bank, /import \{ filterCanonicalTopics \} from "(?:\.\/|@\/features\/question-bank\/)topicSearch\.js"/);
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


});


test("student onboarding retries failed catalogues and requests class access before marking setup complete", () => {
  const onboarding = read("features/auth/StudentOnboarding.jsx");
  assert.match(onboarding, /Retry catalogue/);
  const requestIndex = onboarding.indexOf("await onboardingApi.requestCohortAccess()");
  const completeIndex = onboarding.indexOf("await saveProfile(true)");
  assert.ok(requestIndex >= 0 && completeIndex > requestIndex, "access request must succeed before setup is marked complete");
});


test("syllabus frequency panel keeps supported year windows and both verified counts visible", () => {
  const pages = readStudyFeatures();
  const study = read("features/syllabus/useStudyWorkspace.js");
  const controller = read("app/useWorkspaceController.js");

  const helper = read("features/syllabus/frequencyPanel.js");
  assert.match(study, /queryKey: studyKey\("frequency", activeCohortId \|\| "public", selectedSubjectId, frequencyYears\)/);
  assert.match(study, /studyApi\.getPyqFrequency\(selectedSubjectId, frequencyYears, activeCohortId \|\| null\)/);
  assert.match(controller, /frequencyYears,\s+setFrequencyYears,/);
  assert.match(pages, /FREQUENCY_YEAR_OPTIONS\.map/);
  assert.doesNotMatch(pages, /setMetricIndex|3-second rotation/);
  assert.match(pages, /getFrequencyMetricText\(item, 0, years\)/);
  assert.match(pages, /getFrequencyMetricText\(item, 1, years\)/);
  assert.match(pages, /getFrequencyAccessibleSummary\(item, years\)/);
  assert.match(pages, /How frequency is calculated/);
  assert.match(helper, /frequency_available/);
  assert.match(helper, /hasEnoughVerifiedPapers/);
  assert.doesNotMatch(pages, /papers_with_topic[^\n]{0,80}of \$\{[^}]*total_papers/);

});


test("college admins can inspect and assign only published syllabi within a scoped cohort", () => {
  const collegeAdmin = read("features/admin/CollegeAdminPage.jsx");
  const api = read("lib/api/admin.js");
  const routes = readBackend("routers/syllabus_versions.py");
  assert.match(collegeAdmin, /Manage syllabus/);
  assert.match(collegeAdmin, /listCollegePublishedSyllabusVersions\(cohort\.college_id\)/);
  assert.match(collegeAdmin, /getCollegeCohortSyllabusSelection\(cohort\.id\)/);
  assert.match(collegeAdmin, /await confirmAction\(message\)/);
  assert.match(collegeAdmin, /The assignment could not be verified/);
  assert.match(collegeAdmin, /No active published syllabus version is assigned/);
  assert.match(collegeAdmin, /draft versions are not listed/i);
  assert.match(api, /listCollegePublishedSyllabusVersions:[\s\S]*?published-syllabus-versions/);
  assert.match(api, /getCollegeCohortSyllabusSelection:[\s\S]*?college-admin\/cohorts/);
  assert.match(routes, /@router\.get\("\/admin\/college-admin\/cohorts\/\{cohort_id\}\/syllabus-selection"\)/);
  assert.match(routes, /_require_college_syllabus_admin\(db, user, cohort\.college_id\)/);
  assert.match(routes, /return \{"selection": None, "version": None\}/);
});


test("study planner can edit and reschedule planned sessions without deleting them", () => {
  const planner = read("features/planning/StudyPlannerPage.jsx").replace(/\s+/g, " ");
  assert.match(planner, /function openEditSession\(item\)/);
  assert.match(planner, /EDIT PLANNED SESSION/);
  assert.match(planner, /workspaceApi\.studyPlan\.update\(editingItem\.id, \{/);
  assert.match(planner, /scheduled_for: String\(form\.get\("scheduled_for"\)/);
  assert.match(planner, /priority: Number\(form\.get\("priority"\)\)/);
  assert.match(planner, /topic_id: form\.get\("topic_id"\) \? Number\(form\.get\("topic_id"\)\) : null/);
  assert.match(planner, /Study session updated\./);
  assert.match(planner, /Edit \$\{item\.title\}/);
  assert.match(planner, /Delete \$\{item\.title\}/);

  assert.match(readBackend("schemas/learning_tools.py"), /class StudyPlanUpdate/);
});


test("personal deadlines expose owner-scoped edit and delete controls through existing protected endpoints", () => {
  const pages = read("features/planning/DeadlinesPage.jsx").replace(/\s+/g, " ");
  const api = read("lib/api/workspace.js");
  assert.match(api, /update: \(id, body\) => api\(`\/deadlines\/\$\{id\}`, json\("PATCH", body\)\)/);
  assert.match(api, /remove: \(id\) => api\(`\/deadlines\/\$\{id\}`, \{ method: "DELETE" \}\)/);
  assert.match(pages, /canEdit=\{item\.source === "user" && item\.owner_id != null\}/);
  assert.match(pages, /workspaceApi\.deadlines\.update\(editingDeadline\.id/);
  assert.match(pages, /workspaceApi\.deadlines\.remove\(item\.id\)/);
  assert.match(pages, /await confirmAction\(\s*`Delete the personal reminder/);
  assert.match(pages, /Only your personal reminders can be edited here/);
  assert.match(pages, /Personal reminder updated\./);
  assert.match(pages, /Personal reminder deleted\./);
});


test("Campus Wire renders notification bodies and provides offset-based older-notification loading", () => {
  const campusWire = read("features/updates/UpdatesPage.jsx");
  const inbox = read("features/updates/useInbox.js");
  const api = read("lib/api/workspace.js");
  const backend = readBackend("routers/notifications.py");
  assert.match(campusWire, /item\.body && <p>\{item\.body\}<\/p>/);
  assert.match(campusWire, /Load older notifications/);
  assert.match(inbox, /workspaceApi\.notifications\.list\(\{\s*limit: NOTIFICATION_PAGE_SIZE,\s*offset,?\s*\}\)/);
  assert.match(inbox, /setOlderNotificationsError/);
  assert.match(api, /limit=\$\{encodeURIComponent\(limit\)\}&offset=\$\{encodeURIComponent\(offset\)\}/);
  assert.match(backend, /offset: int = Query\(0, ge=0, le=100000\)/);
  assert.match(backend, /\.offset\(offset\)\s*\.limit\(limit\)/);
});


test("Syllabus Studio subject changes use one coordinated transition without child animation collisions", () => {
const pages=readSyllabusFeature(),css=read('styles/workspace-design.css')+read('styles/workspace-foundation.css');const syllabus=pages;assert.match(syllabus,/subjectTransitionPending \|\| \(syllabusLoading && !syllabus\)/);assert.match(syllabus,/className="ab-course-main" key=/);assert.match(syllabus,/const chooseUnit = \(value\) =>/);assert.match(syllabus,/const navigateTopic = \(topic\) =>/);assert.match(css,/@keyframes ab-page-enter/);assert.match(css,/prefers-reduced-motion/);assert.doesNotMatch(syllabus,/subjectTransitionTimerRef|filterMotionTimerRef/);
});

test("core study workflow preserves the active topic between Syllabus Studio and Question Lab", () => {
  const routes = read("app/routes.js");
  const pages = readStudyFeatures();
  assert.match(routes, /if \(selection\.topicId\) params\.set\("topic_id", selection\.topicId\)/);
  assert.match(pages, /selectedTopicId: routeTopicId, setSelectedTopicId/);
  assert.match(pages, /const requestedTopic = topicsOf\(syllabus\)\.find/);
  assert.match(pages, /Back to syllabus/);
  assert.match(pages, /Practice this topic/);
});

test("study actions provide pending state, success feedback, and keyboard-accessible selection", () => {

 const pages=readStudyFeatures(),actions=read("app/workspaceActions.js"),styles=read("styles/workspace-design.css");assert.match(pages,/busyBookmarks/);assert.match(pages,/Saving…/);assert.match(pages,/Removing…/);assert.match(pages,/onClick=\{\(\) => chooseTopic\(topic\.id\)\}/);assert.match(pages,/aria-current=\{syllabusView === "unit" \? "page" : undefined\}/);assert.match(pages,/hasActiveQuestionFilters/);assert.match(actions,/Saved to your revision queue\./);assert.match(actions,/Removed from your revision queue\./);assert.match(styles,/button:focus-visible/);

});
