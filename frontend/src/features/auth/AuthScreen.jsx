import { LegalLinks } from "@/features/legal/LegalPages.jsx";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CalendarClock, Layers3, LockKeyhole, RefreshCw, Search, ShieldCheck, } from "lucide-react";
import { API } from "@/lib/config.js";
import { hasSupabaseTokenHashCallback } from "@/lib/auth/callbackRoute.js";
import { TURNSTILE_REQUIRED } from "@/lib/auth/config.js";
import SupabaseEmailAuthPanel from "@/features/auth/SupabaseEmailAuthPanel.jsx";
import { TurnstileWidget } from "@/features/auth/components/TurnstileWidget.jsx";

const ENTRY_VIEWS = [
  { key: "syllabus", label: "Syllabus", icon: BookOpen, title: "See the course. Find your next topic.", steps: [["Subject", "Choose the course you are studying."], ["Unit", "Open one part of the syllabus at a time."], ["Topic", "Study the material and track your progress."]] },
  { key: "practice", label: "Practice", icon: Search, title: "Put your course knowledge to work.", steps: [["Find", "Browse questions by subject, topic and paper."], ["Practice", "Build a quiz or work through individual questions."], ["Review", "Check available verified answers and revisit your work."]] },
  { key: "plan", label: "Study plan", icon: CalendarClock, title: "Give the next study session a place.", steps: [["Choose", "Set the subjects and time you have available."], ["Plan", "Organise topics around your exam date."], ["Continue", "Return to your plan alongside upcoming deadlines."]] },
];

function EntryOverview({ policyLoading, policyError, registrationMode, onRetry, onAccount, onRequest, notice }) {
  const [view, setView] = useState("syllabus");
  const active = ENTRY_VIEWS.find((item) => item.key === view);
  const signupLabel = registrationMode === "open" ? "Create your account" : registrationMode === "invite_only" ? "Join with an invitation" : "Request access";
  return <main className="entry-home">
    <header className="entry-header"><a className="entry-brand" href="/" aria-label="AcadBud home"><span className="ab-monogram" aria-hidden="true">a</span><b>AcadBud</b></a><button type="button" className="fresh-action fresh-action-outline" onClick={() => onAccount("login")}>Sign in <ArrowRight size={15} /></button></header>
    {notice && <div className="entry-session-notice" role="status">{notice}</div>}
    <div className="entry-hero">
      <section className="entry-introduction"><span className="fresh-overline">YOUR ACADEMIC WORKSPACE</span><h1>Syllabus.<br />Past papers.<br /><span>A study plan.</span></h1><p>Find your course, practise its questions and decide what to study next. Keep the work together in AcadBud.</p><div className="entry-actions"><button type="button" className="fresh-action fresh-action-solid" disabled={policyLoading || Boolean(policyError)} onClick={() => registrationMode === "approval_required" ? onRequest() : onAccount("register")}>{policyLoading ? "Checking account options…" : signupLabel}<ArrowRight size={16} /></button><button type="button" className="fresh-action fresh-action-quiet" onClick={() => onAccount("login")}>I already have an account</button></div>{policyError ? <div className="entry-policy-error" role="alert"><p>New account options could not be checked. You can still sign in.</p><button type="button" className="fresh-action fresh-action-outline" onClick={onRetry}><RefreshCw size={14} /> Retry account options</button></div> : <p className="entry-access-note">{policyLoading ? "Checking the current access policy." : registrationMode === "open" ? "Create an account to set up your course. Private class resources require approved access." : registrationMode === "invite_only" ? "Have an invitation? Use it to join your assigned workspace." : "Access requests are reviewed before an account can join the beta."}</p>}{registrationMode === "approval_required" && !policyError && <button className="entry-invitation" type="button" onClick={() => onAccount("register")}>Have an invitation? Join your workspace <ArrowRight size={13} /></button>}</section>
      <section className="entry-product" aria-label="Explore how AcadBud works"><div className="entry-product-bar"><span><Layers3 size={15} /> Inside AcadBud</span><small>A connected study workflow</small></div><div className="entry-product-tabs" role="group" aria-label="Explore workspace features">{ENTRY_VIEWS.map(({ key, label, icon: Icon }) => <button type="button" aria-pressed={view === key} className={view === key ? "is-active" : ""} onClick={() => setView(key)} key={key}><Icon size={16} />{label}</button>)}</div><div className="entry-product-body" key={view}><span className="fresh-overline">{active.label}</span><h2>{active.title}</h2><ol className="entry-workflow">{active.steps.map(([title, detail], index) => <li key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{title}</h3><p>{detail}</p></div>{index < 2 && <ChevronEntry />}</li>)}</ol></div><div className="entry-product-footer"><ShieldCheck size={16} /><p>Your study profile is personal. Class access follows your approved membership.</p></div></section>
    </div>
    <section className="entry-capabilities" aria-label="What you can do"><div><BookOpen size={20} /><h2>Understand your course</h2><p>Move through subjects, units and topics with a clear place to return.</p></div><div><Search size={20} /><h2>Practise with purpose</h2><p>Use the question bank and quizzes alongside your syllabus.</p></div><div><CalendarClock size={20} /><h2>Make room for study</h2><p>Keep your study plan and academic deadlines in view.</p></div></section>
    <footer className="entry-footer"><b>AcadBud</b><LegalLinks /><span>Student, faculty and institution workspaces</span><button type="button" onClick={() => onAccount("login")}>Open your workspace <ArrowRight size={14} /></button></footer>
  </main>;
}
function ChevronEntry() { return <span className="entry-workflow-connector" aria-hidden="true" />; }

