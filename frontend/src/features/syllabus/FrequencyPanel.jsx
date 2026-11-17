import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { Action, Surface, Eyebrow, BlankSlate } from "@/components/workspace/WorkspacePageUI.jsx";

import { Activity, BookOpen, ChevronDown, CircleAlert, RefreshCw } from "lucide-react";

import { FREQUENCY_YEAR_OPTIONS, getFrequencyAccessibleSummary, getFrequencyBarWidth, getFrequencyMetricText, hasEnoughVerifiedPapers } from "@/features/syllabus/frequencyPanel.js";

export default function FrequencyPanel({ topics = [], frequency, loading = false, error = false, years = 5, onYearsChange, onRetry }) {
  const frequencyRows = frequency?.topics || [];
  const frequencyByTopic = new Map(frequencyRows.map((row) => [String(row.topic_id), row]));
  const rows = topics.map((topic, orderIndex) => ({ topic, frequency: frequencyByTopic.get(String(topic.id)), orderIndex }))
    .sort((a, b) => {
      const aAvailable = Boolean(a.frequency?.frequency_available && Number.isFinite(a.frequency.papers_with_topic));
      const bAvailable = Boolean(b.frequency?.frequency_available && Number.isFinite(b.frequency.papers_with_topic));
      if (aAvailable !== bAvailable) return aAvailable ? -1 : 1;
      if (aAvailable && bAvailable && a.frequency.papers_with_topic !== b.frequency.papers_with_topic) {
        return b.frequency.papers_with_topic - a.frequency.papers_with_topic;
      }
      return a.orderIndex - b.orderIndex;
    });
  const maxAppearances = rows.reduce((maximum, row) => {
    const count = row.frequency?.frequency_available ? Number(row.frequency.papers_with_topic) : 0;
    return Number.isFinite(count) ? Math.max(maximum, count) : maximum;
  }, 0);
  const enoughPapers = hasEnoughVerifiedPapers(frequency);

  const baseLine = frequency && Number.isFinite(frequency.total_papers)
    ? `Based on ${frequency.total_papers} official papers with verified topic mappings${frequency.window_start != null && frequency.window_end != null ? `, ${frequency.window_start}–${frequency.window_end}` : ""}. Complete-paper coverage is not tracked.`
    : "A verified paper window is not available yet. Missing frequency data is not treated as zero.";

  return <Surface className="fresh-frequency-panel">
    <div className="fresh-frequency-heading">
      <div><Eyebrow>OFFICIAL PYQ SIGNALS</Eyebrow><h2>Topic frequency</h2><p>Compare verified paper appearances and question counts.</p></div>
      <div className="fresh-frequency-years" role="group" aria-label="Frequency time window">
        {FREQUENCY_YEAR_OPTIONS.map((option) => <button type="button" key={option} aria-pressed={years === option} className={years === option ? "active" : ""} onClick={() => { if (option !== years) onYearsChange?.(option); }}>{option} years</button>)}
      </div>
    </div>
    {loading && !frequency ? <WorkspaceLoading label="Loading verified paper frequency" compact />
      : error && !frequency ? <BlankSlate icon={CircleAlert} title="Topic frequency unavailable" body="AcadBud couldn't load verified PYQ frequency. The syllabus and saved progress remain available." action={<Action variant="outline" onClick={() => { void onRetry?.().catch?.(() => {}); }}><RefreshCw size={14} /> Retry frequency</Action>} />
      : !frequency || !enoughPapers ? <div className="fresh-frequency-insufficient" role="status"><span className="fresh-frequency-insufficient-mark"><Activity size={17} /></span><div><b>Not enough verified papers yet</b><p>{frequency?.total_papers == null ? "There isn't a verified paper window available for this subject yet." : `Only ${frequency.total_papers} official ${frequency.total_papers === 1 ? "paper has" : "papers have"} verified topic mappings in this window. At least 3 are needed to chart topic patterns.`}</p></div></div>
      : <div className="fresh-frequency-list" aria-label={`Verified topic frequency for the last ${years} years`}>
          {rows.map(({ topic, frequency: item }, index) => {
            const barWidth = getFrequencyBarWidth(item, maxAppearances);
            return <article className="fresh-frequency-row" key={topic.id}>
              <div className="fresh-frequency-row-main">
                <span className="fresh-frequency-rank">{String(index + 1).padStart(2, "0")}</span>
                <div className="fresh-frequency-topic-copy"><b>{topic.name}</b><small>{topic.unit_title || "Syllabus topic"}{topic.code ? ` · ${topic.code}` : ""}</small></div>
                <div className="fresh-frequency-bar-wrap">{barWidth == null ? <span className="fresh-frequency-unavailable">Unavailable</span> : <div className="fresh-frequency-bar" aria-hidden="true"><span style={{ width: `${barWidth}%` }} /></div>}</div>
                <div className="ab-frequency-metrics" aria-label={getFrequencyAccessibleSummary(item, years)}><span>{getFrequencyMetricText(item, 0, years)}</span><small>{getFrequencyMetricText(item, 1, years)}</small></div>
              </div>
            </article>;
          })}
          {!rows.length && <BlankSlate icon={BookOpen} title="No syllabus topics yet" body="Topic frequency will appear after this syllabus has topics and verified PYQ mappings." />}
        </div>}
    <details className="ab-study-details"><summary>How frequency is calculated <ChevronDown size={15} aria-hidden="true" /></summary><div><p className="fresh-frequency-base">{baseLine}</p><p className="fresh-frequency-footnote">Only explicitly verified official PYQs contribute. Paper counts show verified mappings; AcadBud does not yet model whether every question from each paper has been imported.</p></div></details>
  </Surface>;
}
