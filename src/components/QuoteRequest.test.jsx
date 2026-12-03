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
