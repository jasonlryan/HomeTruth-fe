import { useState } from 'react';
import QuoteRequest from '../../components/QuoteRequest';
import { appendItemVisit } from '../../api/api';

function ContactEditor({ draft, setDraft }) {
  return (
    <details>
      <summary>Confirm a contact for simulated quote requests</summary>
      <p>A provider name alone does not identify a contact or a preferred supplier.
        Confirm the contact and record how you checked it. No independent
        verification or external delivery is performed.</p>
      <label>
        <input type="checkbox" checked={Boolean(draft.providerContact)} onChange={event => setDraft({
          ...draft,
          providerContact: event.target.checked
            ? { name: draft.provider || '', email: '', source: '', confirmed: true }
            : undefined
        })} />
        I have checked this synthetic contact
      </label>
      {draft.providerContact && ['name', 'email', 'source'].map(key => (
        <label className="item-field" key={key}>
          {({ name: 'Contact name', email: 'Synthetic email (.invalid)', source: 'How you checked this contact' })[key]}
          <input required type={key === 'email' ? 'email' : 'text'}
            maxLength={key === 'source' ? 2000 : key === 'email' ? 254 : 180}
            value={draft.providerContact[key]}
            onChange={event => setDraft({
              ...draft, providerContact: { ...draft.providerContact, [key]: event.target.value }
            })} />
        </label>
      ))}
    </details>
  );
}

