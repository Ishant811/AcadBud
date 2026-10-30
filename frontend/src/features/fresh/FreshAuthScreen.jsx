import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CalendarClock, Check, GraduationCap, Layers3, LockKeyhole, RefreshCw, Search, ShieldCheck, Sparkles } from "lucide-react";
import { API } from "@/lib/config.js";
import { hasSupabaseTokenHashCallback } from "@/lib/auth/callbackRoute.js";
import { TURNSTILE_REQUIRED } from "@/lib/auth/config.js";
import FreshSupabaseEmailAuthPanel from "@/features/fresh/FreshSupabaseEmailAuthPanel.jsx";
import { TurnstileWidget } from "@/features/auth/components/TurnstileWidget.jsx";

const valueProps = [
  { icon: BookOpen, title: "A syllabus you can act on", note: "Units, topics, and progress in one place." },
  { icon: Search, title: "Practice with context", note: "Work through past papers by topic." },
  { icon: CalendarClock, title: "A plan that stays realistic", note: "Keep deadlines and study sessions distinct." },
];

export default function FreshAuthScreen({ busy, error, onSubmit, authMode = "legacy", supabaseAuthConfigured = false, onProviderAuthenticated }) {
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

  return (
    <main className="fresh-auth-frame">
      <aside className="fresh-auth-rail">
        <a href="/" className="fresh-brand" aria-label="AcadBud home"><span className="fresh-brand-symbol"><GraduationCap size={21} /></span><span>acadbud<span className="fresh-auth-wordmark-period">.</span></span></a>
        <div className="fresh-auth-rail-content">
          <span className="fresh-overline">A BETTER WAY TO STUDY</span>
          <h1>Make room for<br /><em>real progress.</em></h1>
          <p className="fresh-auth-rail-copy">One purposeful space for the work behind the grades.</p>
          <div className="fresh-auth-value-list">
            {valueProps.map(({ icon: Icon, title, note }, i) => <div className="fresh-auth-value" key={title}><span className="fresh-auth-value-icon"><Icon size={17} /></span><span><b>{title}</b><small>{note}</small></span><span className="fresh-auth-value-index">0{i + 1}</span></div>)}
          </div>
        </div>
        <div className="fresh-auth-rail-footer"><span><ShieldCheck size={15} /> Your access stays scoped to your role.</span><span>Study Nook · AcadBud</span></div>
      </aside>

      <section className="fresh-auth-main">
        <header className="fresh-auth-mobile-head"><a href="/" className="fresh-brand"><span className="fresh-brand-symbol"><GraduationCap size={19} /></span><span>acadbud<span className="fresh-auth-wordmark-period">.</span></span></a><span>STUDY NOOK</span></header>
        <div className={`fresh-auth-content fresh-auth-content-${screen}`}>
          {screen === "welcome" && <>
            <div className="fresh-auth-welcome-head"><span className="fresh-overline">YOUR STUDY SPACE</span><button type="button" className="fresh-text-action" onClick={() => openAccount("login")}>Sign in <ArrowRight size={15} /></button></div>
            <div className="fresh-auth-overview" aria-label="Example study overview">
              <div className="fresh-auth-overview-top"><span className="fresh-auth-overview-label"><Sparkles size={14} /> A STUDY SPACE THAT MAKES SENSE</span><span className="fresh-auth-overview-dot"><i /> READY WHEN YOU ARE</span></div>
              <div className="fresh-auth-overview-title"><div><span className="fresh-overline">TODAY'S WORKSPACE</span><h2>Steady beats<br /><em>last-minute.</em></h2></div><div className="fresh-auth-overview-count"><strong>03</strong><span>clear next steps</span></div></div>
              <div className="fresh-auth-demo-list"><div><span className="fresh-auth-demo-num">01</span><span className="fresh-auth-demo-copy"><b>Review normalization</b><small>DBMS · Unit 3 · 20 min</small></span><span className="fresh-auth-demo-state"><Check size={13} /> Focus</span></div><div><span className="fresh-auth-demo-num">02</span><span className="fresh-auth-demo-copy"><b>Try a previous paper</b><small>Topic-wise practice · 5 questions</small></span><span className="fresh-auth-demo-state is-quiet">Practice</span></div><div><span className="fresh-auth-demo-num">03</span><span className="fresh-auth-demo-copy"><b>Check what is due next</b><small>Deadlines kept separate from study sessions</small></span><span className="fresh-auth-demo-state is-quiet">Plan</span></div></div>
              <p className="fresh-auth-demo-disclaimer">Illustrative preview — your workspace uses your own academic data.</p>
            </div>
            <div className="fresh-auth-start"><div><span className="fresh-overline">A LITTLE MORE CLARITY, EVERY DAY</span><h2>Start with what matters.</h2><p>Find your syllabus, practice with past papers, and build a study routine that fits your life.</p></div>
              {registrationPolicyLoading ? <div className="fresh-auth-policy-state" role="status" aria-live="polite">Checking registration options…</div> : registrationPolicyError ? <div className="fresh-auth-policy-state is-error" role="alert"><span>Registration options are temporarily unavailable. Sign-in remains available; new registration is held until the current access policy can be verified.</span><button type="button" className="fresh-action fresh-action-secondary" onClick={() => setRegistrationPolicyAttempt((attempt) => attempt + 1)}>Retry access settings <RefreshCw size={14} /></button></div> : registrationMode === "open" ? <button className="fresh-action fresh-action-primary fresh-auth-primary" type="button" onClick={() => openAccount("register")}>Create an account <ArrowRight size={17} /></button> : <div className="fresh-auth-start-actions"><button className="fresh-action fresh-action-primary fresh-auth-primary" type="button" onClick={openRequest}>Request beta access <ArrowRight size={17} /></button><button className="fresh-action fresh-action-secondary" type="button" onClick={() => openAccount("register")}>I have an invitation</button></div>}
            </div>
            <p className="fresh-auth-access-note">{registrationPolicyLoading ? "Checking the current access policy." : registrationPolicyError ? "Access rules have not been confirmed yet." : registrationMode === "open" ? "Public registration is enabled. Class-only features still require the appropriate membership." : registrationMode === "approval_required" ? "Beta access requires an approved request and a personal invitation." : "AcadBud Beta is invite-only. Access is granted by invitation or after request approval."} <span>Faculty and staff use their assigned accounts.</span></p>
          </>}

          {screen === "request" && <div className="fresh-auth-form-view"><button className="fresh-auth-back" type="button" onClick={() => setScreen("welcome")}><ArrowLeft size={16} /> Back to overview</button><span className="fresh-overline">ACADBud BETA / ACCESS REQUEST</span><h2>Request a place<br /><em>at the table.</em></h2><p className="fresh-auth-lead">An administrator will review your request. Submitting it does not create an account.</p>
            {requestError && <div className="fresh-message is-error" role="alert">{requestError}</div>}
            {collegesError && <div className="fresh-message is-error" role="alert"><span>{collegesError}</span><button type="button" className="fresh-action fresh-action-secondary" onClick={() => { void loadColleges(); }} disabled={collegesLoading}>{collegesLoading ? "Loading colleges…" : <>Retry college list <RefreshCw size={14} /></>}</button></div>}
            {cohortsError && <div className="fresh-message is-error" role="alert"><span>{cohortsError}</span><button type="button" className="fresh-action fresh-action-secondary" onClick={() => { setCohortsError(""); setCohortLoadAttempt((attempt) => attempt + 1); }} disabled={cohortsLoading}>{cohortsLoading ? "Loading cohorts…" : <>Retry cohort list <RefreshCw size={14} /></>}</button></div>}
            {requestSuccess ? <div className="fresh-message is-success" role="status"><b>Request received</b><p>{requestSuccess}</p><button type="button" className="fresh-action fresh-action-primary" onClick={() => setScreen("welcome")}>Back to AcadBud <ArrowRight size={15} /></button></div> : <form className="fresh-auth-form" onSubmit={submitRequest}>
              <label className="fresh-field"><span>Full name</span><input name="full_name" autoComplete="name" minLength={2} maxLength={120} required placeholder="Your name" /></label><label className="fresh-field"><span>Email address</span><input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
              <label className="fresh-field"><span>College</span><select value={selectedCollege} onChange={(e) => { setSelectedCollege(e.target.value); setCohorts([]); setCohortsError(""); setCohortsLoading(Boolean(e.target.value)); }} disabled={collegesLoading || Boolean(collegesError)} required><option value="">{collegesLoading ? "Loading college list…" : collegesError ? "College list unavailable — retry below" : colleges.length ? "Choose your college" : "No colleges configured yet"}</option>{colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="fresh-field"><span>Course / cohort</span><select name="cohort_id" required disabled={!selectedCollege || cohortsLoading || Boolean(cohortsError) || !cohorts.length}><option value="">{!selectedCollege ? "Choose a college first" : cohortsLoading ? "Loading cohorts…" : cohortsError ? "Cohort list unavailable — retry below" : cohorts.length ? "Choose your cohort" : "No cohorts configured for this college"}</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.branch} · intake {c.admission_year}</option>)}</select></label>
              <TurnstileWidget action="beta_access_request" onToken={setRequestCaptchaToken} />
              <label className="fresh-field"><span>What would you like to use AcadBud for? <small>Optional</small></span><textarea name="note" maxLength={1000} rows={3} placeholder="A little context, if useful" /></label>
              <button type="submit" className="fresh-action fresh-action-primary fresh-auth-primary" disabled={requestBusy || !API || collegesLoading || Boolean(collegesError) || !selectedCollege || cohortsLoading || Boolean(cohortsError) || !cohorts.length || (TURNSTILE_REQUIRED && !requestCaptchaToken)}>{requestBusy ? "Submitting request…" : "Submit access request"} <ArrowRight size={16} /></button><p className="fresh-auth-private-note">Please don't include sensitive personal information.</p>
            </form>}
          </div>}

          {screen === "account" && <div className="fresh-auth-form-view"><button className="fresh-auth-back" type="button" onClick={() => setScreen("welcome")}><ArrowLeft size={16} /> Back to overview</button>
            {registrationPolicyError && mode === "register" && <div className="fresh-message is-error" role="status">Access rules could not be verified. Account creation remains invitation-only until the policy loads. <button type="button" className="fresh-action fresh-action-secondary" onClick={() => setRegistrationPolicyAttempt((attempt) => attempt + 1)}>Retry access settings <RefreshCw size={14} /></button></div>}
          {authMode === "supabase" ? <div className="fresh-auth-provider-layout"><div className="fresh-auth-provider-panel"><FreshSupabaseEmailAuthPanel key={mode} initialMode={mode} registrationMode={registrationMode} onBack={() => setScreen("welcome")} onRequestAccess={openRequest} onProviderAuthenticated={onProviderAuthenticated} authConfigured={supabaseAuthConfigured} /></div></div> : <><span className="fresh-overline">ACCOUNT / {mode === "login" ? "WELCOME BACK" : "CREATE YOUR ACCOUNT"}</span><h2>{mode === "login" ? <>Pick up where<br /><em>you left off.</em></> : <>Let's make this<br /><em>space yours.</em></>}</h2><p className="fresh-auth-lead">{mode === "login" ? "Sign in to return to your study space." : registrationMode !== "open" ? "Enter the invitation token you received to create your account." : "Create your account and choose your class during setup."}</p>{mode === "register" && <div className="fresh-signup-progress is-legacy" aria-label="Signup step 1 of 3"><div className="fresh-signup-progress-copy"><span>ACCOUNT SETUP</span><b>STEP 1 OF 3</b></div><div className="fresh-signup-progress-track" aria-hidden="true"><i className="complete" /><i /><i /></div><div className="fresh-signup-progress-labels"><span className="active">Account</span><span>Academic setup</span><span>Review</span></div></div>}<form className="fresh-auth-form" onSubmit={submitAccount}>{(error || legacySignupError) && <div className="fresh-message is-error" role="alert">{legacySignupError || error}</div>}{mode === "register" && <label className="fresh-field"><span>Full name</span><input type="text" name="full_name" autoComplete="name" placeholder="Your full name" minLength={2} maxLength={120} required /></label>}<label className="fresh-field"><span>Email address</span><input type="email" name="email" autoComplete="email" placeholder="you@example.com" required /></label><label className="fresh-field"><span>Password</span><input type={showPassword ? "text" : "password"} name="password" minLength={mode === "register" ? 8 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register" ? "At least 8 characters" : "Your password"} required /></label>{mode === "register" && <label className="fresh-field"><span>Confirm password</span><input type={showPassword ? "text" : "password"} name="password_confirmation" value={legacyPasswordConfirmation} onChange={(event) => setLegacyPasswordConfirmation(event.target.value)} autoComplete="new-password" minLength={8} placeholder="Enter the same password again" required /></label>}{mode === "register" && <><label className="fresh-field"><span>Class invitation <small>{registrationMode !== "open" ? "Required" : "Optional"}</small></span><input name="invitation_token" autoComplete="off" placeholder="Invitation token" required={registrationMode !== "open"} minLength={registrationMode !== "open" ? 32 : undefined} maxLength={256} /></label><input type="hidden" name="captcha_token" value={accountCaptchaToken} readOnly /><TurnstileWidget action="legacy_register" onToken={setAccountCaptchaToken} resetKey={accountCaptchaResetKey} /></> }<button type="button" className="fresh-auth-inline-toggle" onClick={() => setShowPassword((value) => !value)}><LockKeyhole size={14} /> {showPassword ? "Hide password" : "Show password"}</button><button type="submit" className="fresh-action fresh-action-primary fresh-auth-primary" disabled={busy || (mode === "register" && TURNSTILE_REQUIRED && !accountCaptchaToken)}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}<ArrowRight size={16} /></button></form><p className="fresh-auth-switch">{mode === "login" ? "New to AcadBud?" : "Already have an account?"} <button type="button" onClick={() => openAccount(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></p></>}
          </div>}
        </div>
        <footer className="fresh-auth-footer"><span><Layers3 size={14} /> Built for learning, not busywork.</span><span>AcadBud Beta</span></footer>
      </section>
    </main>
  );
}
