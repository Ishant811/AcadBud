import "./styles/app.css";
import "./styles/tokens.css";
import { API } from "./lib/config.js";
import { useWorkspaceController } from "./app/useWorkspaceController.js";
import AppShell from "./components/layout/AppShell.jsx";
import { AuthScreen } from "./features/auth/AuthScreen.jsx";
import { StudentOnboarding } from "./features/auth/StudentOnboarding.jsx";
import { FRONTEND_AUTH_MODE, SUPABASE_AUTH_CONFIGURED } from "./lib/auth/config.js";

export default function App() {
  const workspace = useWorkspaceController();
  if (!API)
    return (
      <div className="config-error-screen">
        <div className="panel config-error-card">
          <span className="logo-mark">A</span>
          <h1>AcadBud needs its API URL</h1>
          <p>
            The production frontend has no <code>VITE_API_URL</code> configured.
            Set it in Vercel to the HTTPS origin of your AWS FastAPI backend,
            then redeploy the frontend.
          </p>
          <p className="form-hint">
            Do not place database credentials or API secrets in Vite variables.
          </p>
        </div>
      </div>
    );
  if (!workspace.token || !workspace.user)
    return (
      <AuthScreen
        busy={workspace.busy}
        error={workspace.error}
        onSubmit={workspace.authSubmit}
        authMode={FRONTEND_AUTH_MODE}
        supabaseAuthConfigured={SUPABASE_AUTH_CONFIGURED}
        onProviderAuthenticated={workspace.completeSupabaseAuth}
      />
    );
  const isStaff =
    Boolean(workspace.context?.is_platform_admin) ||
    (workspace.context?.faculty_assignments || []).length > 0;
  const alreadyHasMembership = (workspace.context?.classes || []).length > 0;
  const setupRequired =
    workspace.context &&
    !isStaff &&
    !alreadyHasMembership &&
    !workspace.context.student_selection?.setup_complete;
  if (workspace.onboardingOpen || setupRequired)
    return (
      <StudentOnboarding
        onboardingApi={workspace.onboardingApi}
        context={workspace.context}
        onComplete={async () => {
          await workspace.refreshContext();
          workspace.setOnboardingOpen(false);
        }}
      />
    );
  return <AppShell workspace={workspace} />;
}
