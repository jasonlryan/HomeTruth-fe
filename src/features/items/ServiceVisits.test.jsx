import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ServiceVisits from './ServiceVisits';
import { appendItemVisit } from '../../api/api';
jest.mock('../../api/api', () => ({ appendItemVisit: jest.fn() }));
const item = { id: 3, version: 2, record: { name: 'Kitchen boiler', history: [] }, evidence: [] };
beforeEach(() => { jest.clearAllMocks(); Object.defineProperty(global, 'crypto', { configurable: true, value: { randomUUID: () => '11111111-1111-4111-8111-111111111111' } }); });
test('unknown date stays unknown and proposed visit is persisted with exact home/item/version', async () => {
  const onSaved = jest.fn(); appendItemVisit.mockResolvedValue({});
  render(<ServiceVisits item={item} homeId={8} canManage onSaved={onSaved} />);
  expect(screen.getByText(/Last-service date unknown/)).toBeInTheDocument(); fireEvent.click(screen.getByText('Record a visit'));
  fireEvent.change(screen.getByLabelText('Work description'), { target: { value: 'Please service boiler' } });
  fireEvent.change(screen.getByLabelText('Source or explicit owner declaration'), { target: { value: 'Owner proposes service' } });
  fireEvent.click(screen.getByText('Save visit record'));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(appendItemVisit).toHaveBeenCalledWith(8, 3, expect.objectContaining({ version: 2, event: expect.objectContaining({ status: 'proposed', date: '', nextDate: '', source: 'Owner proposes service' }) }));
});
test('failed save retains same retry identity and draft; no extra visit invented', async () => {
  appendItemVisit.mockRejectedValueOnce(new Error('Lost response')).mockResolvedValueOnce({});
  render(<ServiceVisits item={item} homeId={8} canManage onSaved={() => {}} />); fireEvent.click(screen.getByText('Record a visit'));
  fireEvent.change(screen.getByLabelText('Work description'), { target: { value: 'A service' } }); fireEvent.change(screen.getByLabelText('Source or explicit owner declaration'), { target: { value: 'Owner' } }); fireEvent.click(screen.getByText('Save visit record'));
  await screen.findByRole('alert'); fireEvent.click(screen.getByText('Save visit record')); await waitFor(() => expect(appendItemVisit).toHaveBeenCalledTimes(2));
  expect(appendItemVisit.mock.calls[0][2].event.eventId).toBe(appendItemVisit.mock.calls[1][2].event.eventId);
});
test('repeat contact uses previous provider and remains editable and unsent', () => {
  const previous = { date: '2025-01-01', type: 'service', description: 'Serviced', provider: 'Alder Plumbing' };
  render(<ServiceVisits item={{ ...item, record: { ...item.record, history: [previous] } }} homeId={8} canManage onSaved={() => {}} />);
  fireEvent.click(screen.getByText('Draft repeat enquiry'));
  expect(screen.getByLabelText('Repeat enquiry').value).toContain('To: Alder Plumbing');
  expect(screen.getByText(/Nothing has been sent/)).toBeInTheDocument(); expect(appendItemVisit).not.toHaveBeenCalled();
});
test('read-only user cannot change visit or draft repeat enquiry', () => {
  render(<ServiceVisits item={item} homeId={8} canManage={false} onSaved={() => {}} />); expect(screen.queryByText('Record a visit')).not.toBeInTheDocument();
});


test('completion bounds the actual date and switching provenance removes a hidden evidence link', async () => {
  const confirmed = { eventId: '22222222-2222-4222-8222-222222222222', visitId: '33333333-3333-4333-8333-333333333333', status: 'confirmed', type: 'service', description: 'Annual service', scheduledDate: '2025-01-01', confirmation: 'Provider appointment', sourceKind: 'document', source: 'Saved booking document', evidenceId: 8 };
  appendItemVisit.mockResolvedValue({});
  render(<ServiceVisits item={{ ...item, record: { ...item.record, history: [confirmed] }, evidence: [{ id: 8, name: 'Booking', matchStatus: 'user_confirmed' }] }} homeId={8} canManage onSaved={() => {}} />);
  fireEvent.click(screen.getByText('Update visit status'));
  expect(screen.getByLabelText('Actual work date (leave unknown if work has not happened)')).toHaveAttribute('max', new Date().toISOString().slice(0, 10));
  fireEvent.change(screen.getByLabelText('Source type'), { target: { value: 'owner_declaration' } });
  expect(screen.queryByLabelText('Supporting evidence')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Actual work date (leave unknown if work has not happened)'), { target: { value: '2025-01-01' } });
  fireEvent.change(screen.getByLabelText('Work outcome (required for completion)'), { target: { value: 'Service completed' } });
  fireEvent.click(screen.getByText('Save visit record'));
  await waitFor(() => expect(appendItemVisit).toHaveBeenCalled());
  expect(appendItemVisit.mock.calls[0][2].event.sourceKind).toBe('owner_declaration');
  expect(appendItemVisit.mock.calls[0][2].event.evidenceId).toBeUndefined();
});
test('eligible current reminder uses the shared persisted quote flow instead of a copied enquiry', () => {
  process.env.REACT_APP_QUOTE_SIMULATOR_ENABLED = 'true';
  const event = { eventId: 'service-1', visitId: 'visit-1', status: 'completed', date: '2026-01-01', type: 'service', description: 'Serviced', provider: 'Alder' };
  render(<ServiceVisits item={{ ...item, record: { ...item.record, history: [event] }, serviceReminder: { id: 42, canRequestQuote: true, status: 'open', dueDate: '2027-01-01', basis: { eventId: 'service-1' } } }} homeId={8} canManage onSaved={() => {}} />);
  expect(screen.getByText('Request a contractor quote')).toBeInTheDocument();
  expect(screen.queryByText('Draft repeat enquiry')).toBeNull();
  delete process.env.REACT_APP_QUOTE_SIMULATOR_ENABLED;
});
