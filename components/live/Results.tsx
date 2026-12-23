import type { LiveResults, PublicState } from "@/lib/live-types";

type Q = Pick<NonNullable<PublicState["question"]>, "answerType">;

/** Yes/No counts beside the question, or a listing of groups with totals and percentages. */
export function Results({ q, results, size = "console" }: { q: Q; results: LiveResults | null; size?: "console" | "stage" }) {
  const rows = results?.rows ?? [];
  const total = results?.total ?? 0;
  const multi = q.answerType === "value_multi";
  const footer = (
    <p className={size === "stage" ? "stage-footnote" : "small muted"}>
      {total} {multi ? (total === 1 ? "person" : "people") : total === 1 ? "response" : "responses"}
      {results?.changed ? ` · ${results.changed} changed` : ""}
      {multi && total > 0 ? " · people could pick more than one, so totals can add up to more than 100%" : ""}
    </p>
  );
  if (q.answerType === "yes_no") {
    const yes = rows.find((r) => r.key === "yes");
    const no = rows.find((r) => r.key === "no");
    return (
      <div className={size === "stage" ? "stage-yesno-wrap" : ""}>
        <div className={size === "stage" ? "stage-yesno" : "yesno"}>
          {[
            ["Yes", yes],
            ["No", no],
          ].map(([label, r]) => (
            <div key={label as string} className={size === "stage" ? "stage-yesno-cell" : "yesno-cell"}>
              <span className="yesno-label">{label as string}</span>
              <span className="yesno-num">{(r as typeof yes)?.count ?? 0}</span>
              <span className="yesno-pct">{(r as typeof yes)?.percent ?? 0}%</span>
            </div>
          ))}
          {size === "console" && footer}
        </div>
        {size === "stage" && footer}
      </div>
    );
  }
  return (
    <div>
      {rows.length === 0 ? (
        <p className={size === "stage" ? "stage-footnote" : "muted"}>No responses yet.</p>
      ) : (
        <table className={size === "stage" ? "stage-results" : "list results"}>
          <thead>
            <tr>
              <th>{q.answerType === "value_text" ? "Answer" : "Choice"}</th>
              <th className="num">Total</th>
              <th className="num">{multi ? "% of people" : "%"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{r.label}</td>
                <td className="num">{r.count}</td>
                <td className="num">{r.percent}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {footer}
    </div>
  );
}
