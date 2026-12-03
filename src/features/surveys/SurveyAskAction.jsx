import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSurveyFindings, uploadDocument, resumeSurveyQuestion } from "../../api/api";
import SurveyFindingFollowUp from "./SurveyFindingFollowUp";
export const surveyAction = actions => actions?.find(action => action?.actionId === "read_survey_findings");
const positive = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
const key = (user, message) => `ht-survey:${user}:${message}`;
function initialScope(userId, messageId, action, fallback) {
  const propertyId = positive(action?.propertyId || fallback);
  let saved;
  try { if (userId && messageId) saved = JSON.parse(sessionStorage.getItem(key(userId, messageId))); } catch {}
  if (saved && !positive(action?.documentId) && (!propertyId || propertyId === saved.propertyId)) return saved;
  return { ...(propertyId ? { propertyId } : {}), ...(positive(action?.documentId) ? { documentId:positive(action.documentId) } : {}) };
}
// Recheck access on reopen; never persist private findings in browser storage.
export default function SurveyAskAction({ userId, messageId, action, fallbackPropertyId, question, initialResult }) {
  const identity = `${userId}:${messageId}:${action?.propertyId || fallbackPropertyId || ''}:${action?.documentId || ''}`;
  return <SurveyTask key={identity} {...{userId,messageId,action,fallbackPropertyId,question,initialResult}}/>;
}
function SurveyTask({ userId, messageId, action, fallbackPropertyId, question, initialResult }) {
  const [continuation,setContinuation] = useState(false);
  const initial = useRef(initialResult);
  const [scope,setScope] = useState(() => initialScope(userId,messageId,action,fallbackPropertyId));
  const [result,setResult] = useState(null), [error,setError] = useState("");
  const [busy,setBusy] = useState(false), [retry,setRetry] = useState(0);
  const [denied,setDenied] = useState(false);
  const polls = useRef(0);
  const alive = useRef(true), uploading = useRef(false);
  useEffect(() => { alive.current=true; return () => {alive.current=false;}; },[]);
  useEffect(() => {
    if (!userId) return;
    let active=true; setResult(null); setError(""); setDenied(false);
    const request=initial.current ? Promise.resolve(initial.current) : continuation && messageId ? resumeSurveyQuestion(question,messageId,scope) : getSurveyFindings({...scope, ...(question ? { question } : {})});
    initial.current=null;
    request.then(value => {
      if (!active) return;
      setResult(value);
      if (value?.propertyId && messageId) {
        try { sessionStorage.setItem(key(userId,messageId),JSON.stringify({propertyId:value.propertyId,...(value.documentId?{documentId:value.documentId}:{})})); } catch {}
      }
    }).catch(failure => {if(active){const unavailable=[401,403,404].includes(failure?.response?.status);setDenied(unavailable);setError(unavailable ? "This survey is unavailable to your account. Choose an accessible home or ask again after your access changes." : "I couldn’t read this survey. Try again; your question is still here.");}});
    return () => {active=false;};
  },[scope,retry,userId,messageId,continuation,question]);
  useEffect(() => {
    if(result?.status!=="processing" || polls.current>=5)return;
    const timer=setTimeout(()=>{polls.current++;setRetry(value=>value+1);},2000);
    return ()=>clearTimeout(timer);
  },[result]);
  function choose(id) {polls.current=0;setContinuation(true);setScope(result.status==='choose_property'?{propertyId:id}:{propertyId:result.propertyId || scope.propertyId,documentId:id});}
  async function attach(event) {
    const file=event.target.files?.[0]; event.target.value='';
    const propertyId=positive(result?.propertyId || scope.propertyId);
    if(!file || uploading.current || !propertyId)return;
    if(file.size>10*1024*1024 || !['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/jpeg'].includes(file.type)) {setError('Attach a PDF, Word document or JPEG smaller than 10 MB.');return;}
    uploading.current=true;setBusy(true);setError('');
    try {
      const form=new FormData();form.append('documents',file);form.append('propertyId',String(propertyId));form.append('documentRole','survey');
      const response=await uploadDocument(form);if(!alive.current)return;
      const saved=response?.data?.documents?.find(document=>document.name===file.name);
      const outcome=response?.data?.results?.find(document=>document.filename===file.name);
      if(!response?.success || outcome?.status!=='success' || !positive(saved?.id) || Number(saved?.property_link?.propertyId)!==propertyId)throw new Error('Upload incomplete');
      setContinuation(true);setScope({propertyId,documentId:Number(saved.id)});setRetry(value=>value+1);
    } catch {if(alive.current)setError('The survey couldn’t be attached. Choose the file again to retry; I’ll continue your original question after it uploads.');}
    finally {if(alive.current){uploading.current=false;setBusy(false);}}
  }
  if(!userId)return null;
  const missing=result?.status==='missing_survey';
  const canAttach=missing && result?.canUpload === true;
  return <section className="mt-3 space-y-3" aria-label="Survey findings">
    {!result&&!error&&<p role="status">Reading the survey for your question…</p>}
    {result?.message&&<p>{result.message}</p>}
    {result?.choices?.map(choice=><button className="mr-2 rounded border px-3 py-2" type="button" key={choice.id} onClick={()=>choose(choice.id)}>{choice.label}</button>)}
    {canAttach&&<label className="block">Attach your survey to this home<input aria-label="Attach survey" className="block" type="file" accept=".pdf,.docx,.jpg,.jpeg" disabled={busy} onChange={attach}/></label>}
    {busy&&<p role="status">Attaching your survey, then continuing your question…</p>}
    {result?.status==='processing'&&<button type="button" onClick={()=>setRetry(value=>value+1)}>Continue reading survey</button>}
    {result?.findings?.map((finding,index) => (
      <article className="space-y-3" key={JSON.stringify([finding.citation, index])}>
        {finding.text !== finding.citation?.excerpt && <p>{finding.text}</p>}
        {finding.citation && <>
          <blockquote className="border-l-2 pl-3">{finding.citation.excerpt}</blockquote>
          <p className="text-sm">Source: <Link className="underline" to={`/documents?preview=${finding.citation.documentId}`}>{finding.citation.documentName}</Link>{finding.citation.pageNumber ? `, page ${finding.citation.pageNumber}` : ''}</p>
        </>}
        {result.canFollowUp === true && !finding.passage && <p className="ht-workspace-muted">A precise PDF passage could not be verified, so a passage-linked follow-up is unavailable for this finding.</p>}
        {result.canFollowUp === true && result.propertyId && finding.passage && (
          <SurveyFindingFollowUp propertyId={result.propertyId} passage={finding.passage}
            suggestedTitle={finding.suggestedFollowUp} onRefresh={() => setRetry(value => value + 1)} />
        )}
      </article>
    ))}
    {error&&<p role="alert">{error} {!missing&&!denied&&<button type="button" onClick={()=>setRetry(value=>value+1)}>Try again</button>}</p>}
  </section>;
}
