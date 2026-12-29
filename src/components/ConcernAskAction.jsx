import { RepairLink } from './RepairWorkflow';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { resumeConcernQuestion } from '../api/api';

export const concernAction = actions => actions?.find(action => ['select_property_concern', 'read_property_concern'].includes(action?.actionId));

// Private choices and answers live only in this mounted turn. Reopening asks the
// server again, so withdrawn passages and changed access are not replayed.
export default function ConcernAskAction(props) {
  return <ConcernTask key={JSON.stringify([props.userId, props.messageId, props.action])} {...props} />;
}
function ConcernTask({ question, messageId, conversationId, action, initialResult, onResolved }) {
  const [result, setResult] = useState(initialResult || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const alive = useRef(true), pending = useRef(false), resolved = useRef(onResolved);
  resolved.current = onResolved;
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const hasAction = Boolean(action);
  useEffect(() => {
    if (initialResult || !hasAction) return;
    let active = true;
    setError('');
    resumeConcernQuestion(question, messageId, conversationId, action?.propertyId, action?.concernId)
      .then(data => { if (active) { setResult(data); resolved.current?.(data); } })
      .catch(() => { if (active) setError('I couldn’t check the evidence for this question. Try again; your original question is still here.'); });
    return () => { active = false; };
  }, [initialResult, hasAction, question, messageId, conversationId, action?.propertyId, action?.concernId, retry]);
  async function choose(concernId) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const data = await resumeConcernQuestion(question, messageId, conversationId, action?.propertyId, concernId);
      if (!alive.current) return;
      setResult(data); resolved.current?.(data);
    } catch {
      if (alive.current) setError('I couldn’t continue with that concern. Try again; your original question and home are still here.');
    } finally {
      if (alive.current) { pending.current = false; setBusy(false); }
    }
  }
  const currentAction = concernAction(result?.actions);
  const account = result?.concernAccount;
  return <section aria-label="Evidence for your question" className="mt-3 space-y-3">
    {!result && !error && <p role="status">Checking the current evidence for your question…</p>}
    {currentAction?.actionId === 'select_property_concern' && currentAction.options?.map(option => <button key={option.concernId} type="button" className="mr-2 rounded border px-3 py-2" disabled={busy} onClick={() => choose(option.concernId)}>{option.label}</button>)}
    {[...new Set(account?.assertions?.flatMap(a => a.workflow?.map(t => t.taskId) || []) || [])].map(id => <RepairLink key={id} propertyId={account.propertyId} taskId={id} />)}
    {account?.sources?.map((citation, index) => <article key={index} className="space-y-2">
      <blockquote className="border-l-2 pl-3">{citation.excerpt}</blockquote>
      <p className="text-sm">[{citation.citationNumber || index + 1}] Source: {citation.documentId ? <Link className="underline" to={`/documents?preview=${encodeURIComponent(citation.documentId)}`}>{citation.documentName || 'Source document'}</Link> : citation.documentName || 'Source document'}{citation.pageNumber ? `, page ${citation.pageNumber}` : ''}</p>
    </article>)}
    {busy && <p role="status">Continuing your original question…</p>}
    {error && <p role="alert">{error} {!result && <button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>Try again</button>}</p>}
  </section>;
}
