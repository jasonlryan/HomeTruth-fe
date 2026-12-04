import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getPropertyRecords, resolveApplianceQuestion, registerManufacturerManual, saveAgentManual } from "../../api/api";
import { appliancePath, rememberManualContext } from "./manualAskContext";
import "./ItemJourney.css";

const selectionKind = scope => scope?.selection === "resolved" ? "explicit" : scope?.itemSelection || "explicit";

// The API owns evidence selection, manufacturer lookup and passage verification.
export default function ManualAskAction({ scope, userId, messageId, question = "" }) {
  const epoch=useRef(0);
  const context=useRef({userId,question});
  const selected=useRef(scope || {});
  const [selection, setSelection] = useState(scope || {});
  const [homes, setHomes] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [reloadRequired,setReloadRequired] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [searchConfirmation, setSearchConfirmation] = useState(null);
  const homeId=selection.homeId, itemId=selection.itemId;
  const itemSelection=selectionKind(selection), scopeItemSelection=selectionKind(scope);
  selected.current=selection;
  function choose(next) {
    next = {...next, itemSelection: next.itemId ? "explicit" : "context"};
    setSearchConfirmation(null);
    setSelection(next);
    rememberManualContext(userId,next,messageId);
    rememberManualContext(userId,{homeId:next.homeId});
  }
  useEffect(() => {
    const changedContext=context.current.userId!==userId || context.current.question!==question;
    context.current={userId,question};
    // The parent rehydrates our persisted clarification on its next render.
    // An identical echo must not erase a result without starting a new lookup.
    if(!changedContext && selected.current.homeId===scope?.homeId && selected.current.itemId===scope?.itemId && selectionKind(selected.current)===scopeItemSelection)return;
    epoch.current++;setSaving(false);
    setSelection({homeId:scope?.homeId,itemId:scope?.itemId,itemSelection:scopeItemSelection});
    setResult(null);setError("");setSaved(false);setReloadRequired(false);setSearchConfirmation(null);
  },[scope?.homeId,scope?.itemId,scopeItemSelection,userId,question]);
  useEffect(() => {
    let active=true;
    setResult(null);setError("");setSaved(false);setReloadRequired(false);
    getPropertyRecords().then(async available => {
      if(!active)return;
      setHomes(available);
      if(!homeId) {
        if(available.length===1) setSelection({homeId:available[0].property.id});
        return;
      }
      if(!available.some(home=>String(home.property.id)===String(homeId))) throw new Error('Home unavailable');
      const response=await resolveApplianceQuestion(homeId,{question,...(messageId?{chatHistoryId:messageId}:{}),...(itemId?{itemId:Number(itemId),itemSelection}:{}),...(searchConfirmation?.homeId===homeId&&searchConfirmation?.itemId===Number(itemId)&&searchConfirmation?.question===question?{searchConfirmation:searchConfirmation.value}:{})});
      if(active) {
        setResult(response);
        if(response.itemId) {
          const resolvedScope={homeId,itemId:response.itemId,itemSelection:"explicit"};
          rememberManualContext(userId,resolvedScope,messageId);
          rememberManualContext(userId,{homeId});
        }
      }
    }).catch(failure => {
      if(active) {
        if(failure.response?.status===409)setSearchConfirmation(null);
        const changed=failure.response?.status===409 &&
          failure.response?.data?.code==='APPLIANCE_CONVERSATION_CONFLICT';
        setReloadRequired(changed);
        setError(changed ? failure.response.data.message : "I couldn’t verify an answer from the appliance’s evidence. Your records have not been changed.");
      }
    });
    return()=>{active=false;};
  },[homeId,itemId,itemSelection,userId,messageId,question,retry,searchConfirmation]);
  async function keepReference() {
    const currentEpoch=epoch.current;
    setSaving(true);setError("");
    try {
      const response=result.saveManual
        ? await saveAgentManual(homeId,result.itemId,result.saveManual.runId,result.saveManual.candidateIndex)
        : await registerManufacturerManual(homeId,result.itemId,{confirmed:true,...result.saveReference});
      if(result.saveManual?response?.status!=='saved':!response?.registered)throw new Error();
      if(epoch.current===currentEpoch)setSaved(true);
    } catch {if(epoch.current===currentEpoch)setError("The reference couldn’t be saved. Check the current appliance before trying again.");}
    finally{if(epoch.current===currentEpoch)setSaving(false);}
  }
  if(!homeId && homes) return <section className="journey item-agent mt-3" aria-label="Choose your home">
    <p>Which home is the appliance in?</p>
    {homes.map(home=><button className="journey-button" key={home.property.id} type="button" onClick={()=>choose({homeId:home.property.id})}>{home.currentAddress?.addressLine1 || `Home ${home.property.id}`}</button>)}
    {!homes.length&&<Link to="/property-profile">Add your home record</Link>}
  </section>;
  return <section className="journey item-agent mt-3" aria-label="Appliance assistance">
    {!result&&!error&&<p role="status">Checking your appliance’s evidence and relevant operating instructions…</p>}
    {error&&<p role="alert">{error} <button type="button" className="journey-link" onClick={()=>reloadRequired ? window.location.reload() : setRetry(n=>n+1)}>{reloadRequired ? "Reload conversation" : "Try again"}</button></p>}
    {result?.status==='choose_item'&&<>
      <p>Which appliance is your question about?</p>
      {result.choices.map(item=><button className="journey-button" type="button" key={item.id} onClick={()=>choose({homeId,itemId:item.id})}>{[item.name,item.room,item.identity.brand,item.identity.model||"Model unknown"].filter(Boolean).join(' · ')}</button>)}
      {!result.choices.length&&<p>No matching appliance is recorded for this home yet.</p>}
      <Link className="journey-link" to={appliancePath(homeId)}>Add or identify an appliance</Link>
    </>}
    {result?.status==='needs_identity'&&<p>The full make and model for {result.name} are missing. <Link className="journey-link" target="_blank" rel="noreferrer" to={appliancePath(homeId,result.itemId)}>Confirm the appliance identity in a new tab</Link> so its instructions can be checked. <button type="button" className="journey-link" onClick={()=>setRetry(n=>n+1)}>Continue with confirmed details</button></p>}
    {result?.status==='needs_search_confirmation'&&<button type="button" className="journey-button" onClick={()=>{
      if(!itemId)choose({homeId,itemId:result.itemId});
      setSearchConfirmation({homeId,itemId:result.itemId,question,value:{confirmed:true,itemVersion:result.itemVersion,requestKey:crypto.randomUUID()}});
    }}>Search official sources for {result.identity?.brand} {result.identity?.model}</button>}
    {result?.identity&&<p>{result.name} · {result.identity.brand} {result.identity.model}</p>}
    {result?.notice&&<p role="status">{result.notice}</p>}
    {result?.answer?.statements?.map((statement,index)=><article key={index}>
      <p>{statement.heading || "From the operating instructions"}{statement.page?`, starting at page ${statement.page}`:''}:</p>
      {statement.answer&&<p>{statement.answer}</p>}
      <blockquote style={{whiteSpace:'pre-wrap'}}>{statement.quote}</blockquote>
    </article>)}
    {result?.answer?.limitations&&<p>{result.answer.limitations}</p>}
    {result?.source&&<p className="journey-note">Source: {result.source.title}. {result.source.edition||'Edition unknown'}; latest edition unverified.
      {result.source.documentId?<Link className="journey-link" to={`/documents?preview=${result.source.documentId}`}>Open saved manual</Link>:<>
        <a className="journey-link" href={result.source.manualUrl} target="_blank" rel="noreferrer">View source manual</a>{' '}
        <a className="journey-link" href={result.source.sourceUrl} target="_blank" rel="noreferrer">Official model association</a>
      </>}
    </p>}
    {(result?.saveReference||result?.saveManual)&&!saved&&<button type="button" className="journey-button" disabled={saving} onClick={keepReference}>{result.saveManual?'Save manual to Vault':'Keep manual reference with this appliance'}</button>}
    {saved&&<p role="status">{result.saveManual?'Manual saved with this appliance. Check its indexing status in Vault.':'Manual reference saved. The PDF remains with the manufacturer.'}</p>}
  </section>;
}
