export function StatusBadge({ status }: { status: string }) {
  const cls = status === "active" ? "badge-ok" : status === "past_due" ? "badge-warn" : "badge-danger";
  const label = status === "past_due" ? "Past due" : status.charAt(0).toUpperCase() + status.slice(1);
  return <span className={`badge ${cls}`}>{label}</span>;
}
