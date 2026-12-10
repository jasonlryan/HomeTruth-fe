import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPropertyPurchase, getPropertyPurchases, getUserDocuments, updatePropertyPurchase } from '../api/api';
import './workspace.css';

const empty = { label: '', purchasedOn: '', buyerName: '', titleNumber: '' };
const failure = error => error?.response?.data?.message || 'The purchase could not be saved. Your details are still here; please try again.';

export default function PropertyPurchases({ propertyId, userId, canWrite, hash }) {
  return <PurchaseList key={`${userId}:${propertyId}`} propertyId={propertyId} userId={userId} canWrite={canWrite} hash={hash} />;
}
function PurchaseList({ propertyId, userId, canWrite, hash }) {
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const pending = useRef(false), alive = useRef(true), attempt = useRef(null);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    getPropertyPurchases(propertyId).then(rows => { if (active) setPurchases(rows); })
      .catch(() => { if (active) {setPurchases([]);setError('Purchases for this home could not be loaded.');} })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [propertyId, retry]);
  useEffect(() => {
    if (loading || !/^#purchase-[1-9]\d*$/.test(hash || '')) return;
    const purchase = document.getElementById(hash.slice(1));
    purchase?.focus({preventScroll:true});
    purchase?.scrollIntoView({block:'start'});
  }, [loading, purchases, hash]);
  async function create(event) {
    event.preventDefault();
    if (!canWrite || pending.current) return;
    if (!form?.label.trim()) {setError('Enter a garage name or description.');return;}
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]).filter(([,value]) => value));
    if (!attempt.current) attempt.current = crypto.randomUUID();
    pending.current = true; setBusy(true); setError('');
    try {
      const purchase = await createPropertyPurchase(propertyId, {...payload, idempotencyKey:attempt.current});
      if (!alive.current) return;
      setPurchases(rows => [...rows.filter(row => row.id !== purchase.id), purchase]);
      setForm(null); attempt.current = null;
    } catch (err) {
      if (!alive.current) return;
      if (err?.response?.status === 409) {
        try {
          const rows = await getPropertyPurchases(propertyId);
          if (alive.current) {setPurchases(rows);setForm(null);setError('An earlier save already recorded this purchase. Review the details before recording another.');}
        } catch {if (alive.current) setError('A previous save may already have completed. Reload this home record to check before recording another purchase.');}
      } else setError(failure(err));
    }
    finally { if (alive.current) { pending.current = false; setBusy(false); } }
  }
  return <section id="property-purchases" aria-labelledby="property-purchases-title" className="ht-panel p-5 sm:p-6 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 id="property-purchases-title" className="text-xl text-[var(--color-text-default)]">Purchases added to this home</h3>
        <p className="mt-2 text-sm ht-workspace-muted">Record a garage bought separately. Add title details and purchase paperwork when you have them.</p></div>
      {canWrite && !form && !loading && !error && <button type="button" className="ht-workspace-control" onClick={() => {attempt.current = null;setForm({...empty});}}>Record garage purchase</button>}
    </div>
    {loading && <p role="status">Loading purchases…</p>}
    {!loading && !purchases.length && !error && <p className="text-sm ht-workspace-muted">No separate purchases recorded for this home.</p>}
    {purchases.map(purchase => <Purchase key={purchase.id} purchase={purchase} propertyId={propertyId} userId={userId} canWrite={canWrite}
      onSaved={saved => setPurchases(rows => rows.map(row => row.id === saved.id ? saved : row))} onRefresh={() => setRetry(value => value + 1)} />)}
    {canWrite && form && <form onSubmit={create} className="space-y-4 border-t border-[var(--color-border-default)] pt-4">
      <h4 className="font-semibold">Record your garage purchase</h4>
      <p className="text-sm ht-workspace-muted">This records what you tell HomeTruth. It does not verify ownership.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {[['label','Garage name or description','text'],['purchasedOn','Purchase date (optional)','date'],['buyerName','Buyer name (optional)','text'],['titleNumber','Title number (optional)','text']].map(([key,label,type]) =>
          <label key={key} className="grid gap-2 text-sm">{label}<input className="ht-workspace-input" type={type} required={key === 'label'} maxLength={key === 'titleNumber' ? 80 : 180} value={form[key]} disabled={busy} onChange={event => setForm({...form,[key]:event.target.value})}/></label>)}
      </div>
      <div className="flex flex-wrap gap-3"><button className="ht-workspace-primary" disabled={busy}>{busy ? 'Saving purchase…' : 'Save purchase'}</button><button type="button" className="ht-workspace-control" disabled={busy} onClick={() => {setForm(null);setError('');}}>Cancel</button></div>
    </form>}
    {error && <p role="alert">{error} {!form && <button type="button" className="ht-workspace-link" onClick={() => setRetry(value => value + 1)}>Try again</button>}</p>}
  </section>;
}
function Purchase({ purchase, propertyId, userId, canWrite, onSaved, onRefresh }) {
  const [editing, setEditing] = useState(false);
  const [titleNumber, setTitleNumber] = useState(purchase.titleMetadata?.titleNumber || '');
  const [documentId, setDocumentId] = useState('');
  const [documents, setDocuments] = useState([]);
  const [documentsError, setDocumentsError] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  useEffect(() => {setStale(false);setError('');}, [purchase.version]);
  const pending = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => {alive.current = false;}; }, []);
  useEffect(() => {
    if (!editing) return;
    let active = true;
    setDocuments([]);setDocumentsError('');
    getUserDocuments({limit:100,sort_by:'created_at',sort_order:'DESC'}).then(response => {
      if (!active) return;
      const rows = response?.data?.documents || [];
      setDocuments(rows.filter(doc => !doc.property_link?.propertyId || Number(doc.property_link.propertyId) === Number(propertyId)));
    }).catch(() => {if (active) setDocumentsError('Vault documents could not be loaded. You can still add a title number or open Vault.');});
    return () => {active = false;};
  }, [editing, propertyId]);
  async function save(event) {
    event.preventDefault(); if (!canWrite || pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const saved = await updatePropertyPurchase(propertyId, purchase.id, {version:purchase.version,
        ...(titleNumber.trim() !== (purchase.titleMetadata?.titleNumber || '') ? {titleNumber:titleNumber.trim()} : {}),
        ...(documentId ? {documentId:Number(documentId)} : {})});
      if (alive.current) {onSaved(saved);setEditing(false);setDocumentId('');}
    } catch (err) {if (alive.current) {
      const changed = err?.response?.status === 409;
      setStale(changed);
      setError(changed ? 'This purchase changed. Load the latest purchase and review it before saving your details.' : failure(err));
    }}
    finally {if (alive.current) {pending.current = false;setBusy(false);}}
  }
  const evidence = purchase.evidence;
  return <article id={`purchase-${purchase.id}`} tabIndex={-1} className="border-t border-[var(--color-border-default)] pt-4 space-y-3">
    <h4 className="font-semibold text-[var(--color-text-default)]">{purchase.label}</h4>
    <p className="text-sm">Purchase reported{purchase.reportedPurchase?.purchasedOn ? ` · ${purchase.reportedPurchase.purchasedOn}` : ''}{purchase.reportedPurchase?.buyerName ? ` · ${purchase.reportedPurchase.buyerName}` : ''}</p>
    <p className="text-sm">{purchase.titleMetadata?.titleNumber ? `Title number reported: ${purchase.titleMetadata.titleNumber}` : 'Title number not recorded.'}</p>
    <p className="text-sm ht-workspace-muted">{evidence?.status === 'available' ? `${evidence.synthetic ? 'Synthetic purchase paperwork' : 'Purchase paperwork'} linked: ${evidence.documentName}` : evidence?.status === 'processing' ? 'Purchase paperwork linked; the document text is still being processed.' : evidence?.status === 'unavailable' ? 'Linked purchase paperwork is no longer available.' : 'Purchase paperwork not linked yet.'}</p>
    {['available', 'processing'].includes(evidence?.status) && evidence.documentId && <Link className="ht-workspace-link" to={`/documents?preview=${encodeURIComponent(evidence.documentId)}`} state={{sourcePropertyId:propertyId,sourceUserId:userId}}>Open {evidence.documentName} in Vault</Link>}
    <div className="flex flex-wrap gap-3">
      {canWrite && <><button type="button" className="ht-workspace-control" aria-expanded={editing} onClick={() => {setDocumentId('');setTitleNumber(purchase.titleMetadata?.titleNumber || '');setEditing(value => !value);setError('');}}>Add title or link existing paperwork</button>
        <Link className="ht-workspace-control" to="/documents" state={{sourcePropertyId:propertyId,sourceUserId:userId,purchaseId:purchase.id,purchaseVersion:purchase.version,purchaseLabel:purchase.label}}>Add purchase paperwork</Link></>}
      <Link className="ht-workspace-link inline-flex items-center" to={`/ask-ai?propertyId=${encodeURIComponent(propertyId)}`}>Ask about this home</Link>
    </div>
    {canWrite && editing && <form onSubmit={save} className="space-y-3">
      <label className="grid gap-2 text-sm">Title number<input className="ht-workspace-input" value={titleNumber} maxLength={80} disabled={busy} onChange={event => setTitleNumber(event.target.value)}/></label>
      <label className="grid gap-2 text-sm">Purchase paperwork in Vault<select className="ht-workspace-input" value={documentId} disabled={busy} onChange={event => setDocumentId(event.target.value)}><option value="">Choose a document (optional)</option>{documents.map(doc => <option key={doc.id} value={doc.id}>{doc.name}</option>)}</select></label>
      {documentsError && <p role="alert">{documentsError}</p>}
      <button className="ht-workspace-primary" disabled={busy || stale || (!documentId && titleNumber.trim() === (purchase.titleMetadata?.titleNumber || ''))}>{busy ? 'Saving details…' : 'Save title and paperwork'}</button>
    </form>}
    {error && <p role="alert">{error} {stale && <button type="button" className="ht-workspace-link" onClick={onRefresh}>Load latest purchase</button>}</p>}
  </article>;
}
