import { QUALITY_FILTERS } from "@/features/question-bank/questionBankData.js";

export default function QuestionQualityPanel({
  showEditor,
  studioSection,
  qualityResultUnavailable,
  qualitySummary,
  qualityFilter,
  setQualityFilter,
}) {
return <section hidden={showEditor || studioSection !== "quality"} className="fresh-surface fresh-quality-workspace" aria-labelledby="fresh-quality-workspace-title">
      <div className="fresh-quality-workspace-head">
        <div>
          <span className="fresh-overline">CONTENT STEWARDSHIP / QUALITY REVIEW</span>
          <h2 id="fresh-quality-workspace-title">Question quality</h2>
          <p>Non-destructive checks flag records for human review. They never change verification or publication status.</p>
        </div>
        <div className="fresh-quality-summary-total" aria-live="polite">
          <strong>{qualityResultUnavailable ? "—" : qualitySummary.recordsWithIssues}</strong>
          <span>records to review</span>
        </div>
      </div>
      <div className="fresh-quality-summary-metrics">
        <div><span>Loaded records</span><strong>{qualityResultUnavailable ? "—" : qualitySummary.totalRecords}</strong></div>
        <div><span>Possible issues</span><strong>{qualityResultUnavailable ? "—" : qualitySummary.totalIssues}</strong></div>
        <div><span>No flagged issues</span><strong>{qualityResultUnavailable ? "—" : qualitySummary.cleanRecords}</strong></div>
      </div>
      <div className="fresh-quality-filter-row" role="group" aria-label="Filter question records by quality issue">
        {QUALITY_FILTERS.map((filter) => (
          <button key={filter.value} type="button" className={qualityFilter === filter.value ? "active" : ""} aria-pressed={qualityFilter === filter.value} onClick={() => setQualityFilter(filter.value)}>
            <span>{filter.label}</span><strong>{qualityResultUnavailable ? "—" : filter.count(qualitySummary)}</strong>
          </button>
        ))}
      </div>
      <p className="fresh-quality-scope-note">Counts describe the current loaded search result (up to 100 records per request), not the entire catalogue. Search or change subjects to inspect other records. Warnings are heuristic prompts, not proof that a record is wrong.</p>
    </section>;
}
