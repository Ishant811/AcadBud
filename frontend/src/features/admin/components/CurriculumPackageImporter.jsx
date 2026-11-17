import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Download,
  FileArchive,
  RefreshCw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  WorkspacePanel,
  WorkspaceButton,
  WorkspaceField,
  StatusNotice,
  WorkspaceLoading,
} from "@/components/ui/WorkspacePrimitives.jsx";

function SourceIssues({ issues = [] }) {
  return (
    <div className="ab-package-issues">
      {issues.map((issue) => (
        <article key={issue.issue_id}>
          <b>
            {issue.issue_id} ·{" "}
            {String(issue.issue_type || "Source review").replaceAll("_", " ")}
          </b>
          <p>{issue.observed}</p>
          <small>
            Pages {issue.source_pages || "not specified"} ·{" "}
            {issue.subject_codes}
          </small>
          <p>{issue.decision_or_action}</p>
        </article>
      ))}
    </div>
  );
}

function PackageReview({ item, onReview, pending }) {
  const [checked, setChecked] = useState(false);
  const [notes, setNotes] = useState("");
  const issues = item.report.source_issues || [];
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (checked && notes.trim().length >= 10) void onReview(item, notes);
      }}
    >
      <SourceIssues issues={issues} />
      <p>
        Review the source PDF and the recorded decisions before acknowledging
        this edition. This records review; publication remains a separate
        action.
      </p>
      <WorkspaceField
        label="Review notes"
        hint="Record how you checked the source and handled the listed discrepancies."
      >
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          minLength={10}
          maxLength={2000}
          required
          disabled={pending}
        />
      </WorkspaceField>
      <label className="ab-package-ack">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
          disabled={pending}
          required
        />
        <span>
          I have reviewed the source package and all {issues.length} listed
          source issues.
        </span>
      </label>
      <WorkspaceButton
        type="submit"
        disabled={pending || !checked || notes.trim().length < 10}
      >
        <ShieldCheck size={15} /> Record source review
      </WorkspaceButton>
    </form>
  );
}

