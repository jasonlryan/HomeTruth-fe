import { fireEvent, render, screen, waitFor } from '@testing-library/react';
jest.mock('react-router-dom', () => ({ Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a> }), { virtual: true });
import QuoteRequest from './QuoteRequest';
import { quoteRequest } from '../api/api';
jest.mock('../api/api', () => ({ quoteRequest: jest.fn() }));
const saved = { id: 1, revision: 1, status: 'draft', recipient_name: 'Alder Maintenance', recipient_email: 'contractor@example.invalid', scope: 'Inspect gutter', evidenceAvailable: true, evidence_snapshot: { pageNumber: 2, excerpt: 'Survey staining observation' }, dispatches: [] };
function view() { return render(<QuoteRequest propertyId={1} task={{ id: 3, title: 'Inspect gutter' }} />); }
beforeEach(() => { quoteRequest.mockReset(); });
test('restores draft and exact passage after reopening; local edits hide approval', async () => {
  quoteRequest.mockResolvedValue(saved); view();
  fireEvent.click(screen.getByText('Request a contractor quote'));
  expect(await screen.findByDisplayValue(saved.recipient_email)).toBeVisible();
  expect(screen.getByText(saved.evidence_snapshot.excerpt)).toBeVisible();
  expect(screen.getByText('Approve this recipient, scope and evidence')).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Work to quote for'), { target: { value: 'New scope' } });
  expect(screen.queryByText('Approve this recipient, scope and evidence')).toBeNull();
  fireEvent.click(screen.getByText('Save request draft'));
  await waitFor(() => expect(quoteRequest).toHaveBeenLastCalledWith(1, 3, 'save', expect.objectContaining({ revision: 1, scope: 'New scope' })));
});
test('unavailable evidence blocks approval and dispatch', async () => {
  quoteRequest.mockResolvedValue({ ...saved, evidenceAvailable: false, approved_revision: 1, status: 'approved' }); view();
  fireEvent.click(screen.getByText('Request a contractor quote'));
  expect(await screen.findByText('Approve this recipient, scope and evidence')).toBeDisabled();
  expect(screen.getByText('Simulate sending approved request')).toBeDisabled();
});
test('unknown outcome recovery retries the same dispatch key', async () => {
  Object.defineProperty(window, 'crypto', { configurable: true, value: { randomUUID: () => '12345678-1234-1234' } });
  quoteRequest.mockResolvedValueOnce({ ...saved, approved_revision: 1, status: 'approved' }).mockRejectedValueOnce(new Error('connection lost')).mockResolvedValueOnce({ ...saved, status: 'sent' }); view();
  fireEvent.click(screen.getByText('Request a contractor quote'));
  fireEvent.click(await screen.findByText('Simulate sending approved request'));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByText('Simulate sending approved request'));
  await waitFor(() => expect(quoteRequest).toHaveBeenCalledTimes(3));
  expect(quoteRequest.mock.calls[1]).toEqual(quoteRequest.mock.calls[2]);
});
test('reopening clears an old draft when the refreshed request fails', async () => {
  quoteRequest.mockResolvedValueOnce(saved).mockRejectedValueOnce(new Error('denied')); view();
  fireEvent.click(screen.getByText('Request a contractor quote'));
  await screen.findByDisplayValue(saved.recipient_email);
  fireEvent.click(screen.getByText('Close quote request'));
  fireEvent.click(screen.getByText('Request a contractor quote'));
  await screen.findByRole('alert');
  expect(screen.queryByDisplayValue(saved.recipient_email)).toBeNull();
  expect(screen.queryByText('Approve this recipient, scope and evidence')).toBeNull();
});
test('reconciliation identifies the original attempt and does not invoke dispatch', async () => {
  quoteRequest.mockResolvedValueOnce({ ...saved, status: 'ambiguous', dispatches: [{ id: 9, request_key: 'known-request-key', outcome: 'ambiguous' }] }).mockResolvedValueOnce({ ...saved, status: 'sent' }); view();
  fireEvent.click(screen.getByText('Request a contractor quote'));
  fireEvent.click(await screen.findByText('Simulate check: delivery confirmed'));
  await waitFor(() => expect(quoteRequest).toHaveBeenLastCalledWith(1, 3, 'reconcile', expect.objectContaining({ revision: 1, dispatchId: 9, outcome: 'sent' })));
});
test('service preview prepopulates owner confirmed contact and scope without saving or approving', async () => {
  quoteRequest.mockResolvedValue({ request: null, evidenceAvailable: true, suggestions: { recipientName: 'Alder', recipientEmail: 'alder@example.invalid', scope: 'Service the boiler' }, evidence_snapshot: { sourceKind: 'service_history', itemId: 4, itemName: 'Kitchen boiler', dueDate: '2027-01-01', visit: { date: '2026-01-01', provider: 'Alder', description: 'Completed service', sourceKind: 'owner_declaration', source: 'Owner service record', nextDateSource: 'Invoice due date' }, contact: { name: 'Alder', email: 'alder@example.invalid', source: 'Checked synthetic invoice' } } });
  view(); fireEvent.click(screen.getByText('Request a contractor quote'));
  expect(await screen.findByDisplayValue('alder@example.invalid')).toBeVisible();
  expect(screen.getByText('Kitchen boiler · previous service')).toBeVisible();
  expect(screen.getByDisplayValue('Service the boiler')).toBeVisible();
  expect(quoteRequest).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Approve this recipient, scope and evidence')).toBeNull();
});
