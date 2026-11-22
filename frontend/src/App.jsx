import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import "./styles/app.css";
import "./styles/tokens.css";
import { API } from "./lib/config.js";
import { useWorkspaceController } from "./app/useWorkspaceController.js";
import WorkspaceShell from "./components/layout/WorkspaceShell.jsx";
import AuthScreen from "./features/auth/AuthScreen.jsx";
import StudentOnboarding from "./features/auth/StudentOnboarding.jsx";
import { FRONTEND_AUTH_MODE, SUPABASE_AUTH_CONFIGURED } from "./lib/auth/config.js";
import { clearSignupJourneyPending, hasPendingSignupJourney } from "./lib/auth/signupJourney.js";
import { ShieldCheck } from "lucide-react";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import LegalPage from "./features/legal/LegalPages.jsx";

export default function App() {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/terms" || path === "/privacy") return <LegalPage kind={path === "/terms" ? "terms" : "privacy"} />;
  return <AcadBudApplication />;
}

function AcadBudApplication() {
  const workspace = useWorkspaceController();
  const signupJourneyPending = hasPendingSignupJourney();
  const isStaff = Boolean(workspace.context?.is_platform_admin || workspace.context?.is_college_admin) || (workspace.context?.faculty_assignments || []).length > 0;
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
          <a className="fresh-entry-brand" href="/" aria-label="AcadBud"><span className="ab-monogram" aria-hidden="true">a</span><span>acadbud<span>.</span></span></a>
          <span className="fresh-overline">CONFIGURATION REQUIRED</span>
          <h1>Connect the academic workspace</h1>
          <p>The frontend has no <code>VITE_API_URL</code> configured. Set it to the HTTPS origin of the FastAPI backend in your frontend hosting environment, then redeploy.</p>
          <div className="fresh-config-security-note"><ShieldCheck size={17} /><span>Keep database credentials, API secrets and Supabase service-role keys out of Vite variables.</span></div>
        </section>
      </main>
    );
  if (workspace.token && !workspace.user && workspace.sessionRestoring)
    return (
      <main className="ab-session-restoring"><div className="ab-session-identity"><span className="ab-monogram">a</span><strong>AcadBud</strong></div><WorkspaceLoading label="Restoring your study workspace" /><p>Checking your session and academic context.</p></main>
    );
  if (!workspace.token || !workspace.user)
    return (
      <AuthScreen
        busy={workspace.busy}
        notice={workspace.notice}
        error={workspace.error}
        onSubmit={workspace.authSubmit}
        authMode={FRONTEND_AUTH_MODE}
        supabaseAuthConfigured={SUPABASE_AUTH_CONFIGURED}
        onProviderAuthenticated={workspace.completeSupabaseAuth}
        onLegacySignIn={workspace.signInExistingAccount}
      />
    );
  if (workspace.preferencesLoading)
    return <main className="ab-session-restoring"><WorkspaceLoading variant="form" label="Loading your workspace preferences" /></main>;
  if (workspace.onboardingOpen || setupRequired)
    return (
      <StudentOnboarding
        onboardingApi={workspace.onboardingApi}
        preferences={workspace.preferences}
        savePreferences={workspace.savePreferences}
        preferencesError={workspace.preferencesError}
        retryPreferences={workspace.retryPreferences}
        onSignOut={workspace.logout}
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
  return <WorkspaceShell workspace={workspace} />;
}
