import { useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { CLAIM_PATH, CLAIM_SELECTION } from "../services/demoPropertyClaims";
import { localAddressLookupEnabled } from "../utils/demoEntry";
import "../components/workspace.css";

// Public synthetic lookup: deliberately uses neither authentication nor property APIs.
export async function lookupDemoAddresses(query, signal) {
  const response = await fetch(`/api/demo/address-lookup?q=${encodeURIComponent(query)}`, {
    method: "GET", credentials: "omit", cache: "no-store", signal,
  });
  if (!response.ok) throw new Error("Address lookup is unavailable. Please try again.");
  const data = await response.json();
  if (!Array.isArray(data.matches) || typeof data.truncated !== "boolean" ||
      data.matches.some(item => !item || typeof item.id !== "string" ||
        typeof item.address !== "string" || typeof item.postcode !== "string")) {
    throw new Error("Address lookup returned an unexpected response. Please try again.");
  }
  return data;
}

export function AddressLookupForm() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  const changeQuery = (value) => {
    pending.current?.abort();
    pending.current = null;
    setQuery(value); setResult(null); setSelected(null); setError(""); setLoading(false);
  };
  const search = async (event) => {
    event.preventDefault();
    const value = query.trim();
    if ((value.match(/[a-z0-9]/gi) || []).length < 3) { setError("Enter at least three letters or numbers of a postcode or address."); return; }
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true); setResult(null); setSelected(null); setError("");
    try {
      const data = await lookupDemoAddresses(value, controller.signal);
      if (pending.current === controller) { setResult(data); if (data.matches.length === 1) setSelected(data.matches[0]); }
    } catch (err) {
      if (pending.current === controller && err.name !== "AbortError") setError(err.message);
    } finally {
      if (pending.current === controller) { setLoading(false); pending.current = null; }
    }
  };
  return <main className="ht-workspace-page font-brand">
    <p className="ht-workspace-muted">Synthetic demo · Read-only address lookup</p>
    <h1 className="text-3xl font-semibold my-4">Find an address</h1>
    <p className="mb-6">Search the demo address list by postcode or address. This does not claim a home, establish ownership or grant access to a home record.</p>
    <form onSubmit={search} className="flex flex-col gap-3 max-w-2xl">
      <label htmlFor="demo-address-query">Postcode or address</label>
      <input id="demo-address-query" className="ht-workspace-input" value={query} maxLength={160}
        onChange={event => changeQuery(event.target.value)} aria-describedby="demo-address-help" />
      <p id="demo-address-help" className="ht-workspace-muted">Include the flat number to find an exact home. Try BN1 02MQ or 114, Flat 2 North Street, Brighton for the supported claim rehearsal.</p>
      <button className="ht-workspace-primary self-start" disabled={loading} type="submit">{loading ? "Searching…" : "Find address"}</button>
    </form>
    {loading && <p role="status" className="mt-6">Searching the synthetic address list…</p>}
    {error && <p role="alert" className="ht-workspace-state mt-6">{error}</p>}
    {result && <section className="mt-6" aria-label="Address results">
      <p role="status">{result.matches.length === 0 ? "No matching demo addresses. Check the postcode, street or flat number and try again." :
        result.matches.length === 1 ? "One matching demo address. Check the full address below." :
          `${result.matches.length} matching demo addresses. Choose the exact address, including the flat number.`}</p>
      {result.truncated && <p className="my-3">More addresses match. Add a street or flat number to narrow your search.</p>}
      {result.matches.length > 1 && <ul className="flex flex-col gap-3 my-4">{result.matches.map(item => <li key={item.id}>
        <button type="button" className="ht-workspace-control text-left" aria-pressed={selected?.id === item.id}
          onClick={() => setSelected(item)}>{item.address} · {item.postcode}</button>
      </li>)}</ul>}
      {selected && <p role="status" className="ht-workspace-state">Selected for this lookup: {selected.address}, {selected.postcode}. No home record has been opened or changed.</p>}
      {selected?.id === CLAIM_SELECTION && <a className="ht-workspace-primary inline-block mt-4" href={CLAIM_PATH}>Claim this home</a>}
      {selected && selected.id !== CLAIM_SELECTION && <p className="mt-4">Claim rehearsal is available only for 114, Flat 2 North Street, Brighton · BN1 02MQ. This address remains lookup-only.</p>}
    </section>}
    <a className="ht-workspace-link inline-block mt-8" href="/demo">Open Maya’s demo workspace</a>
  </main>;
}

export default function DemoAddressLookup() {
  return localAddressLookupEnabled() ? <AddressLookupForm /> : <Navigate to="/login" replace />;
}
