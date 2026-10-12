export function StatCard({ icon, label, value, note }) {
  return (
    <article className="stat-card">
      <span className="stat-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="stat-label">{label}</span>
      <b className="stat-value">{value}</b>
      <small>{note}</small>
    </article>
  );
}

export function PanelHeader({ title, subtitle, action, onAction }) {
  return (
    <div className="panel-header">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && (
        <button type="button" className="text-button" onClick={onAction}>
          {action} <span aria-hidden="true">↗</span>
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, text, action, onAction }) {
  return (
    <div className="empty-state">
      <div className="empty-illustration" aria-hidden="true">
        ✦
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && (
        <button type="button" className="btn btn-quiet" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}
