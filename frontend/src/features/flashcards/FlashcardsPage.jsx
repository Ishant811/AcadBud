import {
  WorkspaceHeading,
  WorkspaceLoading,
  EmptyState,
  StatusNotice,
} from "@/components/ui/WorkspacePrimitives.jsx";
import {
  BookOpen,
  Check,
  Eye,
  Layers3,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

function flattenTopics(syllabus) {
  return (syllabus?.units || []).flatMap((unit) =>
    (unit.topics || []).map((topic) => ({ ...topic, unit_title: unit.title })),
  );
}

function createRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

export default function FlashcardsPage({ workspace }) {
  const api = workspace.workspaceApi;
  const queryClient = useQueryClient();
  const topics = useMemo(
    () => flattenTopics(workspace.syllabus),
    [workspace.syllabus],
  );
  const [topicId, setTopicId] = useState("");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [editingCardId, setEditingCardId] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [pendingReview, setPendingReview] = useState(null);
  const reviewLock = useRef(false);

  const cardsQuery = useQuery({
    queryKey: ["flashcards", topicId || "all"],
    queryFn: () => api.flashcards.list(topicId || undefined),
  });
  const cards = cardsQuery.data?.items || [];
  const busy = cardsQuery.isLoading;
  const due = cards.filter((card) => new Date(card.due_at) <= new Date());
  const refreshCards = () =>
    queryClient.invalidateQueries({ queryKey: ["flashcards"] });

  async function saveCard(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const body = { front, back };
      if (editingCardId !== null) {
        await api.flashcards.update(editingCardId, body);
      } else {
        await api.flashcards.create({ topic_id: Number(topicId), ...body });
      }
      setFront("");
      setBack("");
      setEditingCardId(null);
      await refreshCards();
    } catch (e) {
      setError(e.message || "Card could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function editCard(card) {
    setEditingCardId(card.id);
    setFront(card.front);
    setBack(card.back);
    setError("");
  }

  function cancelEdit() {
    setEditingCardId(null);
    setFront("");
    setBack("");
    setError("");
  }

  async function rate(rating) {
    const card = due[0];
    if (!card || reviewLock.current) return;
    if (
      pendingReview &&
      (pendingReview.cardId !== card.id || pendingReview.rating !== rating)
    ) {
      setError(
        "Retry the same rating to confirm the previous review before rating another card.",
      );
      return;
    }

    const request = pendingReview || {
      cardId: card.id,
      rating,
      requestId: createRequestId(),
    };
    reviewLock.current = true;
    setReviewing(true);
    setPendingReview(request);
    setError("");
    try {
      await api.flashcards.review(card.id, rating, request.requestId);
      setPendingReview(null);
      setRevealed(false);
      await refreshCards();
    } catch (e) {
      setError(
        e.message ||
          "Review could not be saved. Retry the same rating to safely check its status.",
      );
    } finally {
      reviewLock.current = false;
      setReviewing(false);
    }
  }

  async function remove(id) {
    setError("");
    try {
      await api.flashcards.remove(id);
      await refreshCards();
    } catch (e) {
      setError(e.message || "Card could not be deleted.");
    }
  }

  return (
    <div className="fresh-workspace ab-card-studio">
      <WorkspaceHeading
        eyebrow="STUDY TOOLS / RECALL"
        title="Flashcards"
        description="Write a small prompt. Recall the answer. Repeat when it is due."
        actions={
          <span className="fresh-tag">
            {busy
              ? "Loading cards"
              : cardsQuery.error
                ? "Cards unavailable"
                : due.length + " due for review"}
          </span>
        }
      />
      {(error || cardsQuery.error) && (
        <StatusNotice
          tone="error"
          title="Flashcards need attention"
          action={
            <button type="button" onClick={() => void refreshCards()}>
              Retry cards
            </button>
          }
        >
          {error ||
            cardsQuery.error?.message ||
            "Flashcards could not be loaded."}
        </StatusNotice>
      )}
      <div className="ab-card-studio-layout">
        <section className="ab-recall-desk" aria-label="Review flashcards">
          <header>
            <span className="ab-eyebrow">REVIEW SESSION</span>
            <span>
              <Layers3 size={14} />{" "}
              {busy || cardsQuery.error
                ? "Not loaded"
                : due.length + " cards due"}
            </span>
          </header>
          {busy ? (
            <WorkspaceLoading variant="cards" label="Loading your flashcards" />
          ) : cardsQuery.error ? (
            <EmptyState
              icon={BookOpen}
              title="Review unavailable"
              body="Your cards could not be refreshed. Retry the request before reviewing."
            />
          ) : due.length ? (
            <article key={due[0].id} className="ab-recall-card">
              <div className="ab-recall-topic">
                <BookOpen size={15} />
                <span>
                  {due[0].subject_name} · {due[0].topic_name}
                </span>
              </div>
              <span className="ab-eyebrow">PROMPT</span>
              <h2>{due[0].front}</h2>
              {revealed ? (
                <div className="ab-recall-answer">
                  <span className="ab-eyebrow">ANSWER</span>
                  <p>{due[0].back}</p>
                </div>
              ) : (
                <button
                  type="button"
                  className="fresh-action fresh-action-solid"
                  disabled={reviewing}
                  onClick={() => setRevealed(true)}
                >
                  <Eye size={15} /> Reveal answer
                </button>
              )}
              {revealed && (
                <footer>
                  <span>How well did you recall it?</span>
                  <div>
                    <button
                      type="button"
                      className="fresh-action fresh-action-outline"
                      disabled={reviewing}
                      onClick={() => rate("again")}
                    >
                      <RotateCcw size={14} />
                      {reviewing ? "Saving…" : "Study again"}
                    </button>
                    <button
                      type="button"
                      className="fresh-action fresh-action-solid"
                      disabled={reviewing}
                      onClick={() => rate("got_it")}
                    >
                      <Check size={15} />
                      {reviewing ? "Saving…" : "Got it"}
                    </button>
                  </div>
                </footer>
              )}
            </article>
          ) : (
            <EmptyState
              icon={Layers3}
              title="No cards due right now"
              body="Create a card beside this review desk, or return when your next review is due."
            />
          )}
        </section>
        <section className="fresh-surface ab-card-composer">
          <div className="ab-panel-heading">
            <span className="ab-panel-number">
              <Plus size={16} />
            </span>
            <div>
              <h2>{editingCardId === null ? "Create a card" : "Edit card"}</h2>
              <p>One idea per card makes recall easier.</p>
            </div>
          </div>
          <form onSubmit={saveCard}>
            {editingCardId === null ? (
              <>
                <label className="fresh-field">
                  <span>Subject</span>
                  <WorkspaceSelect
                    aria-label="Subject"
                    value={workspace.selectedSubjectId || ""}
                    onChange={(event) => {
                      setTopicId("");
                      workspace.setSelectedSubjectId(event.target.value);
                    }}
                  >
                    <option value="">Choose a subject</option>
                    {(workspace.subjects || []).map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name}
                      </option>
                    ))}
                  </WorkspaceSelect>
                </label>
                <label className="fresh-field">
                  <span>Topic</span>
                  <WorkspaceSelect
                    aria-label="Topic"
                    required
                    value={topicId}
                    onChange={(event) => setTopicId(event.target.value)}
                  >
                    <option value="">Choose a topic</option>
                    {topics.map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        {topic.name} · {topic.unit_title}
                      </option>
                    ))}
                  </WorkspaceSelect>
                </label>
              </>
            ) : (
              <p className="fresh-data-note">
                Topic:{" "}
                {cards.find((card) => card.id === editingCardId)?.topic_name ||
                  "Current topic"}
              </p>
            )}
            <label className="fresh-field">
              <span>Prompt</span>
              <textarea
                required
                maxLength={2000}
                rows={3}
                value={front}
                onChange={(event) => setFront(event.target.value)}
                placeholder="Ask one clear question"
              />
            </label>
            <label className="fresh-field">
              <span>Answer</span>
              <textarea
                required
                maxLength={8000}
                rows={4}
                value={back}
                onChange={(event) => setBack(event.target.value)}
                placeholder="Write the answer you want to remember"
              />
            </label>
            <div className="fresh-form-actions">
              <button
                type="submit"
                className="fresh-action fresh-action-solid"
                disabled={
                  busy || saving || (editingCardId === null && !topicId)
                }
              >
                <Check size={15} />
                {saving
                  ? "Saving…"
                  : editingCardId === null
                    ? "Save card"
                    : "Save changes"}
              </button>
              {editingCardId !== null && (
                <button
                  type="button"
                  className="fresh-action fresh-action-outline"
                  disabled={saving}
                  onClick={cancelEdit}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
      <section className="fresh-surface ab-card-library">
        <div className="ab-panel-heading">
          <div>
            <span className="ab-eyebrow">YOUR COLLECTION</span>
            <h2>Saved flashcards</h2>
            <p>Open a card to view its answer or edit the content.</p>
          </div>
          <span className="fresh-tag">
            {busy || cardsQuery.error ? "Not loaded" : cards.length + " cards"}
          </span>
        </div>
        {busy ? (
          <WorkspaceLoading compact label="Loading your card library" />
        ) : cardsQuery.error ? (
          <EmptyState
            title="Library unavailable"
            body="Retry the request to load your cards."
          />
        ) : cards.length ? (
          <div className="ab-card-library-list">
            {cards.map((card) => (
              <details key={card.id}>
                <summary>
                  <span>
                    <b>{card.front}</b>
                    <small>
                      {card.subject_name} · {card.topic_name}
                    </small>
                  </span>
                </summary>
                <p>{card.back}</p>
                <div className="fresh-button-group">
                  <button
                    type="button"
                    className="fresh-action fresh-action-outline"
                    disabled={saving || reviewing}
                    onClick={() => editCard(card)}
                  >
                    <Pencil size={14} /> Edit card
                  </button>
                  <button
                    type="button"
                    className="fresh-action fresh-action-danger"
                    disabled={saving || reviewing}
                    onClick={() => remove(card.id)}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Layers3}
            title="Your card library starts here"
            body="Create a card to begin your personal revision collection."
          />
        )}
      </section>
    </div>
  );
}
