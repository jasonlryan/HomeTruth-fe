import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { quoteRequest } from '../api/api';
import { Button, Field } from './homepage/HomeTruth';


function ServiceSource({ snapshot }) {
  return (
    <div>
      <h4>{snapshot.itemName} · previous service</h4>
      <p>{snapshot.visit.date || 'Date unknown'} · {snapshot.visit.provider || 'Provider unknown'}</p>
      <p>{snapshot.visit.description}</p>
      <p>Source ({snapshot.visit.sourceKind}): {snapshot.visit.source}</p>
      <p>Next due: {snapshot.dueDate} · {snapshot.visit.nextDateSource}</p>
      {snapshot.evidence && (
        <Link to={`/documents?preview=${encodeURIComponent(snapshot.evidence.documentId)}`}>
          Review service evidence: {snapshot.evidence.name}
        </Link>
      )}
      {snapshot.contact ? (
        <p>Contact confirmed by the homeowner for this simulation: {snapshot.contact.name} · {snapshot.contact.email}.
          Basis: {snapshot.contact.source}. This is not independent verification or a preferred supplier.</p>
      ) : (
        <p>The previous provider name is suggested from visit history; it is not a preferred or verified recipient.
          Enter the missing email and review who you want to contact for this simulation.</p>
      )}
    </div>
  );
}

