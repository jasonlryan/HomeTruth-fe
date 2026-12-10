import { renderToStaticMarkup } from "react-dom/server";
import "./SponsorReviewReport.css";

export default function SponsorReviewReport({ report, definitions, syntheticInsurer = false }) {
  if (report?.state !== "available") return null;
  return <article className="sponsor-review" aria-label="Sponsor programme review">
    <header><p className="sponsor-review-eyebrow">{syntheticInsurer ? "Synthetic insurer programme · Demonstration evidence" : "HomeTruth · Programme evidence"}</p><h3>Sponsor programme review</h3><p>{report.programme?.name || "Partner programme"}</p>
      <dl className="sponsor-review-meta">
        <div><dt>Reporting month</dt><dd>{report.month} · complete UTC calendar month</dd></div>
        <div><dt>Generated</dt><dd>{report.generatedAt ? new Date(report.generatedAt).toLocaleString("en-GB", { timeZone: "UTC" }) : "Unavailable"} UTC</dd></div>
        <div><dt>Evidence definition</dt><dd>{definitions?.version || "Not supplied"}</dd></div>
      </dl>
    </header>
    <section aria-label="Review question"><h4>{syntheticInsurer ? "Are homeowners responding to the programme’s home tasks?" : "What participation did this programme record?"}</h4></section>
    {!report.partitions?.length && <p>No reporting campaigns are configured for this programme.</p>}
    {report.partitions?.map((partition) => {
      const task = partition.metrics?.find((metric) => metric.key === "taskEngagement");
      const taskVisible = partition.state === "available" && task?.state === "measured" && task.count != null;
      return <section key={partition.campaign.id} className="sponsor-review-campaign">
      <h4>{partition.campaign.name}</h4>
      {partition.state !== "available" ? <p>{partition.state === "no_data" ? "No eligible, consented participants for this month." : "Evidence is suppressed because this group is below the minimum reporting threshold."}</p> : <>
        {taskVisible && <p className="sponsor-review-result">{task.count} of {partition.eligibleParticipants} eligible participants responded to a task ({task.rate}%).</p>}
        <p>{partition.eligibleParticipants} eligible participants · Each rate uses this denominator.</p>
        {taskVisible && <p>Task response includes completion, dismissal and marking a task not relevant. It does not show that maintenance was completed or risk reduced.</p>}
        <div className="sponsor-review-table-wrap"><table><caption>Recorded engagement by distinct participant</caption>
          <thead><tr><th scope="col">Measure</th><th scope="col">Participants</th><th scope="col">Share of eligible participants</th></tr></thead>
          <tbody>{partition.metrics.map((metric) => {
            const definition = definitions?.metrics?.find((item) => item.key === metric.key);
            return <tr key={metric.key}><th scope="row">{metric.key === "activation" ? "Recorded signup" : definition?.label || metric.key}</th>{metric.state === "measured" && metric.count != null && metric.rate != null
              ? <><td>{metric.count}</td><td>{metric.rate}%</td></>
              : <td colSpan={2}>Protected</td>}</tr>;
          })}</tbody>
        </table></div>
      </>}
      <div className="sponsor-review-next"><h4>Next decision</h4><p>{taskVisible ? "Before funding another cohort, ask homeowners to find the record behind a reminder and explain what they would do next. Use that evidence to decide whether to keep or revise the prompt." : "Confirm the available evidence and its limitations with the programme manager before deciding to renew, expand or stop."}</p></div>
    </section>; })}
    <section><h4>Definitions and privacy boundary</h4>
      <p>Minimum group: {definitions?.minimumParticipants ?? "Not supplied"}. Non-zero metric cells and complements below {definitions?.minimumCell ?? "the approved threshold"} are protected.</p>
      <p>{definitions?.denominator || "Only eligible participants with current required consent are included."}</p>
      <p>Campaigns are separate; no programme-total rollup is provided. Protected values are withheld, not zero. Recorded engagement does not establish prevention, claims, underwriting, credit or financial outcomes.</p>
      <p>Aggregate campaign evidence only. Individual homeowner, property, document, task, profile, chat, feedback content and event records are excluded.</p>
      <p>Each generation uses current consent and access. Regenerating may change the evidence; the generation time identifies this copy. Previously downloaded or printed copies cannot be recalled.</p>
    </section>
  </article>;
}

export function printableSponsorReport(report, definitions, syntheticInsurer) {
  const reports = report.partitions?.length
    ? report.partitions.map((partition) => ({ ...report, partitions: [partition] }))
    : [report];
  const pages = reports.map((page, index) => <div className="sponsor-print-page" key={index}><SponsorReviewReport report={page} definitions={definitions} syntheticInsurer={syntheticInsurer} /></div>);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HomeTruth sponsor programme review</title><style>body{font:9pt/1.3 Arial,sans-serif;color:#152c33;margin:0}h3{font-size:20pt}h4{font-size:12pt;margin-bottom:8pt}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:5pt;border-bottom:1px solid #ccd7da}caption{text-align:left;margin-bottom:8pt}dt{font-weight:bold}dd{margin:0 0 8pt}section{margin-top:10pt}tr,.sponsor-review-definition{break-inside:avoid}thead{display:table-header-group}.sponsor-review-meta{display:flex;gap:20pt}.sponsor-review-campaign{break-inside:avoid}.sponsor-review-result{font-size:15pt;font-weight:bold}p{margin:6pt 0}.sponsor-print-page{break-after:page}.sponsor-print-page:last-child{break-after:auto}@page{size:A4;margin:15mm}</style></head><body>${renderToStaticMarkup(<>{pages}</>)}</body></html>`;
}
