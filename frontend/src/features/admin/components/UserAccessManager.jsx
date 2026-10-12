import Select from "@/components/ui/Select.jsx";
import { useState, useEffect, useCallback, useRef } from "react";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/shared/Primitives.jsx";

const PAGE_SIZE = 25;
const hasSearchableQuery = (value) =>
  value.trim().length >= 2 || /^\d+$/.test(value.trim());

export function UserAccessManager({
  adminApi,
  colleges,
  cohorts,
  subjects,
  currentUserId,
}) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const requestId = useRef(0);
  const loadUsers = useCallback(
    async (searchText, pageIndex = 0) => {
      const currentRequest = ++requestId.current;
      setLoading(true);
      setError("");
      try {
        const result = await adminApi.listUsers(
          searchText,
          PAGE_SIZE,
          pageIndex * PAGE_SIZE,
        );
        if (currentRequest !== requestId.current) return;
        setUsers(result.items || []);
        setTotal(result.total || 0);
      } catch (e) {
        if (currentRequest === requestId.current) setError(e.message);
      } finally {
        if (currentRequest === requestId.current) setLoading(false);
      }
    },
    [adminApi],
  );
  useEffect(() => {
    const normalizedQuery = query.trim();
    if (!hasSearchableQuery(normalizedQuery)) {
      requestId.current += 1;
      return undefined;
    }
    const timer = window.setTimeout(() => loadUsers(normalizedQuery, page), 320);
    return () => {
      window.clearTimeout(timer);
      requestId.current += 1;
    };
  }, [loadUsers, page, query]);
  async function runUserAction(userId, action) {
    setBusyId(userId);
    setError("");
    setMessage("");
    try {
      await action();
      await loadUsers(query.trim(), page);
      setMessage("User access updated.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  }
  async function saveMembership(e, target) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await runUserAction(target.id, () =>
      adminApi.saveUserMembership(target.id, {
        user_id: target.id,
        cohort_id: Number(form.get("cohort_id")),
        role: form.get("role"),
      }),
    );
  }
  async function addFacultyAssignment(e, target) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await runUserAction(target.id, () =>
      adminApi.createFacultyAssignment({
        user_id: target.id,
        cohort_id: Number(form.get("cohort_id")),
        subject_id: Number(form.get("subject_id")),
      }),
    );
  }
  async function deactivateMembership(target, membership) {
    await runUserAction(target.id, () =>
      adminApi.deleteMembership(membership.id),
    );
  }
  async function deactivateFaculty(target, assignment) {
    await runUserAction(target.id, () =>
      adminApi.deleteFacultyAssignment(assignment.id),
    );
  }
  async function togglePlatformAdmin(target) {
    await runUserAction(target.id, () =>
      adminApi.setPlatformAdmin(target.id, !target.is_platform_admin),
    );
  }
  return (
    <section className="panel settings-card">
      <div className="panel-header">
        <div>
          <h2>Registered users & access</h2>
          <p>
            Search for an account, then open it to manage memberships, faculty
            assignments, or admin access.
          </p>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}
      <div className="access-search-row">
        <label className="access-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              const value = e.target.value;
              setQuery(value);
              setPage(0);
              if (!hasSearchableQuery(value)) {
                requestId.current += 1;
                setUsers([]);
                setTotal(0);
                setLoading(false);
              }
            }}
            placeholder="Search by email or user ID…"
            aria-label="Search registered users"
          />
          {loading && <span className="access-search-status">Searching</span>}
        </label>
        <span className="access-result-count">
          {!hasSearchableQuery(query)
            ? "Enter 2+ letters or a user ID"
            : `${total} ${total === 1 ? "account" : "accounts"}`}
        </span>
      </div>
      <div className="admin-user-list">
        {users.map((target) => {
          const activeMembership = target.memberships.find((m) => m.is_active);
          const activeAssignments = target.faculty_assignments.filter(
            (a) => a.is_active,
          );
          return (
            <details className="admin-user-card" key={target.id}>
              <summary className="admin-user-summary">
                <span className="admin-user-avatar" aria-hidden="true">
                  {(target.email || "?").slice(0, 1).toUpperCase()}
                </span>
                <span className="admin-user-summary-copy">
                  <b>{target.email}</b>
                  <small>User #{target.id} · {target.college_name || "No college assigned"}</small>
                </span>
                <span className={`status-pill ${target.is_platform_admin ? "status-published" : ""}`}>
                  {target.is_platform_admin ? "Admin" : activeMembership?.role || (activeAssignments.length ? "Faculty" : "No membership")}
                </span>
                <span className="admin-user-expand" aria-hidden="true">⌄</span>
              </summary>
              <div className="admin-user-details">
              <div className="admin-user-heading">
                <div>
                  <b>{target.email}</b>
                  <small>
                    User #{target.id} ·{" "}
                    {target.college_name || "No college assigned"}
                  </small>
                </div>
                <div className="button-row">
                  <span
                    className={`status-pill ${target.is_platform_admin ? "status-published" : ""}`}
                  >
                    {target.is_platform_admin
                      ? "Platform admin"
                      : "Standard access"}
                  </span>
                  <button
                    className="text-button"
                    disabled={
                      busyId === target.id ||
                      (target.is_platform_admin && target.id === currentUserId)
                    }
                    title={
                      target.id === currentUserId && target.is_platform_admin
                        ? "You cannot revoke your own admin access"
                        : ""
                    }
                    onClick={() => togglePlatformAdmin(target)}
                  >
                    {target.is_platform_admin
                      ? target.id === currentUserId
                        ? "Current admin"
                        : "Revoke admin"
                      : "Grant admin"}
                  </button>
                </div>
              </div>
              <form
                className="admin-access-form"
                onSubmit={(e) => saveMembership(e, target)}
              >
                <label className="field-label">
                  Student / CR cohort
                  <Select
                    name="cohort_id"
                    required
                    defaultValue={activeMembership?.cohort_id || ""}
                  >
                    <option value="" disabled>
                      Select cohort
                    </option>
                    {cohorts
                      .filter(
                        (c) =>
                          c.college_id === target.college_id ||
                          target.college_id == null ||
                          activeMembership?.cohort_id === c.id,
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {colleges.find((x) => x.id === c.college_id)?.name ||
                            `College ${c.college_id}`}{" "}
                          · {c.branch} · {c.admission_year}
                        </option>
                      ))}
                  </Select>
                </label>
                <label className="field-label">
                  Membership role
                  <Select
                    name="role"
                    defaultValue={activeMembership?.role || "student"}
                  >
                    <option value="student">Student</option>
                    <option value="cr">Class representative</option>
                  </Select>
                </label>
                <button
                  className="btn btn-quiet"
                  disabled={busyId === target.id}
                >
                  Save membership
                </button>
                {activeMembership && (
                  <button
                    type="button"
                    className="text-button"
                    disabled={busyId === target.id}
                    onClick={() =>
                      deactivateMembership(target, activeMembership)
                    }
                  >
                    Deactivate membership
                  </button>
                )}
              </form>
              <div className="admin-assignment-list">
                {activeAssignments.length ? (
                  activeAssignments.map((a) => (
                    <div className="settings-row" key={a.id}>
                      <span>
                        <b>
                          {a.subject_code} · {a.subject_name}
                        </b>
                        <small>
                          {a.college_name} · {a.branch} · {a.admission_year}
                        </small>
                      </span>
                      <button
                        className="text-button"
                        disabled={busyId === target.id}
                        onClick={() => deactivateFaculty(target, a)}
                      >
                        Remove assignment
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="muted">
                    No active faculty subject assignments.
                  </p>
                )}
              </div>
              <form
                className="admin-access-form"
                onSubmit={(e) => addFacultyAssignment(e, target)}
              >
                <label className="field-label">
                  Faculty cohort
                  <Select name="cohort_id" required defaultValue="">
                    <option value="" disabled>
                      Select cohort
                    </option>
                    {cohorts
                      .filter(
                        (c) =>
                          c.college_id === target.college_id ||
                          target.college_id == null,
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {colleges.find((x) => x.id === c.college_id)?.name ||
                            `College ${c.college_id}`}{" "}
                          · {c.branch} · {c.admission_year}
                        </option>
                      ))}
                  </Select>
                </label>
                <label className="field-label">
                  Assigned subject
                  <Select name="subject_id" required defaultValue="">
                    <option value="" disabled>
                      Select subject
                    </option>
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} · {sub.name}
                      </option>
                    ))}
                  </Select>
                </label>
                <button
                  className="btn btn-quiet"
                  disabled={busyId === target.id}
                >
                  Add faculty assignment
                </button>
              </form>
              </div>
            </details>
          );
        })}
        {!loading && users.length === 0 && hasSearchableQuery(query) && (
          <EmptyState
            title="No registered users found"
            text="Try a different email fragment or user ID."
          />
        )}
        {!loading && !hasSearchableQuery(query) && (
          <EmptyState
            title="Search for an account"
            text="Enter at least two characters to find a user. Results are shown 25 at a time."
          />
        )}
      </div>
      {total > PAGE_SIZE && (
        <div className="access-pagination" aria-label="User search pages">
          <span>Page {page + 1} of {Math.ceil(total / PAGE_SIZE)}</span>
          <div>
            <button className="btn btn-quiet" type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0 || loading}>Previous</button>
            <button className="btn btn-quiet" type="button" onClick={() => setPage((current) => Math.min(Math.ceil(total / PAGE_SIZE) - 1, current + 1))} disabled={page >= Math.ceil(total / PAGE_SIZE) - 1 || loading}>Next</button>
          </div>
        </div>
      )}
    </section>
  );
}
