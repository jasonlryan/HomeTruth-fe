import { claimGuestSession } from '../api/api';
import { clearGuestConversation, completeGuestClaim, pendingGuestClaim, retainGuestClaim } from './guestConversation';
jest.mock('../api/api', () => ({ claimGuestSession: jest.fn() }));
beforeEach(() => { sessionStorage.clear(); claimGuestSession.mockReset(); });
test('keeps failed claims for the same account and consumes a successful retry with the server conversation ID', async () => {
  retainGuestClaim(1, 'guest-one');
  claimGuestSession.mockRejectedValueOnce(new Error('Temporarily unavailable'));
  await expect(completeGuestClaim(1, 'guest-one')).rejects.toThrow('Temporarily');
  expect(pendingGuestClaim(1)).toEqual({ userId: '1', sessionId: 'guest-one', unavailable: false });
  expect(pendingGuestClaim(2)).toBeNull();
  claimGuestSession.mockResolvedValue({ conversation_id: 'claimed-one' });
  await expect(completeGuestClaim(1, 'guest-one')).resolves.toBe('claimed-one');
  expect(pendingGuestClaim(1)).toBeNull();
});
test('does not discard a claim on an empty success envelope', async () => {
  retainGuestClaim(1, 'guest-one');
  claimGuestSession.mockResolvedValue({});
  await expect(completeGuestClaim(1, 'guest-one')).rejects.toThrow('unavailable');
  expect(pendingGuestClaim(1)).not.toBeNull();
});
test('sign-out removes all guest handoff material and preserves unrelated tab storage', () => {
  retainGuestClaim(1, 'guest-one');
  ['guest_chat_session_id', 'guest_chat_message_count', 'guest_chat_messages_to_restore', 'guest_session_id_redirect', 'ask_ai_open_conversation_id'].forEach(key => sessionStorage.setItem(key, 'private'));
  sessionStorage.setItem('unrelated', 'preserved');
  clearGuestConversation();
  expect(sessionStorage.length).toBe(1);
  expect(sessionStorage.getItem('unrelated')).toBe('preserved');
});

test('success removes matching homepage guest session but preserves unrelated homepage sessions', async () => {
 sessionStorage.setItem('home_record_guest_session_id', 'guest-one');
 retainGuestClaim(1, 'guest-one'); claimGuestSession.mockResolvedValue({conversation_id:'claimed'});
 await completeGuestClaim(1, 'guest-one');
 expect(sessionStorage.getItem('home_record_guest_session_id')).toBeNull();
 sessionStorage.setItem('home_record_guest_session_id', 'guest-two');
 retainGuestClaim(1, 'guest-one'); await completeGuestClaim(1, 'guest-one');
 expect(sessionStorage.getItem('home_record_guest_session_id')).toBe('guest-two');
});
