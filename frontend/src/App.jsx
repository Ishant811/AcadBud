import "./styles/app.css";
import "./styles/tokens.css";
import { API } from "./lib/config.js";
import { useWorkspaceController } from "./app/useWorkspaceController.js";
import FreshAppShell from "./components/layout/FreshAppShell.jsx";
import FreshAuthScreen from "./features/fresh/FreshAuthScreen.jsx";
import FreshStudentOnboarding from "./features/fresh/FreshStudentOnboarding.jsx";
import { FRONTEND_AUTH_MODE, SUPABASE_AUTH_CONFIGURED } from "./lib/auth/config.js";
import { clearSignupJourneyPending, hasPendingSignupJourney } from "./lib/auth/signupJourney.js";
import { GraduationCap, ShieldCheck } from "lucide-react";
import { useEffect } from "react";

export default function App() {
  const workspace = useWorkspaceController();
  const signupJourneyPending = hasPendingSignupJourney();
  const isStaff = Boolean(workspace.context?.is_platform_admin) || (workspace.context?.faculty_assignments || []).length > 0;
  const alreadyHasMembership = (workspace.context?.classes || []).length > 0;
  const setupRequired = workspace.context && !isStaff && !alreadyHasMembership && !workspace.context.student_selection?.setup_complete;

  useEffect(() => {
    // Invitation-provisioned members already have an authoritative class context;
    // don't force them through self-service setup or leave a stale signup marker.
    if (workspace.token && workspace.user && (isStaff || (alreadyHasMembership && !setupRequired))) {
      clearSignupJourneyPending();
    }
  }, [workspace.token, workspace.user, isStaff, alreadyHasMembership, setupRequired]);

  if (!API)
    return (
      <main className="fresh-config-error">
        <section className="fresh-config-error-panel">
          <a className="fresh-entry-brand" href="/" aria-label="AcadBud"><span className="fresh-entry-mark"><GraduationCap size={21} /></span><span>acadbud<span>.</span></span></a>
          <span className="fresh-overline">CONFIGURATION REQUIRED</span>
          <h1>One connection<br /><em>still needs setting up.</em></h1>
          <p>The frontend has no <code>VITE_API_URL</code> configured. Set it to the HTTPS origin of the FastAPI backend in your frontend hosting environment, then redeploy.</p>
          <div className="fresh-config-security-note"><ShieldCheck size={17} /><span>Keep database credentials, API secrets and Supabase service-role keys out of Vite variables.</span></div>
        </section>
      </main>
    );
  if (workspace.token && !workspace.user && workspace.sessionRestoring)
    return (
      <main className="fresh-session-restoring" role="status" aria-live="polite" aria-busy="true">
        <div className="fresh-session-mark"><GraduationCap size={24} /></div>
        <span className="fresh-overline">STUDY NOOK / ACADBUD</span>
        <h1>Opening your study space<span>.</span></h1>
        <p>Checking your session and restoring your academic context.</p>
        <span className="fresh-session-loader" aria-hidden="true" />
      </main>
    );
  if (!workspace.token || !workspace.user)
    return (
      <FreshAuthScreen
        busy={workspace.busy}
        error={workspace.error}
        onSubmit={workspace.authSubmit}
        authMode={FRONTEND_AUTH_MODE}
        supabaseAuthConfigured={SUPABASE_AUTH_CONFIGURED}
        onProviderAuthenticated={workspace.completeSupabaseAuth}
      />
    );
  if (workspace.onboardingOpen || setupRequired)
    return (
      <FreshStudentOnboarding
        onboardingApi={workspace.onboardingApi}
        context={workspace.context}
        signupJourney={signupJourneyPending && FRONTEND_AUTH_MODE === "supabase"}
        newSignup={signupJourneyPending}
        onComplete={async () => {
          await workspace.refreshContext();
          workspace.setOnboardingOpen(false);
          clearSignupJourneyPending();
        }}
      />
    );
  return <FreshAppShell workspace={workspace} />;
}
