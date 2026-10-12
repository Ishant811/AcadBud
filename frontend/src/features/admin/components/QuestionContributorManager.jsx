import { useState, useEffect, useCallback } from "react";

export function QuestionContributorManager({ adminApi }) {
  const [contributors, setContributors] = useState([]);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const reload = useCallback(
    async () => setContributors(await adminApi.listQuestionContributors()),
    [adminApi],
  );
  useEffect(() => {
    let active = true;
    adminApi
      .listQuestionContributors()
      .then((rows) => {
        if (active) setContributors(rows);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [adminApi]);
  async function grant(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adminApi.addQuestionContributor(email.trim());
      setEmail("");
      await reload();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  }
  async function revoke(row) {
    setBusy(true);
    setError("");
    try {
      await adminApi.removeQuestionContributor(row.user_id);
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="settings-card">
      <h3>Question-bank contributors</h3>
      <p className="muted">
        Grant question authoring access to registered group members.
        Contributors can create, edit and delete questions; platform admins
        retain control over access.
      </p>
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      <form className="admin-invite-form" onSubmit={grant}>
        <label className="field-label">
          Registered member email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@example.com"
            required
          />
        </label>
        <button className="btn btn-quiet" disabled={busy}>
          {busy ? "Saving…" : "Grant access"}
        </button>
      </form>
      <div className="invite-list">
        {contributors.length ? (
          contributors.map((row) => (
            <div className="settings-row" key={row.user_id}>
              <span>
                <b>{row.email}</b>
                <small>
                  {row.is_active
                    ? "Question authoring enabled"
                    : "Access revoked"}
                </small>
              </span>
              {row.is_active && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => revoke(row)}
                >
                  Revoke
                </button>
              )}
            </div>
          ))
        ) : (
          <p className="muted">No contributors added yet.</p>
        )}
      </div>
    </section>
  );
}
