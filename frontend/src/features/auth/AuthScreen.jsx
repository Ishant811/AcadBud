import { useEffect, useState } from "react";
import { API } from "@/lib/config.js";
import { SupabaseEmailAuthPanel } from "./SupabaseEmailAuthPanel.jsx";
import { hasSupabaseTokenHashCallback } from "@/lib/auth/callbackRoute.js";
import { TURNSTILE_REQUIRED } from "@/lib/auth/config.js";
import { TurnstileWidget } from "./components/TurnstileWidget.jsx";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  Eye,
  EyeOff,
  FileQuestion,
  GraduationCap,
  ListTodo,
  Search,
  UserRoundSearch,
} from "lucide-react";

const slides = [
  {
    eyebrow: "YOUR SYLLABUS, MADE CLEAR",
    title: "Know what to study next.",
    description:
      "Keep subjects, units and topics in one calm, organized place.",
    icon: <BookOpen size={18} aria-hidden="true" />,
    cardTitle: "Database Management Systems",
    cardMeta: "UNIT 03 · RELATIONAL MODEL",
    cardFoot: "8 topics to explore",
    progress: "72%",
  },
  {
    eyebrow: "PRACTICE WITH PURPOSE",
    title: "Make past papers count.",
    description:
      "Find topic-wise questions and spot the ideas that keep coming back.",
    icon: <FileQuestion size={18} aria-hidden="true" />,
    cardTitle: "Normalization",
    cardMeta: "PAST PAPER · QUESTION 04",
    cardFoot: "Asked in 4 of the last 5 years",
    progress: "80%",
  },
  {
    eyebrow: "A PLAN THAT FITS REAL LIFE",
    title: "Small steps add up.",
    description:
      "Bring your study plan and deadlines together, one session at a time.",
    icon: <CalendarClock size={18} aria-hidden="true" />,
    cardTitle: "Your week, at a glance",
    cardMeta: "STUDY PLAN · THIS WEEK",
    cardFoot: "Revise one topic next",
    progress: "62%",
  },
];