export default function QuoteRequest({ propertyId, task }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState({ recipientName: '', recipientEmail: '', scope: task.title });
  const [preview, setPreview] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState('sent');
  const retry = useRef(null);
  function install(value) {
    setSaved(value?.id ? value : null);
    setPreview(value);
    if (!value?.id && value?.suggestions) setForm(value.suggestions);
    if (value?.id) setForm({ recipientName: value.recipient_name, recipientEmail: value.recipient_email, scope: value.scope });
    setLoaded(true);
  }
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoaded(false); setSaved(null); setPreview(null); setError('');
    setForm({ recipientName: '', recipientEmail: '', scope: task.title });
    retry.current = null;
    quoteRequest(propertyId, task.id).then(value => { if (active) install(value); }).catch(e => { if (active) setError(e.response?.data?.message || 'Could not load the request. Close and reopen to retry.'); });
    return () => { active = false; };
  }, [open, propertyId, task.id, task.title]);
  const dirty = saved && (form.recipientName !== saved.recipient_name || form.recipientEmail !== saved.recipient_email || form.scope !== saved.scope);
  const snapshot = saved?.evidence_snapshot || (!saved && preview?.evidence_snapshot);
  const serviceSource = snapshot?.sourceKind === 'service_history';
  const sourceUnavailable = (saved || preview)?.evidenceAvailable === false;
  const locked = saved && ['sent', 'ambiguous'].includes(saved.status);
  async function act(action, extra = {}) {
    if (pending) return;
    setPending(true); setError('');
    try {
      const sourceCycle = (saved || preview)?.source_cycle;
      let body = { ...form, revision: saved?.revision, ...(sourceCycle && sourceCycle !== 'survey' ? { sourceCycle } : {}), ...extra };
      if (action === 'dispatch') {
        const signature = `${saved?.revision}:${outcome}`;
        if (retry.current?.signature !== signature) retry.current = { signature, id: window.crypto.randomUUID() };
        body = { revision: saved.revision, outcome, requestId: retry.current.id, ...(sourceCycle && sourceCycle !== 'survey' ? { sourceCycle } : {}) };
      }
      const result = await quoteRequest(propertyId, task.id, action, body);
      install(result);
      if (action === 'dispatch' && result.status === 'failed') retry.current = null;
    } catch (e) { setError(e.response?.data?.message || 'The result is unknown. Retry the same action to recover its saved outcome.'); }
    finally { setPending(false); }
  }
  return <div className="space-y-3">
    <Button variant="text" aria-expanded={open} onClick={() => { setOpen(!open); setError(''); }}> {open ? 'Close quote request' : 'Request a contractor quote'}</Button>
    {open && <section className="ht-panel space-y-4 p-4" aria-label="Contractor quote request">
      <h3>Contractor quote request · Simulation</h3>
      <p>No contractor is contacted. Recipient addresses must end in .invalid. A quotation does not book work or prove payment or completion.</p>
      {!loaded && !error && <p role="status">Loading request…</p>}
      {loaded && <>
        {snapshot && !serviceSource && <div><p>Survey page {snapshot.pageNumber} · saved source</p><blockquote>{snapshot.excerpt}</blockquote><Link className="ht-workspace-link" to={`/documents?propertyId=${encodeURIComponent(propertyId)}&followUp=${encodeURIComponent(task.id)}`}>Review original passage</Link></div>}
        {serviceSource && <ServiceSource snapshot={snapshot} />}
        {sourceUnavailable && <p role="alert">The source is unavailable or changed. Approval and delivery are blocked until you review the current evidence and save again.</p>}
        <Field id={`quote-name-${task.id}`} label="Contractor name" value={form.recipientName} disabled={pending || locked} maxLength={180} onChange={event => setForm({ ...form, recipientName: event.target.value })} />
        <Field id={`quote-email-${task.id}`} label="Synthetic contractor email" type="email" value={form.recipientEmail} disabled={pending || locked} maxLength={254} onChange={event => setForm({ ...form, recipientEmail: event.target.value })} />
        <Field id={`quote-scope-${task.id}`} label="Work to quote for" multiline rows={4} value={form.scope} disabled={pending || locked} maxLength={6000} onChange={event => setForm({ ...form, scope: event.target.value })} />
        {!locked && <Button variant="secondary" disabled={pending || (sourceUnavailable && !saved)} onClick={() => act('save')}>Save request draft</Button>}
        {dirty && <p>Save your changes and approve the updated request before delivery.</p>}
        {saved && <p role="status">Saved revision {saved.revision} · {saved.status}</p>}
        {saved && !locked && !dirty && <>
          <Button variant="secondary" disabled={pending || !saved.evidenceAvailable} onClick={() => act('approve')}>Approve this recipient, scope and evidence</Button>
          {saved.approved_revision === saved.revision && <>
            <label className="ht-field">Simulated delivery outcome<select value={outcome} disabled={pending} onChange={event => setOutcome(event.target.value)}><option value="sent">Delivered</option><option value="failed">Failed</option><option value="ambiguous">Unknown outcome</option></select></label>
            <Button disabled={pending || !saved.evidenceAvailable} onClick={() => act('dispatch')}>Simulate sending approved request</Button>
          </>}
        </>}
        {saved?.status === 'failed' && <p>Simulated delivery failed. The request remains approved; retry delivery when ready.</p>}
        {saved?.status === 'ambiguous' && <p>The simulated delivery result is unknown. Check the original delivery identity before trying again.</p>}
        {saved?.dispatches?.map(item => <div key={item.id}><p>Simulated attempt {item.id}: {item.outcome}{item.reconciled_outcome ? ` · checked result: ${item.reconciled_outcome}` : ''}</p>
          {item.outcome === 'ambiguous' && !item.reconciled_outcome && <><p>Check simulated attempt {item.id} ({item.request_key}) against its original delivery record.</p>
            <Button variant="secondary" disabled={pending || !saved.evidenceAvailable} onClick={() => act('reconcile', { dispatchId: item.id, outcome: 'sent' })}>Simulate check: delivery confirmed</Button>
            <Button variant="secondary" disabled={pending || !saved.evidenceAvailable} onClick={() => act('reconcile', { dispatchId: item.id, outcome: 'failed' })}>Simulate check: not delivered</Button></>}
        </div>)}
        {saved?.status === 'sent' && !saved.quotation && <Button variant="secondary" disabled={pending || !saved.evidenceAvailable} onClick={() => act('reply')}>Simulate contractor reply</Button>}
        {saved?.quotation && <article><h4>Synthetic contractor quotation</h4><p>{saved.quotation.recipient_name} · {saved.quotation.recipient_email}</p><p>{saved.quotation.currency} {saved.quotation.amount}</p><p>{saved.quotation.vat_statement || 'VAT not supplied.'}</p><p>{saved.quotation.valid_until ? `Valid until ${saved.quotation.valid_until}` : 'Validity not supplied.'}</p><p>{saved.quotation.scope}</p><p>No booking, payment or completed work is recorded.</p></article>}
      </>}
      {error && <p role="alert">{error}</p>}
    </section>}
  </div>;
}