export default function CurriculumPackageImporter({ adminApi, onImported }) {
  const [file, setFile] = useState(null);
  const [identityMapping, setIdentityMapping] = useState("");
  const [report, setReport] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const history = useQuery({
    queryKey: ["curriculum-packages"],
    queryFn: () => adminApi.listCurriculumPackages(),
    enabled: typeof adminApi.listCurriculumPackages === "function",
  });
  const packages = Array.isArray(history.data) ? history.data : [];
  async function perform(action) {
    if (pending) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (failure) {
      setError(
        failure.message ||
          "The package action could not be completed. Please retry.",
      );
    } finally {
      setPending(false);
    }
  }
  const download = (item) =>
    perform(async () => {
      const blob = await adminApi.downloadCurriculumPackage(item.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `acadbud-curriculum-${item.id}.zip`;
      link.click();
      URL.revokeObjectURL(url);
    });
  return (
    <WorkspacePanel
      className="ab-package-importer"
      aria-labelledby="curriculum-package-title"
    >
      <div className="fresh-section-title">
        <div>
          <span className="fresh-overline">VERSIONED CURRICULUM</span>
          <h2 id="curriculum-package-title">Import a curriculum package</h2>
          <p>
            Upload the original ZIP with its CSV tables, SHA-256 manifest and
            source PDF. Validate it before creating a private draft.
          </p>
        </div>
        <FileArchive size={23} aria-hidden="true" />
      </div>
      <div className="ab-package-upload">
        <WorkspaceField
          label="Curriculum ZIP"
          hint="Up to 10 MB. Source files remain available to platform administrators."
        >
          <input
            aria-label="Curriculum ZIP"
            type="file"
            accept=".zip,application/zip"
            disabled={pending}
            onChange={(event) => {
              const next = event.target.files?.[0];
              setReport(null);
              setError("");
              setMessage("");
              if (
                next &&
                (!next.name.toLowerCase().endsWith(".zip") ||
                  next.size > 10 * 1024 * 1024)
              ) {
                setFile(null);
                setError("Choose a ZIP file of 10 MB or smaller.");
                return;
              }
              setFile(next || null);
            }}
          />
        </WorkspaceField>
        <WorkspaceButton
          variant="outline"
          disabled={!file || pending}
          onClick={() =>
            perform(async () => {
              setReport(null);
              setReport(
                await adminApi.previewCurriculumPackage(
                  file,
                  identityMapping.trim() ? JSON.parse(identityMapping) : {},
                ),
              );
            })
          }
        >
          <RefreshCw size={15} />
          {pending ? "Processing…" : "Validate and preview"}
        </WorkspaceButton>
      </div>
      <details className="ab-study-details">
        <summary>Reuse existing topic identities (optional)</summary>
        <div>
          <p>
            For a reviewed curriculum migration, map source subject, unit and
            topic keys to existing database IDs. Existing parents must be mapped
            before their children. Leave blank to create independent records.
          </p>
          <WorkspaceField
            label="Identity mapping JSON"
            hint='Example: {"subjects":{"1/MAT101":12},"units":{"1/MAT101/1":34},"topics":{"MAT101-U01-T01":56}}'
          >
            <textarea
              aria-label="Identity mapping JSON"
              value={identityMapping}
              maxLength={128000}
              disabled={pending}
              onChange={(event) => {
                setIdentityMapping(event.target.value);
                setReport(null);
              }}
              spellCheck={false}
            />
          </WorkspaceField>
        </div>
      </details>
      {error && (
        <StatusNotice tone="error" title="Package action needs attention">
          {error}
        </StatusNotice>
      )}
      {message && <StatusNotice tone="success">{message}</StatusNotice>}
      {report && (
        <section
          className="ab-package-preview"
          aria-label="Curriculum import preview"
        >
          <h3>{report.edition || "Package validation"}</h3>
          {report.errors?.length > 0 && (
            <div role="alert">
              <h4>Resolve these issues before importing</h4>
              <ol>
                {report.errors.map((issue, index) => (
                  <li key={index}>
                    <b>
                      {issue.file}
                      {issue.row ? `, row ${issue.row}` : ""}:
                    </b>{" "}
                    {issue.message}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {report.valid && (
            <>
              <div className="ab-package-counts">
                {Object.entries(report.counts || {}).map(([name, count]) => (
                  <div key={name}>
                    <b>{count}</b>
                    <span>{name.replaceAll("_", " ")}</span>
                  </div>
                ))}
              </div>
              <p>
                {report.academic_year} · {report.source_pages} source pages ·{" "}
                {report.source_issues?.length || 0} source issues requiring
                review.
              </p>
              <div className="ab-package-credit-summary">
                {report.semester_credits?.map((semester) => (
                  <p key={semester.semester}>
                    Semester {semester.semester}:{" "}
                    {semester.minimum === semester.maximum
                      ? semester.minimum
                      : `${semester.minimum}–${semester.maximum}`}{" "}
                    credits when choosing one subject per alternative group;{" "}
                    {semester.alternative_groups} choice groups.
                  </p>
                ))}
              </div>
              <p>
                {report.changes &&
                  `${report.changes.subjects_created} subjects, ${report.changes.units_created} units and ${report.changes.topics_created} theory topics will be created. Existing topics reused: ${report.changes.topics_reused || 0}. Existing records updated: ${report.changes.existing_records_updated}.`}
              </p>
              <p>{report.identity_policy}</p>
              <p>
                Courses are imported as catalogue options. College assignment
                and student subject selection remain separate.
              </p>
              <details className="ab-study-details">
                <summary>Source discrepancies to review</summary>
                <SourceIssues issues={report.source_issues} />
              </details>
              {report.operation === "unchanged" ? (
                <StatusNotice tone="info">
                  This exact package is already imported. Existing records were
                  kept unchanged.
                </StatusNotice>
              ) : (
                <WorkspaceButton
                  disabled={pending}
                  onClick={() =>
                    perform(async () => {
                      const result = await adminApi.importCurriculumPackage(
                        file,
                        report.sha256,
                        identityMapping.trim()
                          ? JSON.parse(identityMapping)
                          : {},
                        report.identity_mapping_sha256,
                      );
                      setReport({ ...result, operation: "unchanged" });
                      setMessage(
                        "The private curriculum draft is saved. Review its source issues before publishing.",
                      );
                      await history.refetch();
                      try {
                        await onImported?.(result);
                      } catch {
                        setMessage(
                          "The draft is saved, but the catalogue list could not refresh. Refresh the administration page before publishing.",
                        );
                      }
                    })
                  }
                >
                  <Upload size={15} />
                  {pending ? "Importing…" : "Create private draft"}
                </WorkspaceButton>
              )}
            </>
          )}
        </section>
      )}
      <details className="ab-study-details ab-package-history">
        <summary>Imported source packages ({packages.length})</summary>
        {history.isPending && (
          <WorkspaceLoading compact label="Loading source packages" />
        )}
        {history.isError && (
          <StatusNotice
            tone="error"
            title="Package history unavailable"
            action={
              <WorkspaceButton
                variant="outline"
                disabled={history.isFetching}
                onClick={() => void history.refetch()}
              >
                Retry
              </WorkspaceButton>
            }
          >
            {history.error.message}
          </StatusNotice>
        )}
        {packages.map((item) => (
          <details key={item.id}>
            <summary>
              {item.report.edition} ·{" "}
              {item.reviewed_at ? "Source reviewed" : "Source review required"}
            </summary>
            <div>
              <p>{item.filename}</p>
              <p className="ab-package-digest">SHA-256: {item.sha256}</p>
              <WorkspaceButton
                variant="outline"
                disabled={pending}
                onClick={() => download(item)}
              >
                <Download size={15} /> Download original package
              </WorkspaceButton>
              {item.reviewed_at ? (
                <p>
                  Reviewed{" "}
                  {new Date(item.reviewed_at).toLocaleDateString("en-IN")}.{" "}
                  {item.review_notes}
                </p>
              ) : (
                <PackageReview
                  item={item}
                  pending={pending}
                  onReview={(pkg, notes) =>
                    perform(async () => {
                      await adminApi.reviewCurriculumPackage(pkg.id, {
                        acknowledged_issue_ids: (
                          pkg.report.source_issues || []
                        ).map((issue) => issue.issue_id),
                        notes,
                      });
                      setMessage(
                        "Source review recorded. The draft can now be published through the version controls.",
                      );
                      await history.refetch();
                    })
                  }
                />
              )}
            </div>
          </details>
        ))}
        {!history.isPending && !history.isError && !packages.length && (
          <p>No curriculum packages have been imported.</p>
        )}
      </details>
    </WorkspacePanel>
  );
}
