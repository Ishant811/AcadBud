/** Complete a verified recovery without leaving old AcadBud sessions active.
 * Backend adapters are injected so credentials never enter persistent UI state.
 */
export async function completePasswordRecovery({ auth, password, bootstrap, revokeAll }) {
  const accessToken = await auth.getAccessToken();
  if (!accessToken) throw new Error("Your recovery session expired. Request a new recovery email.");
  await auth.updatePassword({ password, accessToken });
  let applicationRevoked = false;
  let providerRevoked = false;
  try {
    await bootstrap(accessToken);
    await revokeAll(accessToken);
    applicationRevoked = true;
  } catch { /* A changed provider password must not be reported as unchanged. */ }
  try {
    await auth.signOut({ scope: "global" });
    providerRevoked = true;
  } catch { auth.clearSession(); }
  return { applicationRevoked, providerRevoked };
}
