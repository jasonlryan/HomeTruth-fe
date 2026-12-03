import { claimGuestSession } from "../api/api";
const pendingKey = "ht-pending-guest-claim";
const legacyKeys = ["guest_chat_session_id", "guest_chat_message_count", "guest_chat_messages_to_restore", "guest_session_id_redirect", "ask_ai_open_conversation_id"];
export function clearGuestConversation() {
  try { [pendingKey, ...legacyKeys].forEach(key => sessionStorage.removeItem(key)); } catch {}
}
export function pendingGuestClaim(userId) {
  try {
    const pending = JSON.parse(sessionStorage.getItem(pendingKey));
    return userId && pending?.userId === String(userId) ? pending : null;
  } catch { return null; }
}
export function retainGuestClaim(userId, sessionId) {
  clearGuestConversation();
  try { sessionStorage.setItem(pendingKey, JSON.stringify({userId: String(userId), sessionId})); } catch {}
}
export async function completeGuestClaim(userId, sessionId) {
  const result = await claimGuestSession(sessionId);
  if (!result?.conversation_id) throw new Error("Guest conversation unavailable");
  if (pendingGuestClaim(userId)?.sessionId === sessionId) clearGuestConversation();
  return result.conversation_id;
}
