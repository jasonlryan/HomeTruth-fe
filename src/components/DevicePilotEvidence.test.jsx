import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import DevicePilotEvidence from './DevicePilotEvidence';
import SponsorReviewReport, { printableSponsorReport } from './SponsorReviewReport';
const metric = (key, count, denominator = 40) => ({
  key,
  label: key,
  state: 'measured',
  count,
  denominator,
  denominatorLabel: denominator === 20 ? 'alerted homes' : 'eligible homes',
  rate: (count / denominator) * 100,
});
const pilot = {
  version: 'device-pilot-v1',
  synthetic: true,
  state: 'available',
  label: 'Synthetic LeakBot operations pilot',
  observationMonth: '2026-11',
  ownerIllustrationMonth: '2026-12',
  denominator: 'Distinct current eligible homes; each metric states its basis.',
  eligibleHouseholds: 40,
  metrics: [
    metric('installed', 40),
    metric('suspectedAlert', 20),
    metric('repaired', 10, 20),
    metric('noLeakFound', 5),
    metric('unresolved', 5),
  ],
  costs: {
    state: 'measured',
    currency: 'GBP',
    installation: 3000,
    support: 400,
    investigation: 600,
    repair: 1200,
    total: 5200,
  },
  decision: {
    key: 'bounded_operations_test',
    title: 'Follow up unresolved cases before widening the pilot',
    reason: 'Five unresolved households require follow-up.',
    nextCohortMaximum: 100,
    conditions: ['Confirm safe next steps before a further test.'],
  },
  limitations: ['Synthetic path mix, not a forecast.'],
};
const report = (data) => ({
  state: 'available',
  month: '2026-11',
  programme: { name: 'Synthetic programme' },
  partitions: [
    { state: 'available', campaign: { id: 3, name: 'Device pilot' }, devicePilot: data },
  ],
});
test('renders governed operational counts, per-row bases, costs and unresolved-case action first', () => {
  const { container } = render(<DevicePilotEvidence pilot={pilot} />);
  expect(screen.getByText(pilot.decision.title)).toBeInTheDocument();
  expect(screen.getByText('10 of 20 alerted homes (50%)')).toBeInTheDocument();
  expect(screen.getByText(/Installation: £3,000.00/)).toHaveTextContent('Total: £5,200.00');
  expect(screen.getByText(/Distinct homes, not alert episodes/)).toBeInTheDocument();
  expect(screen.getByText(/The path mix is designed/)).toHaveTextContent(
    'not forecast alert frequency'
  );
  expect(screen.getByText(/The homeowner illustration/)).toHaveTextContent('(2026-12)');
  expect(screen.getByText(/The homeowner illustration/)).toHaveTextContent('2026-11 aggregate');
  expect(
    container
      .querySelector('[aria-label="Proposed device pilot decision"]')
      .compareDocumentPosition(screen.getByRole('table')) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
});
test.each(['suppressed', 'no_data'])(
  'hides embedded counts, costs and decisions in a %s block',
  (state) => {
    const { container } = render(
      <DevicePilotEvidence
        pilot={{
          ...pilot,
          state,
          eligibleHouseholds: 93751,
          decision: { ...pilot.decision, reason: '93751 houses' },
          costs: { ...pilot.costs, total: 93751 },
        }}
      />
    );
    expect(container).not.toHaveTextContent('93751');
    expect(container.querySelector('table')).toBeNull();
    expect(container).not.toHaveTextContent('£3,000');
  }
);
test('a protected source cell or cost suppresses the whole reconstructable block', () => {
  const { container, rerender } = render(
    <DevicePilotEvidence
      pilot={{ ...pilot, metrics: [{ ...pilot.metrics[0], state: 'suppressed', count: 93751 }] }}
    />
  );
  expect(container.querySelector('table')).toBeNull();
  expect(container).not.toHaveTextContent('93751');
  expect(container).not.toHaveTextContent('£5,200');
  rerender(
    <DevicePilotEvidence pilot={{ ...pilot, costs: { ...pilot.costs, state: 'suppressed' } }} />
  );
  expect(container.querySelector('table')).toBeNull();
});
test('the shared screen and print have the same device story, and unsupported or denied outer data fail closed', () => {
  const { container, rerender } = render(
    <SponsorReviewReport report={report(pilot)} syntheticInsurer />
  );
  const printed = new DOMParser().parseFromString(
    printableSponsorReport(report(pilot), null, true),
    'text/html'
  );
  const text = (e) => e.textContent.replace(/\s+/g, ' ').trim();
  expect(text(printed.querySelector('article'))).toBe(text(container.querySelector('article')));
  const denied = report(pilot);
  denied.partitions[0].state = 'suppressed';
  rerender(<SponsorReviewReport report={denied} syntheticInsurer />);
  expect(container.querySelector('table')).toBeNull();
  rerender(
    <SponsorReviewReport
      report={report({ ...pilot, version: 'future-version' })}
      syntheticInsurer
    />
  );
  expect(screen.getByText(/device pilot report version is not supported/)).toBeInTheDocument();
  expect(container.querySelector('table')).toBeNull();
});

test('the unresolved-first server decision shows its sourced reason without inventing an expansion cap', () => {
  const data = {
    ...pilot,
    decision: {
      key: 'follow_up_unresolved',
      title: 'Follow up unresolved cases before widening the pilot',
      reason: '5 unresolved investigations need operational follow-up.',
      nextCohortMaximum: null,
      conditions: ['Assign an accountable follow-up owner.'],
    },
  };
  render(<DevicePilotEvidence pilot={data} />);
  expect(screen.getByText(data.decision.reason)).toBeInTheDocument();
  expect(screen.getByText('Assign an accountable follow-up owner.')).toBeInTheDocument();
  expect(screen.queryByText(/proposed maximum of/)).not.toBeInTheDocument();
});
