import { useEffect, useRef, useState } from "react";
import { clearGuestConversation, completeGuestClaim, pendingGuestClaim } from "../utils/guestConversation";
export default function GuestClaimRecovery({ userId, onClaim }) {
  const [pending, setPending] = useState(() => pendingGuestClaim(userId));
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const epoch = useRef(0);
  const owner = useRef(userId);
  owner.current = userId;
  useEffect(() => {
    active.current = true;
    epoch.current += 1;
    setPending(pendingGuestClaim(userId));
    setBusy(false);
    return () => { active.current = false; };
  }, [userId]);
  if (!pending || pending.userId !== String(userId)) return null;
  const current = generation => active.current && epoch.current === generation && String(owner.current) === pending.userId;
  return <section role="status" className="p-3">
    <p>{pending.unavailable
      ? "This guest conversation is no longer available to bring into this account. You can continue with a new question."
      : "We couldn’t bring your guest conversation into this account. You can retry without retyping your question."}</p>
    {!pending.unavailable && <button type="button" disabled={busy} onClick={async () => {
      const generation = epoch.current;
      setBusy(true);
      try {
        const id = await completeGuestClaim(userId, pending.sessionId);
        if (current(generation)) { setPending(null); onClaim(id); }
      } catch { if (current(generation)) setPending(pendingGuestClaim(userId)); }
      finally { if (current(generation)) setBusy(false); }
    }}>{busy ? "Bringing your question back…" : "Retry bringing my question back"}</button>}
    {pending.unavailable && <button type="button" onClick={() => {
      clearGuestConversation(); setPending(null);
    }}>Dismiss</button>}
  </section>;
}
