export function createAuthApi(api) {
  return {
    submit: (mode, body) =>
      api(`/auth/${mode}`, { method: "POST", body: JSON.stringify(body) }),
    currentUser: () => api("/auth/me"),
    bootstrapSupabaseIdentity: (accessToken, legacyPassword, invitationToken) =>
      api("/auth/supabase/bootstrap", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          ...(legacyPassword ? { legacy_password: legacyPassword } : {}),
          ...(invitationToken ? { invitation_token: invitationToken } : {}),
        }),
      }),
  };
}
