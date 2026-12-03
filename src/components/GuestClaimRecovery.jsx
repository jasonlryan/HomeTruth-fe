import { useState } from "react";
import { completeGuestClaim, pendingGuestClaim } from "../utils/guestConversation";
export default function GuestClaimRecovery({ userId, onClaim }) {
  const [pending, setPending] = useState(() => pendingGuestClaim(userId));
  const [busy, setBusy] = useState(false);
  if (!pending || pending.userId !== String(userId)) return null;
  return <section role="status" className="p-3">
    <p>We couldn’t bring your guest conversation into this account. Your question is kept so you can try again.</p>
    <button type="button" disabled={busy} onClick={async () => {
      setBusy(true);
      try { const id = await completeGuestClaim(userId, pending.sessionId); setPending(null); onClaim(id); }
      catch {} finally { setBusy(false); }
    }}>{busy ? "Bringing your question back…" : "Retry bringing my question back"}</button>
  </section>;
}