export function AuthScreen({
  busy,
  error,
  onSubmit,
  authMode = "legacy",
  supabaseAuthConfigured = false,
  onProviderAuthenticated,
}) {
  const [screen, setScreen] = useState(() => {
    if (authMode !== "supabase" || typeof window === "undefined") return "welcome";
    return hasSupabaseTokenHashCallback(window.location.search) ? "account" : "welcome";
  });
  const [registrationMode, setRegistrationMode] = useState("invite_only");
  const [colleges, setColleges] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [selectedCollege, setSelectedCollege] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [requestSuccess, setRequestSuccess] = useState("");
  const [requestCaptchaToken, setRequestCaptchaToken] = useState("");
  const [mode, setMode] = useState(() => {
    if (authMode !== "supabase" || typeof window === "undefined") return "register";
    return hasSupabaseTokenHashCallback(window.location.search) ? "login" : "register";
  });
  const [slide, setSlide] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const current = slides[slide];

  useEffect(() => {
    if (!API) return;
    fetch(`${API}/public/access-policy`)
      .then((response) => response.ok ? response.json() : null)
      .then((policy) => {
        if (policy?.registration_mode) setRegistrationMode(policy.registration_mode);
      })
      .catch(() => {});
  }, []);

  async function openAccessRequest() {
    setScreen("request");
    setRequestError("");
    setRequestSuccess("");
    setRequestCaptchaToken("");
    if (colleges.length || !API) return;
    try {
      const response = await fetch(`${API}/catalog/colleges`);
      if (!response.ok) throw new Error("Could not load the college list. Please try again.");
      setColleges(await response.json());
    } catch (error) {
      setRequestError(error.message || "Could not load colleges.");
    }
  }

  useEffect(() => {
    if (!selectedCollege || !API) return;
    let active = true;
    fetch(`${API}/catalog/cohorts?college_id=${encodeURIComponent(selectedCollege)}`)
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not load cohorts.")))
      .then((items) => { if (active) setCohorts(items); })
      .catch((error) => { if (active) setRequestError(error.message); });
    return () => { active = false; };
  }, [selectedCollege]);

  async function submitAccessRequest(event) {
    event.preventDefault();
    setRequestBusy(true);
    setRequestError("");
    setRequestSuccess("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch(`${API}/public/beta-access-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: form.get("full_name"),
          email: form.get("email"),
          cohort_id: Number(form.get("cohort_id")),
          note: form.get("note") || null,
          captcha_token: requestCaptchaToken || null,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || "Could not submit your request.");
      setRequestSuccess(payload.message || "Your request has been received.");
      setRequestCaptchaToken("");
      formElement.reset();
      setSelectedCollege("");
      setCohorts([]);
    } catch (error) {
      setRequestError(error.message || "Could not submit your request.");
    } finally {
      setRequestBusy(false);
    }
  }

  function openAccount(nextMode) {
    setMode(nextMode);
    setShowPassword(false);
    setScreen("account");
  }

  return (
    <main className="auth-screen auth-screen-studia">
      <aside className="auth-visual" aria-label="About AcadBud">
        <a className="auth-brand" href="/" aria-label="AcadBud home">
          <span className="auth-brand-mark">
            <GraduationCap size={21} aria-hidden="true" />
          </span>
          <span>AcadBud</span>
        </a>
        <div className="auth-visual-content">
          <span className="auth-kicker">A CALMER WAY TO PREPARE</span>
          <h1>
            Make progress
            <br />
            <span>feel possible.</span>
          </h1>
          <p>
            Your syllabus, past papers, deadlines and study plan—connected in
            one thoughtful study space.
          </p>
          <div className="auth-points">
            <span>
              <FileQuestion size={17} aria-hidden="true" /> Topic-wise past
              papers
            </span>
            <span>
              <CalendarClock size={17} aria-hidden="true" /> Deadlines in one
              place
            </span>
            <span>
              <ListTodo size={17} aria-hidden="true" /> A plan that moves with
              you
            </span>
          </div>
        </div>
        <p className="auth-visual-footer">
          Made for the work behind the grades.
        </p>
      </aside>

      <section className="auth-content">
        <div className="auth-content-inner">
          <a className="auth-mobile-brand" href="/" aria-label="AcadBud home">
            <span className="auth-brand-mark">
              <GraduationCap size={21} aria-hidden="true" />
            </span>
            <span>AcadBud</span>
          </a>

          {screen === "welcome" ? (
            <div className="onboarding-welcome" aria-live="polite">
              <div className="onboarding-welcome-top">
                <span className="auth-kicker">YOUR STUDY SPACE</span>
                <button
                  className="onboarding-login-link"
                  type="button"
                  onClick={() => openAccount("login")}
                >
                  Log in
                </button>
              </div>
              <div className="onboarding-art" aria-hidden="true">
                <div className="onboarding-orbit onboarding-orbit-one" />
                <div className="onboarding-orbit onboarding-orbit-two" />
                <div className="onboarding-study-card">
                  <span className="onboarding-card-meta">
                    <span>{current.icon}</span>
                    {current.cardMeta}
                  </span>
                  <strong>{current.cardTitle}</strong>
                  <div className="onboarding-card-progress">
                    <i style={{ width: current.progress }} />
                  </div>
                  <span className="onboarding-card-foot">
                    <Check size={14} aria-hidden="true" />
                    {current.cardFoot}
                  </span>
                </div>
                <div className="onboarding-float onboarding-float-search">
                  <Search size={15} />
                  <span>Find a topic</span>
                </div>
                <div className="onboarding-float onboarding-float-date">
                  <CalendarClock size={16} />
                  <span>
                    Next deadline
                    <br />
                    <b>Friday</b>
                  </span>
                </div>
              </div>
              <div className="onboarding-caption">
                <span className="auth-kicker">{current.eyebrow}</span>
                <h2>{current.title}</h2>
                <p>{current.description}</p>
              </div>
              <div
                className="onboarding-dots"
                role="group"
                aria-label="Onboarding introduction"
              >
                {slides.map((item, index) => (
                  <button
                    key={item.eyebrow}
                    type="button"
                    className={slide === index ? "active" : ""}
                    onClick={() => setSlide(index)}
                    aria-label={`Show introduction ${index + 1}`}
                    aria-pressed={slide === index}
                  />
                ))}
              </div>
              {registrationMode === "open" ? (
                <button
                  className="btn btn-primary full-width onboarding-start"
                  type="button"
                  onClick={() => openAccount("register")}
                >
                  Create an account <ArrowRight size={17} aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    className="btn btn-primary full-width onboarding-start"
                    type="button"
                    onClick={openAccessRequest}
                  >
                    <UserRoundSearch size={17} aria-hidden="true" /> Request beta access
                  </button>
                  <button
                    className="btn btn-quiet full-width"
                    type="button"
                    onClick={() => openAccount("register")}
                  >
                    I already have an invitation
                  </button>
                  <p className="onboarding-staff-note">
                    AcadBud Beta · Access is granted by invitation or after request approval.
                  </p>
                </>
              )}
              <p className="onboarding-staff-note">
                Faculty or staff? <span>Use your assigned AcadBud account.</span>
              </p>
            </div>
          ) : screen === "request" ? (
            <div className="onboarding-account beta-request-screen">
              <button
                className="onboarding-back"
                type="button"
                onClick={() => setScreen("welcome")}
                aria-label="Back to welcome"
              >
                <ArrowLeft size={17} /> Back
              </button>
              <div className="auth-form-heading">
                <span className="auth-kicker">ACADBud BETA</span>
                <h2>Request access.</h2>
                <p className="muted">Tell us where you study. An administrator will review your request; submitting it does not create an account.</p>
              </div>
              {requestError && <div className="alert alert-error" role="alert">{requestError}</div>}
              {requestSuccess ? (
                <div className="alert alert-success" role="status">
                  <strong>Request received</strong><p>{requestSuccess}</p>
                  <button className="btn btn-primary full-width" type="button" onClick={() => setScreen("welcome")}>Back to AcadBud</button>
                </div>
              ) : (
                <form className="auth-form auth-form-studia" onSubmit={submitAccessRequest}>
                  <label className="field-label">Full name<input name="full_name" autoComplete="name" minLength={2} maxLength={120} required placeholder="Your name" /></label>
                  <label className="field-label">Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
                  <label className="field-label">College<select value={selectedCollege} onChange={(event) => {
                    setSelectedCollege(event.target.value);
                    setCohorts([]);
                  }} required>
                    <option value="">Choose your college</option>
                    {colleges.map((college) => <option key={college.id} value={college.id}>{college.name}</option>)}
                  </select></label>
                  <label className="field-label">Course / class cohort<select name="cohort_id" required disabled={!selectedCollege || cohorts.length === 0}>
                    <option value="">{!selectedCollege ? "Choose a college first" : cohorts.length ? "Choose your cohort" : "No cohorts configured for this college"}</option>
                    {cohorts.map((cohort) => <option key={cohort.id} value={cohort.id}>{cohort.branch} · intake {cohort.admission_year}</option>)}
                  </select></label>
                  <TurnstileWidget action="beta_access_request" onToken={setRequestCaptchaToken} />
                  <label className="field-label">Anything else? <span className="optional-label">Optional</span><textarea name="note" maxLength={1000} rows={3} placeholder="What would you like to use AcadBud for?" /></label>
                  <button type="submit" className="btn btn-primary full-width auth-submit" disabled={requestBusy || !API || (TURNSTILE_REQUIRED && !requestCaptchaToken)}>{requestBusy ? "Submitting…" : "Submit access request"}<ArrowRight size={17} aria-hidden="true" /></button>
                  <p className="form-hint">We'll only use these details to review your beta request. Please don't include sensitive personal information.</p>
                </form>
              )}
            </div>
          ) : authMode === "supabase" ? (
            <SupabaseEmailAuthPanel
              key={mode}
              initialMode={mode}
              registrationMode={registrationMode}
              onBack={() => setScreen("welcome")}
              onRequestAccess={openAccessRequest}
              onProviderAuthenticated={onProviderAuthenticated}
              authConfigured={supabaseAuthConfigured}
            />
          ) : (
            <div className="onboarding-account">
              <button
                className="onboarding-back"
                type="button"
                onClick={() => setScreen("welcome")}
                aria-label="Back to welcome"
              >
                <ArrowLeft size={17} /> Back
              </button>
              <div className="auth-form-heading">
                <span className="auth-kicker">
                  {mode === "login" ? "WELCOME BACK" : "STEP 1 · YOUR ACCOUNT"}
                </span>
                <h2>
                  {mode === "login"
                    ? "Pick up where you left off."
                    : "Let's make this yours."}
                </h2>
                <p className="muted">
                  {mode === "login"
                    ? "Sign in to return to your study space."
                    : registrationMode !== "open"
                      ? "AcadBud Beta is invite-only. Enter the invitation token you received to create your account."
                      : "Create your account and choose your class during setup."}
                </p>
              </div>
              <form
                className="auth-form auth-form-studia"
                onSubmit={(e) => onSubmit(e, mode)}
              >
                {error && (
                  <div className="alert alert-error" role="alert">
                    {error}
                  </div>
                )}
                <label className="field-label">
                  Email address
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    required
                  />
                </label>
                <label className="field-label">
                  Password
                  <div className="password-wrap">
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      minLength={mode === "register" ? 8 : undefined}
                      autoComplete={
                        mode === "login" ? "current-password" : "new-password"
                      }
                      placeholder={
                        mode === "register"
                          ? "At least 8 characters"
                          : "Your password"
                      }
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="auth-password-toggle"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </label>
                {mode === "register" && (
                  <>
                    <label className="field-label">
                      Class invitation{" "}
                      <span className="optional-label">{registrationMode !== "open" ? "Required" : "Optional"}</span>
                      <input
                        name="invitation_token"
                        autoComplete="off"
                        placeholder="Paste the token from your college admin"
                        required={registrationMode !== "open"}
                      />
                    </label>
                    <p className="form-hint">
                      Your invitation securely connects your account to the
                      correct college and class. {registrationMode !== "open"
                        ? "An invitation is required while beta registration is restricted."
                        : "Without an invitation, you can select your class during setup."}
                    </p>
                  </>
                )}
                <button
                  type="submit"
                  className="btn btn-primary full-width auth-submit"
                  disabled={busy}
                >
                  <span>
                    {busy
                      ? "Please wait…"
                      : mode === "login"
                        ? "Sign in"
                        : "Create account"}
                  </span>
                  {!busy && <ArrowRight size={17} aria-hidden="true" />}
                </button>
              </form>
              <p className="auth-switch">
                {mode === "login"
                  ? "New to AcadBud?"
                  : "Already have an account?"}{" "}
                <button
                  type="button"
                  onClick={() =>
                    openAccount(mode === "login" ? "register" : "login")
                  }
                >
                  {mode === "login" ? "Create an account" : "Sign in"}
                </button>
              </p>
              <p className="auth-privacy-note">
                {registrationMode !== "open"
                  ? "Don't have an invitation? Go back and request beta access."
                  : "Public registration is enabled. Class-only features still require the appropriate membership."}
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