export default function AuthScreen({ busy, error, onSubmit, authMode = "legacy", supabaseAuthConfigured = false, onProviderAuthenticated, onLegacySignIn, notice }) {
  const [screen, setScreen] = useState(() => authMode === "supabase" && typeof window !== "undefined" && hasSupabaseTokenHashCallback(window.location.search) ? "account" : "welcome");
  const [registrationMode, setRegistrationMode] = useState("");
  const [registrationPolicyLoading, setRegistrationPolicyLoading] = useState(true);
  const [registrationPolicyError, setRegistrationPolicyError] = useState("");
  const [registrationPolicyAttempt, setRegistrationPolicyAttempt] = useState(0);
  const [mode, setMode] = useState(() => authMode === "supabase" && typeof window !== "undefined" && hasSupabaseTokenHashCallback(window.location.search) ? "login" : "register");
  const [showPassword, setShowPassword] = useState(false);
  const [legacyPasswordConfirmation, setLegacyPasswordConfirmation] = useState("");
  const [legacySignupError, setLegacySignupError] = useState("");
  const [accountCaptchaToken, setAccountCaptchaToken] = useState("");
  const [accountCaptchaResetKey, setAccountCaptchaResetKey] = useState(0);
  const [colleges, setColleges] = useState([]);
  const [collegesLoading, setCollegesLoading] = useState(false);
  const [collegesError, setCollegesError] = useState("");
  const [cohorts, setCohorts] = useState([]);
  const [cohortsLoading, setCohortsLoading] = useState(false);
  const [cohortsError, setCohortsError] = useState("");
  const [cohortLoadAttempt, setCohortLoadAttempt] = useState(0);
  const [selectedCollege, setSelectedCollege] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [requestSuccess, setRequestSuccess] = useState("");
  const [requestCaptchaToken, setRequestCaptchaToken] = useState("");

  useEffect(() => {
    let active = true;
    setRegistrationPolicyLoading(true);
    setRegistrationPolicyError("");
    async function loadRegistrationPolicy() {
      try {
        if (!API) throw new Error("The access policy is unavailable because the API is not configured.");
        const response = await fetch(`${API}/public/access-policy`);
        if (!response.ok) throw new Error("Registration options could not be verified. Retry to check the current access policy.");
        const policy = await response.json();
        if (!["open", "invite_only", "approval_required"].includes(policy?.registration_mode)) {
          throw new Error("The access policy returned an unsupported registration mode.");
        }
        if (active) setRegistrationMode(policy.registration_mode);
      } catch (cause) {
        if (active) {
          setRegistrationMode("");
          setRegistrationPolicyError(cause.message || "Registration options could not be verified.");
        }
      } finally {
        if (active) setRegistrationPolicyLoading(false);
      }
    }
    void loadRegistrationPolicy();
    return () => { active = false; };
  }, [registrationPolicyAttempt]);

  async function loadColleges() {
    if (!API) {
      setColleges([]);
      setCollegesError("The access-request service is not configured in this build.");
      return;
    }
    setCollegesLoading(true);
    setCollegesError("");
    try {
      const response = await fetch(`${API}/catalog/colleges`);
      if (!response.ok) throw new Error("The college list could not be loaded. Check your connection and retry.");
      const items = await response.json();
      if (!Array.isArray(items)) throw new Error("The college catalogue returned an unexpected response.");
      setColleges(items);
    } catch (e) {
      setColleges([]);
      setCollegesError(e.message || "The college list could not be loaded.");
    } finally {
      setCollegesLoading(false);
    }
  }

  function openRequest() {
    setScreen("request"); setRequestError(""); setRequestSuccess(""); setRequestCaptchaToken("");
    setCollegesError("");
    if (!colleges.length && !collegesLoading) void loadColleges();
  }

  useEffect(() => {
    let active = true;
    setCohorts([]);
    setCohortsError("");
    if (!selectedCollege || !API) {
      setCohortsLoading(false);
      if (selectedCollege && !API) setCohortsError("The cohort catalogue is unavailable because the API is not configured.");
      return () => { active = false; };
    }
    setCohortsLoading(true);
    fetch(`${API}/catalog/cohorts?college_id=${encodeURIComponent(selectedCollege)}`)
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("The cohort list could not be loaded. Retry to check this college again.")))
      .then((items) => {
        if (!Array.isArray(items)) throw new Error("The cohort catalogue returned an unexpected response.");
        if (active) setCohorts(items);
      })
      .catch((e) => { if (active) { setCohorts([]); setCohortsError(e.message || "The cohort list could not be loaded."); } })
      .finally(() => { if (active) setCohortsLoading(false); });
    return () => { active = false; };
  }, [selectedCollege, cohortLoadAttempt]);

  async function submitRequest(event) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    setRequestBusy(true); setRequestError(""); setRequestSuccess("");
    try {
      const chosenCohort = cohorts.find((item) => String(item.id) === String(form.get("cohort_id")));
      if (!chosenCohort || String(chosenCohort.college_id) !== String(selectedCollege)) {
        throw new Error("Choose a current cohort from the selected college before submitting.");
      }
      const response = await fetch(`${API}/public/beta-access-requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ full_name: form.get("full_name"), email: form.get("email"), cohort_id: Number(form.get("cohort_id")), note: form.get("note") || null, captcha_token: requestCaptchaToken || null }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || "Could not submit your request.");
      setRequestSuccess(payload.message || "Your request has been received."); setRequestCaptchaToken(""); formElement.reset(); setSelectedCollege("");
    } catch (e) { setRequestError(e.message || "Could not submit your request."); }
    finally { setRequestBusy(false); }
  }

  function openAccount(nextMode) { setMode(nextMode); setShowPassword(false); setLegacyPasswordConfirmation(""); setLegacySignupError(""); setAccountCaptchaToken(""); setAccountCaptchaResetKey((value) => value + 1); setScreen("account"); }

  async function submitAccount(event) {
    const submittedMode = mode;
    if (authMode !== "supabase" && submittedMode === "register") {
      const form = new FormData(event.currentTarget);
      const fullName = String(form.get("full_name") || "").trim().replace(/\s+/g, " ");
      if (fullName.length < 2) {
        event.preventDefault(); setLegacySignupError("Enter your full name (at least 2 characters)."); return;
      }
      if (String(form.get("password") || "") !== legacyPasswordConfirmation) {
        event.preventDefault(); setLegacySignupError("The passwords do not match."); return;
      }
    }
    setLegacySignupError("");
    const submission = onSubmit(event, submittedMode);
    if (submittedMode !== "register" || authMode === "supabase") return submission;
    try {
      return await submission;
    } finally {
      setAccountCaptchaToken("");
      setAccountCaptchaResetKey((value) => value + 1);
    }
  }

  if (screen === "welcome") return <EntryOverview policyLoading={registrationPolicyLoading} policyError={registrationPolicyError} registrationMode={registrationMode} onRetry={() => setRegistrationPolicyAttempt((value) => value + 1)} onAccount={openAccount} onRequest={openRequest} notice={notice} />;

  return (
    <main className="fresh-auth-frame entry-auth-shell">
      <header className="entry-header"><button type="button" className="entry-brand" onClick={() => setScreen("welcome")} aria-label="AcadBud home"><span className="ab-monogram" aria-hidden="true">a</span><b>AcadBud</b></button><button type="button" className="fresh-action fresh-action-quiet" onClick={() => setScreen("welcome")}><ArrowLeft size={14} /> Back to AcadBud</button></header>

      <section className="fresh-auth-main">
        <header className="fresh-auth-mobile-head"><a href="/" className="fresh-brand"><span className="ab-monogram" aria-hidden="true">a</span><span>AcadBud</span></a><span>ACADEMIC WORKSPACE</span></header>
        <div className={`fresh-auth-content fresh-auth-content-${screen}`}>
          {screen === "request" && <div className="fresh-auth-form-view"><button className="fresh-auth-back" type="button" onClick={() => setScreen("welcome")}><ArrowLeft size={16} /> Back to overview</button><span className="fresh-overline">ACADBud BETA / ACCESS REQUEST</span><h1>Request access</h1><p className="fresh-auth-lead">An administrator will review your request. Submitting it does not create an account.</p>
            {requestError && <div className="fresh-message is-error" role="alert">{requestError}</div>}
            {collegesError && <div className="fresh-message is-error" role="alert"><span>{collegesError}</span><button type="button" className="fresh-action fresh-action-secondary" onClick={() => { void loadColleges(); }} disabled={collegesLoading}>{collegesLoading ? "Loading colleges…" : <>Retry college list <RefreshCw size={14} /></>}</button></div>}
            {cohortsError && <div className="fresh-message is-error" role="alert"><span>{cohortsError}</span><button type="button" className="fresh-action fresh-action-secondary" onClick={() => { setCohortsError(""); setCohortLoadAttempt((attempt) => attempt + 1); }} disabled={cohortsLoading}>{cohortsLoading ? "Loading cohorts…" : <>Retry cohort list <RefreshCw size={14} /></>}</button></div>}
            {requestSuccess ? <div className="fresh-message is-success" role="status"><b>Request received</b><p>{requestSuccess}</p><button type="button" className="fresh-action fresh-action-primary" onClick={() => setScreen("welcome")}>Back to AcadBud <ArrowRight size={15} /></button></div> : <form className="fresh-auth-form" onSubmit={submitRequest}>
              <label className="fresh-field"><span>Full name</span><input name="full_name" autoComplete="name" minLength={2} maxLength={120} required placeholder="Your name" /></label><label className="fresh-field"><span>Email address</span><input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
              <label className="fresh-field"><span>College</span><WorkspaceSelect aria-label="College" value={selectedCollege} onChange={(e) => { setSelectedCollege(e.target.value); setCohorts([]); setCohortsError(""); setCohortsLoading(Boolean(e.target.value)); }} disabled={collegesLoading || Boolean(collegesError)} required><option value="">{collegesLoading ? "Loading college list…" : collegesError ? "College list unavailable — retry below" : colleges.length ? "Choose your college" : "No colleges configured yet"}</option>{colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</WorkspaceSelect></label>
              <label className="fresh-field"><span>Course / cohort</span><WorkspaceSelect aria-label="Course / cohort" name="cohort_id" required disabled={!selectedCollege || cohortsLoading || Boolean(cohortsError) || !cohorts.length}><option value="">{!selectedCollege ? "Choose a college first" : cohortsLoading ? "Loading cohorts…" : cohortsError ? "Cohort list unavailable — retry below" : cohorts.length ? "Choose your cohort" : "No cohorts configured for this college"}</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.branch} · intake {c.admission_year}</option>)}</WorkspaceSelect></label>
              <TurnstileWidget action="beta_access_request" onToken={setRequestCaptchaToken} />
              <label className="fresh-field"><span>What would you like to use AcadBud for? <small>Optional</small></span><textarea name="note" maxLength={1000} rows={3} placeholder="A little context, if useful" /></label>
              <button type="submit" className="fresh-action fresh-action-primary fresh-auth-primary" disabled={requestBusy || !API || collegesLoading || Boolean(collegesError) || !selectedCollege || cohortsLoading || Boolean(cohortsError) || !cohorts.length || (TURNSTILE_REQUIRED && !requestCaptchaToken)}>{requestBusy ? "Submitting request…" : "Submit access request"} <ArrowRight size={16} /></button><p className="fresh-auth-private-note">Please don't include sensitive personal information.</p>
            </form>}
          </div>}

          {screen === "account" && <div className="fresh-auth-form-view"><button className="fresh-auth-back" type="button" onClick={() => setScreen("welcome")}><ArrowLeft size={16} /> Back to overview</button>
            {registrationPolicyError && mode === "register" && <div className="fresh-message is-error" role="status">Access rules could not be verified. Account creation remains invitation-only until the policy loads. <button type="button" className="fresh-action fresh-action-secondary" onClick={() => setRegistrationPolicyAttempt((attempt) => attempt + 1)}>Retry access settings <RefreshCw size={14} /></button></div>}
          {authMode === "supabase" ? <div className="fresh-auth-provider-layout"><div className="fresh-auth-provider-panel"><SupabaseEmailAuthPanel key={mode} initialMode={mode} registrationMode={registrationMode} onBack={() => setScreen("welcome")} onRequestAccess={openRequest} onProviderAuthenticated={onProviderAuthenticated} onLegacySignIn={onLegacySignIn} authConfigured={supabaseAuthConfigured} /></div></div> : <><span className="fresh-overline">ACCOUNT / {mode === "login" ? "WELCOME BACK" : "CREATE YOUR ACCOUNT"}</span><h1>{mode === "login" ? <>Sign in to AcadBud</> : <>Create your account</>}</h1><p className="fresh-auth-lead">{mode === "login" ? "Sign in to return to your study space." : registrationMode !== "open" ? "Enter the invitation token you received to create your account." : "Create your account and choose your class during setup."}</p>{mode === "register" && <div className="fresh-signup-progress is-legacy" aria-label="Signup step 1 of 4"><div className="fresh-signup-progress-copy"><span>ACCOUNT SETUP</span><b>STEP 1 OF 4</b></div><div className="fresh-signup-progress-track" aria-hidden="true"><i className="complete" /><i /><i /><i /></div><div className="fresh-signup-progress-labels"><span className="active">Account</span><span>Course</span><span>Preferences</span><span>Review</span></div></div>}<form className="fresh-auth-form" onSubmit={submitAccount}>{(error || legacySignupError) && <div className="fresh-message is-error" role="alert">{legacySignupError || error}</div>}{mode === "register" && <label className="fresh-field"><span>Full name</span><input type="text" name="full_name" autoComplete="name" placeholder="Your full name" minLength={2} maxLength={120} required /></label>}<label className="fresh-field"><span>Email address</span><input type="email" name="email" autoComplete="email" placeholder="you@example.com" required /></label><label className="fresh-field"><span>Password</span><input type={showPassword ? "text" : "password"} name="password" minLength={mode === "register" ? 8 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register" ? "At least 8 characters" : "Your password"} required /></label>{mode === "register" && <label className="fresh-field"><span>Confirm password</span><input type={showPassword ? "text" : "password"} name="password_confirmation" value={legacyPasswordConfirmation} onChange={(event) => setLegacyPasswordConfirmation(event.target.value)} autoComplete="new-password" minLength={8} placeholder="Enter the same password again" required /></label>}{mode === "register" && <><label className="fresh-field"><span>Class invitation <small>{registrationMode !== "open" ? "Required" : "Optional"}</small></span><input name="invitation_token" autoComplete="off" placeholder="Invitation token" required={registrationMode !== "open"} minLength={registrationMode !== "open" ? 32 : undefined} maxLength={256} /></label><input type="hidden" name="captcha_token" value={accountCaptchaToken} readOnly /><TurnstileWidget action="legacy_register" onToken={setAccountCaptchaToken} resetKey={accountCaptchaResetKey} /></> }<button type="button" className="fresh-auth-inline-toggle" onClick={() => setShowPassword((value) => !value)}><LockKeyhole size={14} /> {showPassword ? "Hide password" : "Show password"}</button><button type="submit" className="fresh-action fresh-action-primary fresh-auth-primary" disabled={busy || (mode === "register" && TURNSTILE_REQUIRED && !accountCaptchaToken)}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}<ArrowRight size={16} /></button></form><p className="fresh-auth-switch">{mode === "login" ? "New to AcadBud?" : "Already have an account?"} <button type="button" onClick={() => openAccount(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></p></>}
          </div>}
        </div>
        <LegalLinks /><footer className="fresh-auth-footer"><ShieldCheck size={14} /><span>Sign in to your account. Class access remains permission-controlled.</span></footer>
      </section>
    </main>
  );
}
