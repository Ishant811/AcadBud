import { useState } from "react";
import { EmptyState } from "@/components/shared/Primitives.jsx";

function topicCount(syllabus) {
  return (syllabus?.units || []).reduce(
    (sum, unit) => sum + (unit.topics?.length || 0),
    0,
  );
}

export function SubjectsPage({
  subjects,
  selectedSubjectId,
  setSelectedSubjectId,
  syllabus,
  frequency,
  progress,
  isLoading = false,
  onToggleProgress,
  onOpenPapers,
}) {
  const [subjectQuery, setSubjectQuery] = useState("");
  const [showAllSubjects, setShowAllSubjects] = useState(false);
  const [topicQuery, setTopicQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [selectedUnitId, setSelectedUnitId] = useState(null);
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const selected =
    subjects.find((s) => String(s.id) === String(selectedSubjectId)) ||
    syllabus;
  const doneTopicIds = new Set(
    progress.filter((item) => item.done).map((item) => String(item.topic_id)),
  );
  const allTopics = (syllabus?.units || []).flatMap(
    (unit) => unit.topics || [],
  );
  const completedCount = allTopics.filter((topic) =>
    doneTopicIds.has(String(topic.id)),
  ).length;
  const normalizedQuery = topicQuery.trim().toLocaleLowerCase();
  const normalizedSubjectQuery = subjectQuery.trim().toLocaleLowerCase();
  const visibleSubjects = subjects.filter((subject) =>
    `${subject.code || ""} ${subject.name || ""} ${subject.type || ""}`
      .toLocaleLowerCase()
      .includes(normalizedSubjectQuery),
  );
  const displayedSubjects = showAllSubjects ? visibleSubjects : visibleSubjects.slice(0, 3);
  const visibleUnits = (syllabus?.units || [])
    .map((unit) => {
      const topics = (unit.topics || []).filter((topic) => {
        const done = doneTopicIds.has(String(topic.id));
        const matchesQuery =
          !normalizedQuery ||
          `${topic.name} ${topic.code || ""}`
            .toLocaleLowerCase()
            .includes(normalizedQuery);
        const matchesFilter =
          topicFilter === "all" || (topicFilter === "completed" ? done : !done);
        return matchesQuery && matchesFilter;
      });
      return { ...unit, visibleTopics: topics };
    })
    .filter((unit) => unit.visibleTopics.length > 0);
  const topicFilters = [
    { id: "all", label: `All (${allTopics.length})` },
    { id: "remaining", label: `To do (${allTopics.length - completedCount})` },
    { id: "completed", label: `Done (${completedCount})` },
  ];
  const subjectPercent = allTopics.length
    ? Math.round((completedCount / allTopics.length) * 100)
    : 0;
  const selectedUnit = (syllabus?.units || []).find((unit) => String(unit.id) === String(selectedUnitId));
  const selectedTopic = selectedUnit?.topics?.find((topic) => String(topic.id) === String(selectedTopicId));
  const selectedTopicFrequency = selectedTopic
    ? frequency?.topics?.find((item) => String(item.topic_id) === String(selectedTopic.id))
    : null;
  return (
    <div className="page-stack syllabus-page nook-page-rebuild" data-workspace="syllabus">
      <div className="syllabus-page-heading">
        <div>
          <p>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h2>Your semester, topic by topic.</h2>
          <p>
            Explore your syllabus, track what you’ve covered, and jump into related past questions.
          </p>
        </div>
        <span className="syllabus-subject-count">{subjects.length} subjects <span>·</span> syllabus and progress</span>
      </div>
      <div className="subject-page-grid">
        <section className="subject-list-panel panel" aria-labelledby="subject-chooser-title">
          <div className="subject-list-heading">
            <div>
              <h2 id="subject-chooser-title">Your subjects</h2>
              <p>Choose a course to explore.</p>
            </div>
            <span>{visibleSubjects.length}</span>
          </div>
          <label className="syllabus-mobile-subject-picker">
            <span>Current subject</span>
            <select
              aria-label="Choose subject"
              value={selectedSubjectId || ""}
              onChange={(event) => {
                const nextId = event.target.value;
                if (String(nextId) === String(selectedSubjectId)) return;
                setSelectedSubjectId(String(nextId));
                setTopicQuery("");
                setTopicFilter("all");
                setSelectedUnitId(null);
                setSelectedTopicId(null);
              }}
            >
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.code ? `${subject.code} · ` : ""}{subject.name}
                </option>
              ))}
            </select>
          </label>
          <label className="syllabus-subject-search">
            <input
              type="search"
              aria-label="Search subjects"
              value={subjectQuery}
              onChange={(event) => setSubjectQuery(event.target.value)}
              placeholder="Find a subject…"
            />
          </label>
          {visibleSubjects.length ? (
            <>
            <div className="subject-list-items" role="group" aria-label="Available subjects">
            {displayedSubjects.map((s, i) => {
              const isSelected = String(s.id) === String(selectedSubjectId);
              return (
                <button
                  type="button"
                  key={s.id}
                  className={`subject-list-item ${isSelected ? "selected" : ""}`}
                  onClick={() => {
                    if (isSelected) return;
                    setSelectedSubjectId(String(s.id));
                    setTopicQuery("");
                    setTopicFilter("all");
                    setSelectedUnitId(null);
                    setSelectedTopicId(null);
                  }}
                  aria-pressed={isSelected}
                >
                  <span
                    className={`subject-symbol small-symbol subject-color-${i % 4}`}
                  >
                    {["∑", "⌁", "⌘", "◈"][i % 4]}
                  </span>
                  <span className="subject-list-copy">
                    <small>{s.code}</small>
                    <b>{s.name}</b>
                    <span>{isSelected ? "Currently viewing" : "Open syllabus"}</span>
                  </span>
                  <span className="subject-choice-indicator" aria-hidden="true">
                    {isSelected ? "✓" : "›"}
                  </span>
                </button>
              );
            })}
            </div>
            {visibleSubjects.length > 3 && (
              <button
                type="button"
                className="subject-list-more"
                onClick={() => setShowAllSubjects((value) => !value)}
              >
                {showAllSubjects ? "Show fewer" : `Show all ${visibleSubjects.length} subjects`}
              </button>
            )}
            </>
          ) : (
            <EmptyState
              title={subjectQuery ? "No matching subjects" : "No subjects found"}
              text={subjectQuery ? "Try a different code or subject name." : "Your selected catalogue has no subjects yet."}
            />
          )}
        </section>
        <div className="syllabus-panel panel">
          {selected && syllabus ? (
            <>
              <div className="syllabus-title syllabus-course-header">
                <div className="syllabus-course-copy">
                  <span className="syllabus-course-code">{selected.code || "SUBJECT"}</span>
                  <h2>{selected.name}</h2>
                  <p>
                    {syllabus?.units?.length || 0} units <span>·</span>
                    {topicCount(syllabus)} topics <span>·</span> {frequency?.total_papers ?? 0} official papers
                  </p>
                </div>
                <div className="syllabus-course-progress" aria-label={`${subjectPercent}% topic preparation`}>
                  <div className="syllabus-prepared-label">
                    <strong>{subjectPercent}<small>%</small></strong>
                    <span>prepared</span>
                    <small>{completedCount}/{allTopics.length} topics</small>
                  </div>
                  <div className="progress-track" aria-hidden="true">
                    <span style={{ width: `${subjectPercent}%` }} />
                  </div>
                </div>
                <div className="syllabus-course-actions">
                  <button
                    className="syllabus-practice-button"
                    onClick={() => {
                      const topic = syllabus?.units?.[0]?.topics?.[0];
                      if (topic) onOpenPapers(topic.id);
                    }}
                    disabled={!allTopics.length}
                  >
                    Practice PYQs <span aria-hidden="true">↗</span>
                  </button>
                </div>
              </div>
              <div className="frequency-summary">
                <div>
                  <small>Official papers</small>
                  <b>{frequency?.total_papers ?? "—"}</b>
                  <span>in selected window</span>
                </div>
                <div>
                  <small>Year window</small>
                  <b>
                    {frequency?.window_start && frequency?.window_end
                      ? `${frequency.window_start}–${frequency.window_end}`
                      : "No data yet"}
                  </b>
                  <span>based on available papers</span>
                </div>
              </div>
              {selectedTopic ? (
                <section className="syllabus-topic-detail" aria-labelledby="syllabus-topic-title">
                  <button type="button" className="syllabus-back-link" onClick={() => setSelectedTopicId(null)}>
                    ‹ Back to {selectedUnit?.title || "topics"}
                  </button>
                  <span className="syllabus-detail-eyebrow">TOPIC DETAILS</span>
                  <h3 id="syllabus-topic-title">{selectedTopic.name}</h3>
                  <p className="syllabus-topic-code">{selectedTopic.code} <span>·</span> {selectedUnit?.title}</p>
                  <p className="syllabus-topic-description">
                    {selectedTopic.description || selectedTopic.summary || selectedTopic.overview || "Topic descriptions are not part of this syllabus catalogue yet. Use the unit and topic code to locate the matching material in your course notes."}
                  </p>
                  <div className="syllabus-topic-facts">
                    <div><small>Past papers</small><b>{selectedTopicFrequency?.papers_with_topic ?? "—"}</b><span>{selectedTopicFrequency ? "papers include this topic" : "frequency data unavailable"}</span></div>
                    <div><small>Preparation</small><b>{doneTopicIds.has(String(selectedTopic.id)) ? "Completed" : "In progress"}</b><span>your personal progress</span></div>
                  </div>
                  <div className="syllabus-topic-detail-actions">
                    <button
                      type="button"
                      className={`topic-progress-toggle ${doneTopicIds.has(String(selectedTopic.id)) ? "complete" : ""}`}
                      onClick={() => onToggleProgress(selectedTopic, !doneTopicIds.has(String(selectedTopic.id)))}
                      aria-pressed={doneTopicIds.has(String(selectedTopic.id))}
                    >
                      {doneTopicIds.has(String(selectedTopic.id)) ? "✓ Completed" : "○ Mark done"}
                    </button>
                    <button type="button" className="syllabus-practice-button" onClick={() => onOpenPapers(selectedTopic.id)}>
                      View topic PYQs <span aria-hidden="true">↗</span>
                    </button>
                  </div>
                </section>
              ) : selectedUnit ? (
                <section className="syllabus-unit-view" aria-labelledby="syllabus-unit-title">
                  <button type="button" className="syllabus-back-link" onClick={() => { setSelectedUnitId(null); setSelectedTopicId(null); }}>
                    ‹ All units
                  </button>
                  <div className="syllabus-unit-heading">
                    <div><span className="syllabus-detail-eyebrow">UNIT {String(selectedUnit.number).padStart(2, "0")}</span><h3 id="syllabus-unit-title">{selectedUnit.title}</h3></div>
                    <span>{selectedUnit.topics?.length || 0} topics</span>
                  </div>
                  <div className="topic-toolbar">
                    <label className="topic-search">
                      <input type="search" aria-label="Search syllabus topics" value={topicQuery} onChange={(event) => setTopicQuery(event.target.value)} placeholder="Find a topic or code…" />
                    </label>
                    <div className="topic-filters" role="group" aria-label="Filter topics by completion">
                      {topicFilters.map((filter) => (
                        <button type="button" key={filter.id} className={`topic-filter${topicFilter === filter.id ? " active" : ""}`} aria-pressed={topicFilter === filter.id} onClick={() => setTopicFilter(filter.id)}>{filter.label}</button>
                      ))}
                    </div>
                  </div>
                  <div className="topic-list syllabus-topic-list">
                    {selectedUnit.topics?.filter((topic) => {
                      const done = doneTopicIds.has(String(topic.id));
                      const matchesQuery = !normalizedQuery || `${topic.name} ${topic.code || ""}`.toLocaleLowerCase().includes(normalizedQuery);
                      const matchesFilter = topicFilter === "all" || (topicFilter === "completed" ? done : !done);
                      return matchesQuery && matchesFilter;
                    }).map((topic) => {
                      const freq = frequency?.topics?.find((item) => String(item.topic_id) === String(topic.id));
                      return (
                        <button type="button" className="syllabus-topic-option" key={topic.id} onClick={() => setSelectedTopicId(String(topic.id))}>
                          <span className="topic-bullet" />
                          <span className="topic-copy"><b>{topic.name}</b><small>{topic.code}</small></span>
                          <span className="topic-frequency">{freq ? `${freq.papers_with_topic} papers` : "Topic details"}</span>
                          <span className="chevron">›</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : (
                <>
                  <div className="unit-overview-heading"><h3>Units</h3><span>{visibleUnits.length} shown</span></div>
                  <div className="topic-toolbar syllabus-unit-toolbar">
                    <label className="topic-search"><input type="search" aria-label="Search units and topics" value={topicQuery} onChange={(event) => setTopicQuery(event.target.value)} placeholder="Find a unit or topic…" /></label>
                    <div className="topic-filters" role="group" aria-label="Filter topics by completion">
                      {topicFilters.map((filter) => <button type="button" key={filter.id} className={`topic-filter${topicFilter === filter.id ? " active" : ""}`} aria-pressed={topicFilter === filter.id} onClick={() => setTopicFilter(filter.id)}>{filter.label}</button>)}
                    </div>
                  </div>
                  <div className="unit-list">
            {visibleUnits.length ? (
                  visibleUnits.map((unit) => {
                    const unitTopics = unit.topics || [];
                    const unitCompleted = unitTopics.filter((topic) =>
                      doneTopicIds.has(String(topic.id)),
                    ).length;
                    const unitPercent = unitTopics.length
                      ? Math.round((unitCompleted / unitTopics.length) * 100)
                      : 0;
                    return <button type="button" className="unit-card syllabus-unit-option" key={unit.id} onClick={() => { setSelectedUnitId(String(unit.id)); setSelectedTopicId(null); }}>
                      <span className="unit-summary-row">
                        <span className="unit-number">
                          {String(unit.number).padStart(2, "0")}
                        </span>
                        <span className="unit-summary-copy">
                          <b>{unit.title}</b>
                          <small>
                            {unitCompleted} / {unitTopics.length} topics complete
                            <span className="unit-progress-track" aria-hidden="true"><i style={{ width: `${unitPercent}%` }} /></span>
                          </small>
                        </span>
                        <span className="chevron">⌄</span>
                      </span>
                    </button>;
                  })
                ) : (
                  <EmptyState
                    title={
                      normalizedQuery
                        ? "No matching topics"
                        : "No topics in this view"
                    }
                    text={
                      normalizedQuery
                        ? "Try a different topic name or code."
                        : "Change the completion filter to see other topics."
                    }
                    action={
                      topicFilter !== "all" || normalizedQuery
                        ? "Show all topics"
                        : undefined
                    }
                    onAction={() => {
                      setTopicFilter("all");
                      setTopicQuery("");
                    }}
                  />
                )}
                  </div>
                </>
              )}
            </>
          ) : isLoading ? (
            <div className="syllabus-loading" role="status" aria-live="polite">
              <span className="syllabus-loading-mark" aria-hidden="true" />
              <div><b>Loading {selected?.name || "subject"}</b><span>Preparing units and topics…</span></div>
            </div>
          ) : selected ? (
            <EmptyState
              title="Syllabus not available"
              text="This subject could not be loaded. Check the message above or select another subject."
            />
          ) : (
            <EmptyState
              title="Choose a subject"
              text="Select a subject from the list to see its syllabus."
            />
          )}
        </div>
      </div>
    </div>
  );
}
