const numeric = (value) => typeof value === 'number' && Number.isFinite(value);
const count = (value) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(value);
const gbp = (value) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 2,
  }).format(value);
const costFields = [
  ['installation', 'Installation'],
  ['support', 'Support'],
  ['investigation', 'Investigation'],
  ['repair', 'Repair'],
  ['total', 'Total'],
];
export const isDevicePilot = (pilot) =>
  pilot?.version === 'device-pilot-v1' && pilot.synthetic === true;
export default function DevicePilotEvidence({ pilot }) {
  if (!isDevicePilot(pilot)) return null;
  const metrics = Array.isArray(pilot.metrics) ? pilot.metrics : [];
  const complete =
    Number.isInteger(pilot.eligibleHouseholds) &&
    pilot.eligibleHouseholds > 0 &&
    metrics.length > 0 &&
    metrics.every(
      (metric) =>
        metric.state === 'measured' &&
        Number.isInteger(metric.count) &&
        metric.count >= 0 &&
        Number.isInteger(metric.denominator) &&
        metric.denominator > 0 &&
        metric.denominator <= pilot.eligibleHouseholds &&
        metric.count <= metric.denominator &&
        numeric(metric.rate) &&
        metric.rate >= 0 &&
        metric.rate <= 100
    ) &&
    pilot.costs?.state === 'measured' &&
    pilot.costs.currency === 'GBP' &&
    costFields.every(([key]) => numeric(pilot.costs[key]) && pilot.costs[key] >= 0);
  if (pilot.state !== 'available' || !complete)
    return (
      <section aria-label="Device pilot evidence">
        <h4>{pilot.label || 'Synthetic device pilot'}</h4>
        <p>
          {pilot.state === 'no_data'
            ? 'No eligible, sourced device pilot observations are available for this month.'
            : 'Device pilot evidence is protected. Household totals, costs and operational decision details are withheld.'}
        </p>
      </section>
    );
  const decision = pilot.decision;
  const bounded =
    decision?.key === 'bounded_operations_test' &&
    numeric(decision.nextCohortMaximum) &&
    decision.nextCohortMaximum > 0;
  const known =
    bounded ||
    ['follow_up_unresolved', 'insufficient_evidence', 'do_not_expand'].includes(decision?.key);
  return (
    <section className="device-pilot" aria-label="Device pilot evidence">
      <h4>{pilot.label || 'Synthetic device pilot'}</h4>
      <p>
        {pilot.observationMonth} · Distinct homes, not alert episodes · Reconstructed synthetic
        observations.
      </p>
      <div className="sponsor-review-next" aria-label="Proposed device pilot decision">
        <h4>Proposed next step</h4>
        <p>
          <strong>
            {known
              ? decision.title
              : 'Review unresolved cases before deciding whether to widen the pilot.'}
          </strong>
        </p>
        {known && <p>{decision.reason}</p>}
        <p>
          Follow up unresolved households, confirm a safe next step and record the outcome before
          widening deployment. An investigation closed with no leak found is distinct from an
          evidenced repair.
        </p>
        {bounded && (
          <p>
            Any further operational test is limited to the proposed maximum of{' '}
            {count(decision.nextCohortMaximum)} households, subject to product and privacy approval.
            No funding or broad rollout is approved.
          </p>
        )}
        {known && (
          <ul>
            {decision.conditions?.map((condition, index) => (
              <li key={index}>{condition}</li>
            ))}
          </ul>
        )}
      </div>
      <p>{pilot.denominator}</p>
      <div className="sponsor-review-table-wrap">
        <table>
          <caption>Installation, suspected alerts and recorded resolution</caption>
          <thead>
            <tr>
              <th scope="col">Measure</th>
              <th scope="col">Distinct homes / stated basis</th>
            </tr>
          </thead>
          <tbody>
            {metrics.map((metric) => (
              <tr key={metric.key}>
                <th scope="row">{metric.label || metric.key}</th>
                <td>
                  {count(metric.count)} of {count(metric.denominator)}{' '}
                  {metric.denominatorLabel || 'homes'} ({count(metric.rate)}%)
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h4>Simulated programme costs</h4>
      <p>{costFields.map(([key, label]) => `${label}: ${gbp(pilot.costs[key])}`).join(' · ')}</p>
      <p>
        The path mix is designed to demonstrate privacy-safe operational outcomes, not forecast
        alert frequency. This demonstration does not pinpoint a fault or remotely close a valve.
        Repair evidence is not proof of avoided damage, reduced claims or insurer savings.
      </p>
      <p>
        {pilot.ownerIllustrationMonth
          ? `The homeowner illustration (${pilot.ownerIllustrationMonth}) is separate and is not included in this ${pilot.observationMonth} aggregate.`
          : 'The homeowner illustration is separate from this reporting month and is not included in these aggregates.'}
      </p>
      <details className="device-pilot-details">
        <summary>Definitions and full limitations</summary>
        <ul>
          {pilot.limitations?.map((limitation, index) => (
            <li key={index}>{limitation}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
