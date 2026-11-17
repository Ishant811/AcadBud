import {
  composeStudyRequest,
  snapshotStudyContext,
} from "../lib/studyCompanionContext.js";
import { writeSessionValue } from "../lib/sessionStorage.js";
import { markSignupJourneyPending } from "../lib/auth/signupJourney.js";
import { confirmAction } from "../lib/confirmAction.js";
export function createWorkspaceActions(dependencies) {
  const {
    aiContent,
    aiTask,
    aiContext,
    workspaceApi,
    authApi,
    bookmarks,
    consent,
    context,
    preferences,
    loadAnnouncements,
    loadBookmarks,
    loadDeadlines,
    loadImports,
    loadNotifications,
    loadPendingProposals,
    loadPlan,
    loadProgress,
    setAiResult,
    setAiResultContext,
    setBusy,
    setConsent,
    setError,
    setNotice,
    setNoticeAction,
    setToken,
  } = dependencies;

  async function authSubmit(e, mode) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    try {
      const result = await authApi.submit(mode, {
        email: data.get("email"),
        ...(mode === "register" && data.get("full_name")
          ? { full_name: data.get("full_name").trim() }
          : {}),
        password: data.get("password"),
        ...(mode === "register" && data.get("invitation_token")
          ? { invitation_token: data.get("invitation_token").trim() }
          : {}),
        ...(mode === "register" && data.get("captcha_token")
          ? { captcha_token: data.get("captcha_token").trim() }
          : {}),
      });
      if (mode === "register") markSignupJourneyPending();
      const savedForRestore = writeSessionValue(
        "acadbud_token",
        result.access_token,
      );
      setToken(result.access_token);
      const signedInMessage =
        mode === "register"
          ? data.get("invitation_token")
            ? "Account created and invitation redeemed."
            : "Account created. College/class assignment is still pending."
          : "Welcome back.";
      setNotice(
        savedForRestore
          ? signedInMessage
          : `${signedInMessage} This tab is signed in, but browser storage prevented session restoration; refreshing may require signing in again.`,
      );
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  }

  function flash(message) {
    setNotice(message);
  }

  async function runAction(action, success) {
    setError("");
    setBusy(true);
    try {
      await action();
      if (success) flash(success);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addDeadline(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    return await runAction(async () => {
      await workspaceApi.deadlines.add({
        title: form.get("title"),
        type: form.get("type"),
        due_date: form.get("due_date"),
        subject_id: form.get("subject_id")
          ? Number(form.get("subject_id"))
          : null,
        notes: form.get("notes") || null,
      });
      formEl.reset();
      await loadDeadlines();
    }, "Deadline added.");
  }

  async function proposeOfficialDeadline(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    return await runAction(async () => {
      await workspaceApi.deadlines.propose({
        cohort_id: Number(form.get("cohort_id")),
        type: form.get("type"),
        title: form.get("title"),
        subject_id: form.get("subject_id")
          ? Number(form.get("subject_id"))
          : null,
        due_date: form.get("due_date"),
        notes: form.get("notes") || null,
      });
      formEl.reset();
      await loadDeadlines();
    }, "Deadline proposal sent to faculty for approval.");
  }

  async function createClassDeadline(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    return await runAction(async () => {
      await workspaceApi.deadlines.createClass({
        cohort_id: Number(form.get("cohort_id")),
        type: form.get("type"),
        title: form.get("title"),
        subject_id: form.get("subject_id")
          ? Number(form.get("subject_id"))
          : null,
        due_date: form.get("due_date"),
        notes: form.get("notes") || null,
      });
      formEl.reset();
      await loadDeadlines();
      await loadNotifications();
    }, "Official class deadline published to the cohort.");
  }

  async function decideDeadlineProposal(proposal, decision) {
    await runAction(
      async () => {
        await workspaceApi.deadlines.decideProposal(proposal.id, {
          decision,
          note: null,
        });
        await loadPendingProposals();
        await loadDeadlines();
      },
      decision === "approved"
        ? "Deadline approved and published to the class."
        : "Deadline proposal rejected.",
    );
  }

  async function publishAnnouncement(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    return await runAction(async () => {
      const cohortId = Number(form.get("cohort_id"));
      const target = [
        ...(context?.classes || []),
        ...(context?.faculty_assignments || []),
      ].find((item) => Number(item.cohort_id) === cohortId);
      await workspaceApi.announcements.publish({
        ...(context?.is_platform_admin && target?.college_id
          ? { college_id: target.college_id }
          : {}),
        audience_scope: "cohort",
        cohort_id: cohortId,
        title: form.get("title"),
        body: form.get("body"),
      });
      formEl.reset();
      await loadAnnouncements();
      await loadNotifications();
    }, "Class announcement published.");
  }

  async function toggleDeadline(item) {
    await runAction(async () => {
      if (item.source === "class" || item.cohort_id) {
        await workspaceApi.deadlines.setClassDone(item.id, !item.done);
      } else {
        await workspaceApi.deadlines.setPersonalDone(item.id, !item.done);
      }
      await loadDeadlines();
    });
  }

  async function addStudyItem(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    return await runAction(async () => {
      await workspaceApi.studyPlan.add({
        title: form.get("title"),
        scheduled_for: form.get("scheduled_for"),
        priority: Number(form.get("priority")),
        topic_id: form.get("topic_id") ? Number(form.get("topic_id")) : null,
        notes: form.get("notes") || null,
      });
      formEl.reset();
      await loadPlan();
    }, "Study task added.");
  }

  async function deleteStudyItem(item) {
    const title = item?.title || "this study task";
    if (
      !(await confirmAction(
        `Delete "${title}" permanently? This cannot be undone.`,
        { title: "Delete study session", confirmLabel: "Delete session" },
      ))
    )
      return;
    await runAction(async () => {
      await workspaceApi.studyPlan.remove(item.id);
      await loadPlan();
    }, "Study task deleted.");
  }

  async function generatePlan(options = {}) {
    const start = new Date();
    const end = options.endDate
      ? new Date(`${options.endDate}T12:00:00`)
      : new Date(start);
    if (!options.endDate) end.setDate(end.getDate() + 6);
    const localDate = (date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return await runAction(async () => {
      const result = await workspaceApi.studyPlan.generate({
        start_date: localDate(start),
        end_date: localDate(end),
        items_per_day:
          options.itemsPerDay ?? preferences?.study_items_per_day ?? 2,
        ...(options.subjectIds?.length
          ? { subject_ids: options.subjectIds }
          : {}),
      });
      await loadPlan();
      flash(`${result.created_count} study tasks generated. ${result.note}`);
    });
  }

  async function askAI(e) {
    e.preventDefault();
    setAiResult(null);
    setAiResultContext?.(null);
    let content;
    try {
      content = composeStudyRequest(aiContext, aiContent);
    } catch (error) {
      setError(error.message || "The study request could not be prepared.");
      return false;
    }
    const selection = context?.student_selection;
    const level = [
      selection?.branch,
      selection?.semester ? `semester ${selection.semester}` : "",
    ]
      .filter(Boolean)
      .join(", ");
    return await runAction(async () => {
      const result = await workspaceApi.ai.runTask({
        task: aiTask,
        content,
        ...(level ? { level } : {}),
      });
      setAiResult(result);
      setAiResultContext?.(snapshotStudyContext(aiContext));
    }, "AI response ready.");
  }

  async function uploadPDF(e) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const file = formEl.elements.file.files?.[0];
    if (!file) {
      setError("Choose a PDF first.");
      return;
    }
    const body = new FormData();
    body.append("file", file);
    body.append("consent_to_ai_processing", String(consent));
    await runAction(async () => {
      await workspaceApi.imports.upload(body);
      await loadImports();
      formEl.reset();
      setConsent(false);
    }, "PDF queued for processing.");
  }

  async function toggleProgress(topic, done) {
    await runAction(
      async () => {
        await workspaceApi.progress.setTopicDone(topic.id, done);
        await loadProgress();
      },
      done ? "Topic marked complete." : "Topic marked as not complete.",
    );
  }

  async function toggleBookmark(question) {
    const existing = bookmarks.find(
      (b) => String(b.question_id) === String(question.id),
    );
    if (existing) return removeBookmark(existing);
    return await runAction(
      async () => {
        await workspaceApi.bookmarks.add(question.id);
        await loadBookmarks();
      },
      "Saved to your revision queue.",
    );
  }

  async function removeBookmark(item) {
    const completed = await runAction(async () => {
      await workspaceApi.bookmarks.remove(item.id);
      await loadBookmarks();
    }, "Removed from your revision queue.");
    if (completed && item.question_id != null)
      setNoticeAction?.({
        label: "Undo",
        run: async () => {
          try {
            await workspaceApi.bookmarks.add(item.question_id);
          } catch (error) {
            if (error.status !== 409) throw error;
          }
          await loadBookmarks();
          flash("Saved to your revision queue.");
        },
      });
    return completed;
  }

  async function markRead(n) {
    return await runAction(async () => {
      await workspaceApi.notifications.markRead(n.id);
      await loadNotifications();
    });
  }

  return {
    authSubmit,
    runAction,
    addDeadline,
    proposeOfficialDeadline,
    createClassDeadline,
    decideDeadlineProposal,
    publishAnnouncement,
    toggleDeadline,
    addStudyItem,
    deleteStudyItem,
    generatePlan,
    askAI,
    uploadPDF,
    toggleProgress,
    toggleBookmark,
    removeBookmark,
    markRead,
  };
}
