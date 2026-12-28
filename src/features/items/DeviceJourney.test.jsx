import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import DeviceJourney from './DeviceJourney';
const journey = {
  version: 'device-journey-v1',
  synthetic: true,
  deviceLabel: 'LeakBot · synthetic demonstration',
  status: 'resolved',
  boundary: 'Reconstructed records, no live hardware connection.',
  events: [
    {
      id: 'install',
      type: 'installation',
      occurredAt: '2026-12-15T09:00:00Z',
      title: 'Installation recorded',
      summary: 'Device clamped to the incoming mains.',
      source: { state: 'available', documentId: 11, label: 'Synthetic installation record' },
    },
    {
      id: 'alert',
      type: 'suspected_leak_alert',
      occurredAt: '2026-12-17T09:00:00Z',
      title: 'Suspected leak signal',
      summary: 'A signal to investigate, not a leak location.',
      source: { state: 'available', documentId: 12, label: 'Synthetic alert record' },
    },
  ],
};
test('shows the sourced private chronology and opens an existing read-only preview', () => {
  const open = jest.fn();
  render(<DeviceJourney journey={journey} onOpenSource={open} />);
  expect(screen.getByRole('heading', { name: journey.deviceLabel })).toBeInTheDocument();
  expect(screen.getByText(/17 December 2026/)).toBeInTheDocument();
  expect(screen.getByText('A signal to investigate, not a leak location.')).toBeInTheDocument();
  expect(screen.getByText(/No live hardware|no live hardware/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Open source for Suspected leak signal' }));
  expect(open).toHaveBeenCalledWith(12);
  expect(screen.getByText('Recorded journey closed')).toBeInTheDocument();
});
test('unavailable sources withhold dates, content, links and a claimed resolved status', () => {
  const { container } = render(
    <DeviceJourney
      journey={{
        ...journey,
        events: [
          {
            ...journey.events[0],
            occurredAt: '2033-11-15',
            title: 'Hidden diagnosis',
            summary: 'Hidden repair content',
            source: { state: 'unavailable', documentId: 93751, label: 'Hidden source' },
          },
        ],
      }}
      onOpenSource={jest.fn()}
    />
  );
  expect(screen.getByText('Supporting record unavailable')).toBeInTheDocument();
  for (const hidden of [
    '2033',
    'Hidden diagnosis',
    'Hidden repair content',
    'Hidden source',
    '93751',
    'Recorded journey closed',
  ])
    expect(container).not.toHaveTextContent(hidden);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
test('unknown or non-synthetic payloads are not presented as a device integration', () => {
  const { container, rerender } = render(
    <DeviceJourney journey={{ ...journey, version: 'unknown' }} />
  );
  expect(container).toBeEmptyDOMElement();
  rerender(<DeviceJourney journey={{ ...journey, synthetic: false }} />);
  expect(container).toBeEmptyDOMElement();
});

test('an empty withheld journey cannot claim closure or retain source controls', () => {
  const { container } = render(
    <DeviceJourney
      journey={{ ...journey, status: 'source_unavailable', events: [] }}
      onOpenSource={jest.fn()}
    />
  );
  expect(screen.getByText('No sourced device journey events are available.')).toBeInTheDocument();
  expect(container).not.toHaveTextContent('Recorded journey closed');
  expect(container.querySelector('button')).toBeNull();
});
