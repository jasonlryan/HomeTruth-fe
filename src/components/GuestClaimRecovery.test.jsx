import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import GuestClaimRecovery from './GuestClaimRecovery';
import { claimGuestSession } from '../api/api';
import { retainGuestClaim } from '../utils/guestConversation';
jest.mock('../api/api', () => ({claimGuestSession: jest.fn()}));
beforeEach(() => { sessionStorage.clear(); claimGuestSession.mockReset(); });
test('recovery keeps a failed request and resumes the returned conversation without retyping', async () => {
 retainGuestClaim(1, 'guest-one');
 claimGuestSession.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({conversation_id: 'private-conversation'});
 const onClaim=jest.fn(); render(<GuestClaimRecovery userId={1} onClaim={onClaim} />);
 fireEvent.click(screen.getByRole('button'));
 await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
 expect(onClaim).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button'));
 await waitFor(() => expect(onClaim).toHaveBeenCalledWith('private-conversation'));
 expect(claimGuestSession).toHaveBeenNthCalledWith(2, 'guest-one');
 expect(screen.queryByRole('status')).toBeNull();
});
test('another account is never shown the pending guest question', () => {
 retainGuestClaim(1, 'guest-one'); render(<GuestClaimRecovery userId={2} onClaim={jest.fn()} />);
 expect(screen.queryByRole('status')).toBeNull();
 expect(claimGuestSession).not.toHaveBeenCalled();
});

test('a definitive missing claim offers dismissal instead of an endless retry promise', async () => {
 retainGuestClaim(1, 'missing');
 claimGuestSession.mockRejectedValue({response:{status:404}});
 render(<GuestClaimRecovery userId={1} onClaim={jest.fn()} />);
 fireEvent.click(screen.getByRole('button'));
 fireEvent.click(await screen.findByRole('button', {name:'Dismiss'}));
 expect(screen.queryByRole('status')).toBeNull();
});
test('late owner hydration recovers the pending claim and account switch ignores a stale completion', async () => {
 retainGuestClaim(1, 'guest-one');
 let finish; claimGuestSession.mockImplementation(() => new Promise(resolve => {finish=resolve;}));
 const onClaim=jest.fn();
 const view=render(<GuestClaimRecovery userId={null} onClaim={onClaim} />);
 expect(screen.queryByRole('status')).toBeNull();
 view.rerender(<GuestClaimRecovery userId={1} onClaim={onClaim} />);
 fireEvent.click(await screen.findByRole('button'));
 view.rerender(<GuestClaimRecovery userId={2} onClaim={onClaim} />);
 finish({conversation_id:'old-owner'});
 await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
 expect(onClaim).not.toHaveBeenCalled();
});
