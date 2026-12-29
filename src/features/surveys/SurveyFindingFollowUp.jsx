import { RepairLink } from '../../components/RepairWorkflow';
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { createPropertyFollowUp } from "../../api/api";
import { Button, Field } from "../../components/homepage/HomeTruth";

// A citation must carry a server-verified page locator before it can become a task source.
export function hasSurveyLocator(passage) {
  return Boolean(passage && Number.isSafeInteger(passage.documentId) && passage.documentId > 0 &&
    Number.isSafeInteger(passage.propertyDocumentId) && passage.propertyDocumentId > 0 &&
    Number.isSafeInteger(passage.pageNumber) && passage.pageNumber > 0 &&
    Number.isSafeInteger(passage.start) && passage.start >= 0 &&
    Number.isSafeInteger(passage.end) && passage.end > passage.start &&
    typeof passage.digest === "string" && passage.digest.length > 0);
}

export default function SurveyFindingFollowUp({ propertyId, passage, suggestedTitle, onRefresh }) {
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(suggestedTitle || "Follow up on this survey finding");
  const [dueDate, setDueDate] = useState("");
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const request = useRef(null), saving = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  async function save(event) {
    event.preventDefault();
    if (saving.current || !title.trim() || stale) return;
    const values = { title: title.trim(), dueDate: dueDate || null, passage };
    const fingerprint = JSON.stringify(values);
    if (request.current?.fingerprint !== fingerprint) {
      request.current = { fingerprint, id: window.crypto.randomUUID() };
    }
    saving.current = true;
    setPending(true);
    setError("");
    try {
      const task = await createPropertyFollowUp(propertyId, { ...values, requestId: request.current.id });
      if (!task?.id || String(task.propertyId) !== String(propertyId) || !task.hasSurveyPassage) {
        throw new Error("The saved task did not match this home and source");
      }
      if (alive.current) setSaved(task);
    } catch (failure) {
      if (!alive.current) return;
      const status = failure?.response?.status;
      if (status === 409) {
        setStale(true);
        setError("The source or saved request has changed. Refresh the survey answer here before confirming a follow-up.");
      } else if ([401, 403, 404].includes(status)) {
        setStale(true);
        setError("This home or survey is no longer available for this follow-up. Refresh the survey answer to recheck access.");
      } else {
        setError("Couldn’t confirm the save. Try again; the same request will be retried safely.");
      }
    } finally {
      saving.current = false;
      if (alive.current) setPending(false);
    }
  }

  if (!hasSurveyLocator(passage)) return null;
  if (saved) return <div className="space-y-2">
    <RepairLink propertyId={propertyId} taskId={saved.id} />
    <p role="status">Follow-up saved with this survey passage.</p>
    <Link className="ht-workspace-link" to={`/control-centre?propertyId=${encodeURIComponent(propertyId)}`}>Open Control centre</Link>
    <Link className="ht-workspace-link ml-3" to={`/documents?propertyId=${encodeURIComponent(propertyId)}&followUp=${encodeURIComponent(saved.id)}`}>Open saved survey passage</Link>
  </div>;
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Follow up on this finding</Button>;
  return <form className="ht-panel space-y-3 p-4" aria-label="Confirm survey follow-up" onSubmit={save}>
    <p>Review your reminder. Saving links it to this home and the quoted survey passage.</p>
    <Field id={`${fieldId}-title`} label="Follow-up" value={title} maxLength={180} required disabled={pending || stale} onChange={event => setTitle(event.target.value)} />
    <Field id={`${fieldId}-date`} label="Due date (optional)" type="date" min="1000-01-01" max="9999-12-31" value={dueDate} disabled={pending || stale} onChange={event => setDueDate(event.target.value)} />
    <div className="flex flex-wrap gap-3">
      <button type="submit" className="ht-workspace-primary" disabled={pending || stale || !title.trim()}>{pending ? "Saving…" : "Confirm and save follow-up"}</button>
      <Button variant="text" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    {stale && <Button variant="secondary" onClick={onRefresh}>Refresh survey answer</Button>}
  </form>;
}
