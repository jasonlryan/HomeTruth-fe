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
