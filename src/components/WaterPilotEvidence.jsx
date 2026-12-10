const numeric = value => typeof value === "number" && Number.isFinite(value);
const number = value => numeric(value) ? new Intl.NumberFormat("en-GB", {maximumFractionDigits: 1}).format(value) : "Not supplied";
const money = value => value?.currency === "GBP" && numeric(value.amount)
  ? new Intl.NumberFormat("en-GB", {style: "currency", currency: "GBP", maximumFractionDigits: 2}).format(value.amount)
  : "Not supplied";
const measure = (metric, households) => metric?.state === "measured" && numeric(metric.count) && numeric(metric.rate) && numeric(households)
  ? `${number(metric.count)} of ${number(households)} (${number(metric.rate)}%)` : "Protected";

export const isWaterPilot = pilot => pilot?.version === "water-readiness-v1" && pilot.synthetic === true;

export default function WaterPilotEvidence({ pilot }) {
  if (!isWaterPilot(pilot)) return null;
  const validArms = Array.isArray(pilot.arms) && pilot.arms.length === 2 &&
    ["guided", "usual"].every(key => pilot.arms.filter(arm => arm.key === key).length === 1);
  const protectedArm = Array.isArray(pilot.arms) && pilot.arms.some(arm =>
    (arm.state && arm.state !== "available") || arm.readiness?.state !== "measured" ||
    arm.deliveryCost?.state !== "measured" ||
    [...(arm.evidence || []), ...(arm.helpReasons || [])].some(cell => cell.state !== "measured"));
  if (pilot.state !== "available" || !validArms || protectedArm || pilot.comparison?.state === "suppressed") return <section aria-label="Water pilot evidence">
    <h4>{pilot.label || "Synthetic escape-of-water pilot"}</h4>
    <p>{pilot.state === "no_data" ? "No eligible household observations are available for this pilot." : "Water pilot evidence is protected. No household totals, comparisons or expansion figures are available."}</p>
  </section>;
  const arms = Array.isArray(pilot.arms) ? pilot.arms : [];
  const comparison = pilot.comparison;
  const comparable = comparison?.state === "measured";
  const bounded = comparable && pilot.decision?.key === "bounded_test" &&
    numeric(comparison.additionalReadyHouseholds) && comparison.additionalReadyHouseholds > 0 &&
    numeric(pilot.decision.nextCohortMaximum) && pilot.decision.nextCohortMaximum > 0;
  const decisionKnown = comparable && ["bounded_test", "revise_test", "do_not_expand", "insufficient_evidence"].includes(pilot.decision?.key) &&
    (pilot.decision.key !== "bounded_test" || bounded);
  const categoryRows = field => [...new Map(arms.flatMap(arm => (arm[field] || []).map(cell => [cell.key, cell.label]))).entries()];
  return <section className="water-pilot" aria-label="Water pilot evidence">
    <h4>{pilot.label || "Synthetic escape-of-water pilot"}</h4>
    <p>{pilot.observationMonth} · {pilot.unit} · Synthetic, non-randomised comparison · {pilot.version}.</p>
    <div className="sponsor-review-next" aria-label="Proposed water pilot decision">
      <h4>Proposed next step</h4>
      <p><strong>{decisionKnown && (pilot.decision.key !== "bounded_test" || bounded) ? pilot.decision.title : "Insufficient evidence for expansion."}</strong></p>
      {decisionKnown && <p>{pilot.decision.reason}</p>}
      {bounded && <>
        {numeric(pilot.decision.nextCohortMaximum) && <p>Proposed next cohort: up to {number(pilot.decision.nextCohortMaximum)} households. This is a proposal, not an approval for broad rollout.</p>}
        <ul>{pilot.decision.conditions?.map((condition, index) => <li key={index}>{condition}</li>)}</ul>
      </>}
      {decisionKnown && pilot.decision.economicsAssumption && <p>{pilot.decision.economicsAssumption.label}: {money({currency: pilot.decision.economicsAssumption.currency, amount: pilot.decision.economicsAssumption.maximumCostPerAdditionalReadyHousehold})} per additional prepared household. {pilot.decision.economicsAssumption.approved === true ? "Approval must be checked against the stated programme purpose." : "This ceiling is not approved."}</p>}
      {!decisionKnown && <p>Confirm the privacy-safe comparator, preparedness observations and delivery cost before deciding whether to run a further bounded test.</p>}
    </div>
    {pilot.readinessDefinition && <p>{pilot.readinessDefinition}</p>}
    <div className="sponsor-review-table-wrap"><table>
      <caption>Preparedness and where households need help</caption>
      <thead><tr><th scope="col">Measure</th>{arms.map(arm => <th scope="col" key={arm.key}>{arm.label}</th>)}</tr></thead>
      <tbody>
        <tr><th scope="row">Eligible households tested</th>{arms.map(arm => <td key={arm.key}>{number(arm.households)}</td>)}</tr>
        <tr><th scope="row">Preparedness observed</th>{arms.map(arm => <td key={arm.key}>{measure(arm.readiness, arm.households)}</td>)}</tr>
        {categoryRows("evidence").map(([key, label]) => <tr key={`evidence-${key}`}><th scope="row">{label}</th>{arms.map(arm => <td key={arm.key}>{measure(arm.evidence?.find(cell => cell.key === key), arm.households)}</td>)}</tr>)}
        {categoryRows("helpReasons").filter(([key]) => key !== "none").map(([key, label]) => <tr key={`help-${key}`}><th scope="row">Help: {label}</th>{arms.map(arm => <td key={arm.key}>{measure(arm.helpReasons?.find(cell => cell.key === key), arm.households)}</td>)}</tr>)}
        <tr><th scope="row">Delivery cost</th>{arms.map(arm => <td key={arm.key}>{arm.deliveryCost?.state === "measured" ? money(arm.deliveryCost) : "Protected"}</td>)}</tr>
      </tbody>
    </table></div>
    <p>Each percentage uses that arm’s tested households. Evidence categories and help reasons describe the same households; do not add the two sections.</p>
    <h4>Comparator and incremental cost</h4>
    {comparable ? <>
      <p>Observed preparedness difference: {number(comparison.readinessDifferencePercentagePoints)} percentage points. 95% uncertainty interval: {number(comparison.uncertainty95?.lower)} to {number(comparison.uncertainty95?.upper)} percentage points.</p>
      <p>Observed additional prepared households: {number(comparison.additionalReadyHouseholds)}. Incremental delivery cost: {money(comparison.incrementalDeliveryCost)}. Cost per additional prepared household: {money(comparison.costPerAdditionalReadyHousehold)}.</p>
    </> : <p>Protected · No readiness difference, uncertainty interval, additional household count or incremental cost is disclosed.</p>}
    <p>This simulated comparison does not establish a causal effect, cost effectiveness or reduced claims. Missing observations are not failures. Tap operation, leak prevention and device performance are unmeasured; claim frequency and severity require a later insurer-owned comparison of insured exposure.</p>
    <details className="water-pilot-details"><summary>Method and full limitations</summary>
      {comparable && comparison.uncertainty95?.method && <p>{comparison.uncertainty95.method}</p>}
      <ul aria-label="Pilot limitations">{pilot.limitations?.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul>
    </details>
  </section>;
}