const blank = () => ({ eventId: crypto.randomUUID(), visitId: crypto.randomUUID(), status: 'proposed', type: 'service', description: '', provider: '', date: '', scheduledDate: '', sourceKind: 'owner_declaration', source: '', outcome: '', confirmation: '', nextDate: '', nextDateSource: '' });
export default function ServiceVisits({ item, homeId, canManage, onSaved }) {
  const [draft, setDraft] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [enquiry, setEnquiry] = useState('');
  const quoteReminder = process.env.REACT_APP_QUOTE_SIMULATOR_ENABLED === 'true' && item.serviceReminder?.status === 'open' && item.serviceReminder?.canRequestQuote ? item.serviceReminder : null;
  const history = item.record.history || [];
  const visits = new Map();
  history.forEach((event, i) => visits.set(event.visitId || `legacy-${i}`, event));
  const rows = [...visits.values()].sort((a, b) => (b.date || b.scheduledDate || '').localeCompare(a.date || a.scheduledDate || ''));
  const field = (key, label, type = 'text', required = false) => <label className="item-field">{label}<input type={type} max={key === 'date' && draft.status === 'completed' ? new Date().toISOString().slice(0, 10) : undefined} required={required} maxLength={key === 'provider' ? 180 : 2000} value={draft[key] || ''} onChange={e => setDraft({ ...draft, [key]: e.target.value })} /></label>;
  const save = async e => {
    e.preventDefault(); setBusy(true); setError('');
    try { await appendItemVisit(homeId, item.id, { version: item.version, event: draft }); setDraft(null); onSaved(); }
    catch (err) { setError(err.response?.data?.message || 'The visit could not be saved. Your draft is kept; reload the item if it changed.'); }
    finally { setBusy(false); }
  };
  return <section className="journey-panel item-intake service-visits"><h2>Visits and next service</h2><p>Keep proposals, confirmed bookings and completed work distinct. A quotation alone does not record a service.</p>
    {item.serviceReminder?.status === 'open' ? <p role="status">Current next service reminder: {item.serviceReminder.dueDate} · {item.serviceReminder.basis?.nextDateSource}</p> : <p>Next service reminder: no open reminder recorded. Earlier visit dates below remain part of the history.</p>}
    {!rows.some(event => event.type === 'service' && event.date && (!event.status || event.status === 'completed')) && <p>Last-service date unknown. Record what you know without inventing a date.</p>}
    {rows.map((event, i) => <article key={event.eventId || i}><h3>{event.type} · {event.status || 'historical record'}</h3><p>{event.description}</p><p>Actual date: {event.date || 'Unknown'}{event.scheduledDate ? ` · Proposed / scheduled: ${event.scheduledDate}` : ''}</p><p>Provider: {event.provider || 'Unknown'}</p>{event.source && <p>Source ({({ owner_declaration: 'owner declaration', document: 'attached evidence', quote: 'quotation or proposal' })[event.sourceKind] || 'historical record'}): {event.source}</p>}{event.confirmation && <p>Booking confirmation: {event.confirmation}</p>}{event.outcome && <p>Outcome: {event.outcome}</p>}{event.cost && <p>Recorded cost: {event.cost.currency} {event.cost.amount} · {event.cost.source}</p>}{event.nextDate && <p>Next explicitly recorded due date: {event.nextDate} · {event.nextDateSource || 'Historical user-confirmed entry'}</p>}
      {canManage && event.visitId && !['completed', 'cancelled'].includes(event.status) && <button className="journey-link" disabled={busy} onClick={() => { setError(''); setDraft({ ...event, eventId: crypto.randomUUID(), previousEventId: event.eventId, recordedAt: undefined, recordedBy: undefined, providerContact: event.providerContact ? { name: event.providerContact.name, email: event.providerContact.email, source: event.providerContact.source, confirmed: true } : undefined, status: event.status === 'proposed' ? 'confirmed' : 'completed' }); }}>Update visit status</button>}
      {canManage && quoteReminder && quoteReminder.basis?.eventId === event.eventId ? <QuoteRequest propertyId={homeId} task={{ id: quoteReminder.id, title: `Service due: ${item.record.name}` }} /> : canManage && event.provider && (event.status === 'completed' || !event.status) && <button className="journey-link" onClick={() => setEnquiry(`To: ${event.provider}\nSubject: Repeat ${event.type} enquiry for ${item.record.name}\n\nPlease let me know your availability and quotation for a further ${event.type} of ${item.record.name}. The previous recorded visit was ${event.date || 'on an unknown date'}. Please confirm the proposed work, total cost and any appointment separately.`)}>Draft repeat enquiry</button>}
    </article>)}
    {enquiry && <div><h3>Review your enquiry</h3><p>This editable draft uses the previous provider. Review the recipient and scope before sharing it yourself. Nothing has been sent and no booking is confirmed.</p><label className="item-field">Repeat enquiry<textarea rows={8} value={enquiry} onChange={e => setEnquiry(e.target.value)} /></label><button className="journey-link" onClick={async () => { try { await navigator.clipboard.writeText(enquiry); } catch { setError('Copy is unavailable. Select and copy the draft text.'); } }}>Copy reviewed enquiry</button></div>}
    {canManage && !draft && <button className="journey-link" onClick={() => { setDraft(blank()); setError(''); }}>Record a visit</button>}
    {error && <p role="alert">{error}</p>}
    {draft && <form onSubmit={save}><fieldset disabled={busy}><legend>{draft.previousEventId ? 'Update the existing visit' : 'New visit'}</legend><label className="item-field">Visit status<select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value, nextDate: '' })}>{(draft.previousEventId ? (draft.status === 'confirmed' ? ['confirmed', 'completed', 'cancelled'] : ['completed', 'cancelled', 'confirmed']) : ['proposed', 'confirmed', 'completed', 'cancelled']).map(v => <option key={v}>{v}</option>)}</select></label><label className="item-field">Work type<select value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value, nextDate: '', nextDateSource: '' })}>{['installation', 'service', 'repair', 'care'].map(v => <option key={v}>{v}</option>)}</select></label>{field('description', 'Work description', 'text', true)}{field('provider', 'Provider')}{process.env.REACT_APP_QUOTE_SIMULATOR_ENABLED === 'true' && (
      <ContactEditor draft={draft} setDraft={setDraft} />
    )}{field('scheduledDate', 'Proposed or scheduled date', 'date', draft.status === 'confirmed')}{field('date', 'Actual work date (leave unknown if work has not happened)', 'date', draft.status === 'completed')}{field('confirmation', 'Booking confirmation (required for confirmed bookings)', 'text', draft.status === 'confirmed')}{field('outcome', 'Work outcome (required for completion)', 'text', draft.status === 'completed')}<label className="item-field">Source type<select value={draft.sourceKind} onChange={e => setDraft({ ...draft, sourceKind: e.target.value, evidenceId: undefined })}><option value="owner_declaration">Owner declaration</option><option value="document">Attached evidence</option><option value="quote">Quotation / proposal only</option></select></label>{field('source', 'Source or explicit owner declaration', 'text', true)}{draft.sourceKind === 'document' && <label className="item-field">Supporting evidence<select required value={draft.evidenceId || ''} onChange={e => setDraft({ ...draft, evidenceId: Number(e.target.value) })}><option value="">Choose confirmed evidence</option>{item.evidence?.filter(e => e.matchStatus === 'user_confirmed').map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>}<details><summary>Record evidenced cost (optional)</summary><label className="item-field">Recorded cost amount<input type="number" min="0" step="0.01" value={draft.cost?.amount ?? ''} onChange={e => setDraft({ ...draft, cost: e.target.value === '' ? null : { currency: 'GBP', date: draft.date || '', source: '', ...draft.cost, amount: Number(e.target.value) } })} /></label>{draft.cost && <><label className="item-field">Cost currency<input required maxLength={3} value={draft.cost.currency} onChange={e => setDraft({ ...draft, cost: { ...draft.cost, currency: e.target.value.toUpperCase() } })} /></label><label className="item-field">Cost evidence date<input required type="date" value={draft.cost.date} onChange={e => setDraft({ ...draft, cost: { ...draft.cost, date: e.target.value } })} /></label><label className="item-field">Cost source<input required maxLength={1000} value={draft.cost.source} onChange={e => setDraft({ ...draft, cost: { ...draft.cost, source: e.target.value } })} /></label></>}</details>{draft.status === 'completed' && draft.type === 'service' && <>{field('nextDate', 'Next due date (only when explicitly confirmed)', 'date')}{field('nextDateSource', 'Who supplied the due date and its basis', 'text', Boolean(draft.nextDate))}<p>Leave blank if unknown. Include the basis for this date in the source declaration. No annual interval is assumed.</p></>}<button type="submit" className="journey-button">Save visit record</button><button type="button" className="journey-link" onClick={() => setDraft(null)}>Cancel edit</button></fieldset></form>}
    {history.some(e => e.previousEventId) && <details><summary>Earlier visit states ({history.length} stored entries)</summary>{history.map((e, i) => <p key={e.eventId || i}>{e.recordedAt || e.date || 'Date unknown'} · {e.status || 'historical record'} · {e.description} · {e.source || 'Source not supplied in historical record'}</p>)}</details>}
  </section>;
}
