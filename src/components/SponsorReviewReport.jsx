import documentType from "../documentType.json";
import { renderToStaticMarkup } from "react-dom/server";
import "./SponsorReviewReport.css";
import WaterPilotEvidence, { isWaterPilot } from "./WaterPilotEvidence";
import DevicePilotEvidence, { isDevicePilot } from "./DevicePilotEvidence";

export default function SponsorReviewReport({ report, definitions, syntheticInsurer = false }) {
  if (report?.state !== "available") return null;
  const pilotOnly = report.partitions?.length > 0 && report.partitions.every(partition => isWaterPilot(partition.waterPilot) || isDevicePilot(partition.devicePilot));
  return <article className="sponsor-review" aria-label="Sponsor programme review">
    <header><p className="sponsor-review-eyebrow">{syntheticInsurer ? "Synthetic insurer programme · Demonstration evidence" : "HomeTruth · Programme evidence"}</p><h3>Sponsor programme review</h3><p>{report.programme?.name || "Partner programme"}</p>
      <dl className="sponsor-review-meta">
        <div><dt>Reporting month</dt><dd>{report.month} · complete UTC calendar month</dd></div>
        <div><dt>Generated</dt><dd>{report.generatedAt ? new Date(report.generatedAt).toLocaleString("en-GB", { timeZone: "UTC" }) : "Unavailable"} UTC</dd></div>
        <div><dt>Evidence definition</dt><dd>{definitions?.version || "Not supplied"}</dd></div>
      </dl>
    </header>
    {!pilotOnly && <section aria-label="Review question"><h4>{syntheticInsurer ? "What should the sponsor do next?" : "What participation did this programme record?"}</h4></section>}
    {!report.partitions?.length && <p>No reporting campaigns are configured for this programme.</p>}
    {report.partitions?.map((partition) => {
      if (partition.devicePilot && !isDevicePilot(partition.devicePilot)) return <section key={partition.campaign.id}>
        <h4>{partition.campaign.name}</h4><p>This device pilot report version is not supported. No pilot figures are displayed.</p>
      </section>;
      if (isDevicePilot(partition.devicePilot)) return <section key={partition.campaign.id} className="sponsor-review-campaign">
        <DevicePilotEvidence pilot={partition.state === "available" ? partition.devicePilot : { ...partition.devicePilot, state: partition.state }} />
      </section>;
      if (partition.waterPilot && !isWaterPilot(partition.waterPilot)) return <section key={partition.campaign.id}>
        <h4>{partition.campaign.name}</h4><p>This water pilot report version is not supported. No pilot figures are displayed.</p>
      </section>;
      if (isWaterPilot(partition.waterPilot)) return <section key={partition.campaign.id} className="sponsor-review-campaign">
        <WaterPilotEvidence pilot={partition.state === "available" ? partition.waterPilot : { ...partition.waterPilot, state: partition.state }} />
      </section>;
      const task = partition.metrics?.find((metric) => metric.key === "taskEngagement");
      const taskVisible = partition.state === "available" && task?.state === "measured" && task.count != null && task.rate != null;
      const setup = partition.metrics?.find((metric) => metric.key === "propertySetup");
      const setupVisible = partition.state === "available" && setup?.state === "measured" && setup.count != null && setup.rate != null;
      const insurerDecision = syntheticInsurer && taskVisible && setupVisible;
      return <section key={partition.campaign.id} className="sponsor-review-campaign">
      <h4>{partition.campaign.name}</h4>
      {insurerDecision && <div className="sponsor-review-next" aria-label="Proposed sponsor decision">
        <h4>Proposed next step</h4>
        <p><strong>Hold broad rollout. Authorise a small usability test.</strong></p>
        <p>Test whether homeowners can find a reminder’s source and date, then choose an appropriate next step.</p>
        <p>Before starting, agree a success target. A scale decision needs results against that target, delivery cost per additional successful household, and a comparison with the current journey.</p>
        <p><strong>Insurer evidence to collect · unmeasured:</strong> For escape of water, record households able to locate their stop tap / households tested, distinguishing homeowner-reported from evidenced action. Later, the insurer would evaluate claim frequency and severity against comparable insured exposure. Service reminders are not evidence of water prevention.</p>
        <p>This is a proposal for review, not a funding approval.</p>
      </div>}
      {partition.state !== "available" ? <p>{partition.state === "no_data" ? "No eligible, consented participants for this month." : "Evidence is suppressed because this group is below the minimum reporting threshold."}</p> : <>
        {syntheticInsurer && setupVisible && <p>{setup.count} of {partition.eligibleParticipants} reporting-eligible participants recorded property setup ({setup.rate}%).</p>}
        {taskVisible && <p className="sponsor-review-result">{task.count} of {partition.eligibleParticipants} eligible participants responded to a task ({task.rate}%).</p>}
        <p>{partition.eligibleParticipants} eligible participants · Each rate uses this denominator.</p>
        {taskVisible && <p>Task response includes completion, dismissal and marking a task not relevant. It does not show that maintenance was completed or risk reduced.</p>}
        {syntheticInsurer && <p>These are separate aggregate measures, not a funnel. The invited population and overlap between measures are unknown. Synthetic fixture activity does not establish whether people found the right source or chose an appropriate next step; delivery cost and comparison with the current journey are not measured here.</p>}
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
      {!insurerDecision && <div className="sponsor-review-next"><h4>Next decision</h4><p>{taskVisible ? "Before funding another cohort, ask homeowners to find the record behind a reminder and explain what they would do next. Use that evidence to decide whether to keep or revise the prompt." : "Confirm the available evidence and its limitations with the programme manager before deciding to renew, expand or stop."}</p></div>}
    </section>; })}
    <section><h4>Definitions and privacy boundary</h4>
      <p>Minimum group: {definitions?.minimumParticipants ?? "Not supplied"}. Non-zero metric cells and complements below {definitions?.minimumCell ?? "the approved threshold"} are protected.</p>
      {!pilotOnly && <p>{definitions?.denominator || "Only eligible participants with current required consent are included."}</p>}
      {pilotOnly ? <p>Aggregate household evidence only; current consent and membership apply. Individual records are excluded and protected values are withheld, not zero. Each generation rechecks access and consent; previous downloads cannot be recalled.</p> : <>
      <p>Campaigns are separate; no programme-total rollup is provided. Protected values are withheld, not zero. Recorded engagement does not establish prevention, claims, underwriting, credit or financial outcomes.</p>
      <p>Aggregate campaign evidence only. Individual homeowner, property, document, task, profile, chat, feedback content and event records are excluded.</p>
      <p>Each generation uses current consent and access. Regenerating may change the evidence; the generation time identifies this copy. Previously downloaded or printed copies cannot be recalled.</p>
      </>}
    </section>
  </article>;
}

export function printableSponsorReport(report, definitions, syntheticInsurer) {
  const reports = report.partitions?.length
    ? report.partitions.map((partition) => ({ ...report, partitions: [partition] }))
    : [report];
  const pages = reports.map((page, index) => <div className="sponsor-print-page" key={index}><SponsorReviewReport report={page} definitions={definitions} syntheticInsurer={syntheticInsurer} /></div>);
  const pilotPrint = report.partitions?.some(partition => isWaterPilot(partition.waterPilot) || isDevicePilot(partition.devicePilot)) ? "body{font-size:9pt;line-height:1.2}" : "";
  const insurerPrint = syntheticInsurer ? "body{font-size:8.5pt;line-height:1.2}h3{font-size:18pt;margin:10pt 0}h4{font-size:11pt;margin:8pt 0 5pt}th,td{padding:4pt}ul{margin:4pt 0;padding-left:14pt}li{margin:2pt 0}section{margin-top:7pt}.sponsor-review-result{font-size:12pt}p{margin:5pt 0}.sponsor-review-next{border-left:2pt solid #0496a0;padding-left:8pt}" : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HomeTruth sponsor programme review</title><style>${documentType}
body{font:9pt/1.3 Inter,system-ui,sans-serif;color:#152c33;margin:0}h3{font-size:20pt}h4{font-size:12pt;margin-bottom:8pt}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:5pt;border-bottom:1px solid #ccd7da}caption{text-align:left;margin-bottom:8pt}dt{font-weight:600}dd{margin:0 0 8pt}section{margin-top:10pt}tr,.sponsor-review-definition{break-inside:avoid}thead{display:table-header-group}.sponsor-review-meta{display:flex;gap:20pt}.sponsor-review-campaign{break-inside:avoid}.sponsor-review-result{font-size:15pt;font-weight:600}p{margin:6pt 0}.sponsor-print-page{break-after:page}.sponsor-print-page:last-child{break-after:auto}@page{size:A4;margin:15mm}.water-pilot-details,.device-pilot-details{display:none}${insurerPrint}${pilotPrint}</style></head><body>${renderToStaticMarkup(<>{pages}</>)}</body></html>`;
}
