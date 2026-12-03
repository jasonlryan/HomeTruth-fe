import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getHomeItem, getHomeItems, getPropertyRecords, keepVaultManual } from "../../api/api";
import ManufacturerManualLink from "./ManufacturerManualLink";
import { appliancePath, savedExactManual, rememberManualContext } from "./manualAskContext";
import "./ItemJourney.css";

export default function ManualAskAction({ scope, userId, messageId, question = "" }) {
  const washerIntent = /\b(?:washers?|washing machines?)\b/i.test(question);
  const [selection, setSelection] = useState(scope || {});
  const homeId = selection.homeId;
  const itemId = selection.itemId;
  const [choices, setChoices] = useState(null);
  const choose = useCallback(next => {
    setSelection(next);
    rememberManualContext(userId, next, messageId);
    rememberManualContext(userId, next);
  }, [userId, messageId]);

  useEffect(() => {
    if (itemId) return;
    let active = true;
    setChoices(null);
    getPropertyRecords().then(async homes => {
      const selectedHome = homes.find(home => String(home.property.id) === String(homeId));
      if (homeId && !selectedHome) throw new Error("Home unavailable");
      if (!homeId && homes.length === 1) {
        if (active) choose({ homeId: homes[0].property.id });
        return;
      }
      const items = homeId ? await getHomeItems(homeId) : [];
      const washers = items.filter(item => item.record.category === "appliance" &&
        (!washerIntent || /\b(?:washers?|washing machines?)\b/i.test(item.record.name)));
      if (!active) return;
      if (washerIntent && washers.length === 1) choose({ homeId, itemId: washers[0].id });
      else setChoices({ homes, items: washers });
    }).catch(() => { if (active) setChoices({ error: true }); });
    return () => { active = false; };
  }, [homeId, itemId, choose, washerIntent]);
  const [state, setState] = useState(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    setSelection({ homeId: scope?.homeId, itemId: scope?.itemId });
    setState(null);
    setSaveError("");
  }, [scope?.homeId, scope?.itemId, userId]);

  useEffect(() => {
    if (!homeId || !itemId) return;
    let active = true;
    setState(null);
    Promise.all([getHomeItem(homeId, itemId), getPropertyRecords()]).then(([item, homes]) => {
      const home = homes.find(record => String(record.property.id) === String(homeId));
      if (active) setState({ item, canManage: ["manage", "admin"].includes(home?.relationship?.permissionLevel) });
    }).catch(() => {
      if (active) setState({ error: true });
    });
    return () => { active = false; };
  }, [homeId, itemId, retry, userId]);

  if (!itemId) return <section className="journey item-agent mt-3" aria-label="Choose your appliance">
    {!choices && <p role="status">Checking your home’s appliances…</p>}
    {choices?.error && <p role="alert">Your appliances couldn’t be loaded. <Link to={appliancePath(homeId)}>Open equipment</Link> to check access.</p>}
    {choices && !choices.error && (!homeId ? <>
      <p>Which home is the appliance in?</p>
      {choices.homes.map(home => <button type="button" className="journey-button" key={home.property.id}
        onClick={() => choose({ homeId: home.property.id })}>{home.currentAddress?.addressLine1 || `Home ${home.property.id}`}</button>)}
      {!choices.homes.length && <Link to="/property-profile">Add your home record</Link>}
    </> : <>
      <p>{choices.items.length ? "Which appliance needs a manual?" : "No matching appliance is recorded for this home yet."}</p>
      {choices.items.map(item => <button type="button" className="journey-button" key={item.id}
        onClick={() => choose({ homeId, itemId: item.id })}>{[item.record.name, item.record.room, item.record.identity.brand, item.record.identity.model || "Model unknown"].filter(Boolean).join(" · ")}</button>)}
      <Link to={appliancePath(homeId)} className="journey-link">Add or identify an appliance</Link>
    </>)}
  </section>;
  if (!state) return <p className="mt-2" role="status">Checking Vault for the exact model…</p>;
  if (state.error) return <p className="mt-2" role="alert">I couldn’t check Vault. <button type="button" className="journey-link" onClick={() => setRetry(n => n + 1)}>Try again</button> or <Link className="journey-link" to={appliancePath(homeId)}>choose another appliance</Link>.</p>;

  const { item, canManage } = state;
  const { brand, model } = item.record.identity;
  const hasBoschModel = brand?.trim().toLowerCase() === "bosch" && /^[a-z0-9]{3,32}$/i.test(model?.trim() || "");
  const attached = savedExactManual(item);
  const inVault = attached || item.vaultManual;
  async function keepManual() {
    setSaving(true);
    setSaveError("");
    try {
      const updated = await keepVaultManual(homeId, itemId, {
        documentId: inVault.documentId,
        itemVersion: item.version
      });
      setState({ item: updated, canManage });
    } catch {
      setSaveError("The manual couldn’t be attached. Reload the Vault match and try again.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="journey item-agent mt-3" aria-label="Washing machine manual">
    <p>{item.record.name}{brand && model && ` · ${brand} ${model}`}</p>
    {inVault ? <>
      <p role="status">{attached ? "This manual is already saved with your appliance." : "I found the exact model’s manual in Vault."}</p>
      <div className="journey-actions">
        <Link className="journey-link" to={`/documents?preview=${inVault.documentId}`}>{attached ? "Open saved manual" : "Open Vault copy"}</Link>
        {!attached && canManage && <button type="button" className="journey-button" disabled={saving} onClick={keepManual}>Keep with this appliance</button>}
      </div>
    </> : <>
      {brand && model && <p>Vault has no manual for this exact model.</p>}
      {hasBoschModel
        ? <ManufacturerManualLink key={`${homeId}/${itemId}/${item.version}`} homeId={homeId} item={item} canManage={canManage} />
        : <p>Open the appliance record to check its make and model or use the available manual options.</p>}
    </>}
    {saveError && <p role="alert">{saveError} <button className="journey-link" type="button" onClick={() => { setSaveError(""); setRetry(n => n + 1); }}>Reload Vault match</button></p>}
    <Link className="journey-link" to={appliancePath(homeId, itemId)}>Open appliance record</Link>
  </section>;
}
