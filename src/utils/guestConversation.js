import { getHomeRecordGuestSession, setHomeRecordGuestSession } from "./homeRecordEntry";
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
  let result;
  try { result = await claimGuestSession(sessionId); }
  catch (error) {
    const pending = pendingGuestClaim(userId);
    if (pending?.sessionId === sessionId) {
      try { sessionStorage.setItem(pendingKey, JSON.stringify({...pending, unavailable: [400, 404, 409, 410].includes(error?.response?.status)})); } catch {}
    }
    throw error;
  }
  if (!result?.conversation_id) throw new Error("Guest conversation unavailable");
  if (pendingGuestClaim(userId)?.sessionId === sessionId) {
    clearGuestConversation();
    if (getHomeRecordGuestSession() === sessionId) setHomeRecordGuestSession(null);
  }
  return result.conversation_id;
}
