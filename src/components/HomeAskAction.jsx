import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { resumeHomeQuestion } from "../api/api";

export const homeAction = actions =>
  actions?.some(action => action?.actionId === "select_chat_home");

export default function HomeAskAction(props) {
  // A different stored turn or refreshed result must cancel the previous task.
  const identity = JSON.stringify([props.messageId, props.conversationId, props.initialResult]);
  return <HomeTask key={identity} {...props} />;
}

function HomeTask({ question, messageId, conversationId, initialResult, onResolved }) {
  const alive = useRef(true);
  const resolve = useRef(onResolved);
  resolve.current = onResolved;
  const [context, setContext] = useState(initialResult || null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (initialResult) return;
    let active = true;
    resumeHomeQuestion(question, messageId, conversationId)
      .then(data => {
        if (!active) return;
        if (data.homeContext) setContext(data.homeContext);
        else resolve.current(data);
      })
      .catch(() => {
        if (active) setError("Couldn’t check your homes. Reopen this conversation to try again.");
      });
    return () => { active = false; };
  }, [initialResult, question, messageId, conversationId]);

  async function choose(propertyId) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await resumeHomeQuestion(question, messageId, conversationId, propertyId);
      if (!alive.current) return;
      if (data.homeContext) setContext(data.homeContext);
      else resolve.current(data, context?.properties?.find(home => String(home.id) === String(propertyId)));
    } catch {
      if (alive.current) setError("Couldn’t continue with that home. Try again; your question is still here.");
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return (
    <section aria-label="Choose a home for this question" className="mt-3 space-y-3">
      {!context && !error && <p role="status">Checking the homes you can access…</p>}
      {context?.message && <p>{context.message}</p>}
      {context?.properties?.map(home => (
        <button type="button" className="mr-2 rounded border px-3 py-2" key={home.id}
          disabled={busy} onClick={() => choose(home.id)}>
          {home.label}
        </button>
      ))}
      {context?.status === "property_missing" && <Link to="/property-profile">Add a home record</Link>}
      {busy && <p role="status">Continuing your question for this home…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
