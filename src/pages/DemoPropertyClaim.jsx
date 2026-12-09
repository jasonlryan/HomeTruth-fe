import { useEffect, useRef, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { localAddressLookupEnabled } from "../utils/demoEntry";
import {
  claimRequest,
  CLAIM_PATH,
  CLAIM_SELECTION,
  useClaimSessionToken,
} from "../services/demoPropertyClaims";
import "../components/workspace.css";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function PropertyClaimJourney() {
  const { user, loading } = useAuth();
  const sessionToken = useClaimSessionToken(user?.token);
  const [params, setParams] = useSearchParams();
  const storedKey =
    sessionToken && user?.id
      ? `demo-property-claim:${user.id}:demo-brighton:456`
      : null;
  const savedClaim = storedKey ? sessionStorage.getItem(storedKey) : null;
  const claimId =
    params.get("claim") ||
    (savedClaim && uuid.test(savedClaim) ? savedClaim : null);
  const selection = params.get("selection");
  const identity = `${user?.id}:${sessionToken}`;
  const current = useRef(identity);
  current.current = identity;
  const [view, setView] = useState(null);
  const [role, setRole] = useState("tenant");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    setView(null);
    setError("");
    setBusy(false);
    if (
      !sessionToken ||
      !claimId ||
      !uuid.test(claimId) ||
      selection !== CLAIM_SELECTION
    )
      return;
    const controller = new AbortController();
    const owner = identity;
    setBusy(true);
    (async () => {
      try {
        const receipt = await claimRequest(`/${claimId}`, {
          token: sessionToken,
          signal: controller.signal,
        });
        let summary = null;
        if (receipt.status === "approved") {
          try {
            summary = await claimRequest(`/${claimId}/access`, {
              token: sessionToken,
              signal: controller.signal,
            });
          } catch (err) {
            if (!controller.signal.aborted && current.current === owner)
              setError(err.message);
          }
        }
        if (!controller.signal.aborted && current.current === owner)
          setView({ owner, receipt, summary });
      } catch (err) {
        if (!controller.signal.aborted && current.current === owner) {
          if (
            err.status === 404 &&
            storedKey &&
            sessionStorage.getItem(storedKey) === claimId
          ) {
            sessionStorage.removeItem(storedKey);
          }
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted && current.current === owner)
          setBusy(false);
      }
    })();
    return () => controller.abort();
  }, [claimId, selection, identity, sessionToken, storedKey, refresh]);
  const receipt = view?.owner === identity ? view.receipt : null;
  const summary = view?.owner === identity ? view.summary : null;
  const submit = async (event) => {
    event.preventDefault();
    if (busy || !sessionToken) return;
    const owner = identity;
    setBusy(true);
    setError("");
    try {
      const data = await claimRequest("", {
        token: sessionToken,
        method: "POST",
        body: {
          address_selection_id: CLAIM_SELECTION,
          relationship_type: role,
        },
      });
      if (current.current !== owner) return;
      if (!uuid.test(data.id))
        throw new Error("The claim receipt was unavailable. Please try again.");
      if (storedKey) sessionStorage.setItem(storedKey, data.id);
      setParams({ selection: CLAIM_SELECTION, claim: data.id });
      setRefresh((value) => value + 1);
    } catch (err) {
      if (current.current === owner) setError(err.message);
    } finally {
      if (current.current === owner) setBusy(false);
    }
  };
  useEffect(() => {
    if (!sessionToken || !claimId || !uuid.test(claimId)) return;
    const refreshStatus = () => {
      if (document.visibilityState !== "hidden")
        setRefresh((value) => value + 1);
    };
    window.addEventListener("focus", refreshStatus);
    document.addEventListener("visibilitychange", refreshStatus);
    return () => {
      window.removeEventListener("focus", refreshStatus);
      document.removeEventListener("visibilitychange", refreshStatus);
    };
  }, [sessionToken, claimId]);
  if (loading) return <p role="status">Checking your session…</p>;
  if (selection !== CLAIM_SELECTION)
    return (
      <main className="ht-workspace-page">
        <h1>Choose a supported demo address</h1>
        <a href="/demo?to=address-lookup">Return to address lookup</a>
      </main>
    );
  const returnPath =
    claimId && uuid.test(claimId)
      ? `${CLAIM_PATH}&claim=${claimId}`
      : CLAIM_PATH;
  return (
    <main className="ht-workspace-page font-brand">
      <p>Synthetic demo · Private property claim</p>
      <h1 className="text-3xl my-4">Confirm your connection to this home</h1>
      <p className="ht-workspace-state">
        114, Flat 2 North Street, Brighton · BN1 02MQ
      </p>
      <p className="my-4">
        Synthetic claims are private to you and the designated reviewer.
        Selecting an address grants no access.
      </p>
      {!sessionToken ? (
        <section>
          <p>Log in to continue with this exact flat.</p>
          <a
            className="ht-workspace-primary inline-block my-4"
            href={`/login?redirect=${encodeURIComponent(returnPath)}`}
          >
            Log in to continue this claim
          </a>
        </section>
      ) : (
        <>
          <p>
            Signed in as {user.email || user.name || "your account"}. Submit
            only for this account.
          </p>
          <a
            className="ht-workspace-link"
            href={`/login?switch=1&redirect=${encodeURIComponent(CLAIM_PATH)}`}
          >
            Switch demo account
          </a>
          {claimId && !uuid.test(claimId) ? (
            <p role="alert">
              Invalid claim link. Return to the address lookup.
            </p>
          ) : !claimId ? (
            <form
              onSubmit={submit}
              className="flex flex-col gap-4 my-6 max-w-xl"
            >
              <label htmlFor="claim-relationship">
                Your relationship to this exact home
              </label>
              <select
                id="claim-relationship"
                className="ht-workspace-input"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="tenant">Tenant</option>
                <option value="owner">Owner</option>
              </select>
              <p>
                Available synthetic proof is attached automatically. Maya has
                tenancy proof for this flat; an owner claim may stay pending
                without current owner proof.
              </p>
              <button
                className="ht-workspace-primary self-start"
                disabled={busy}
              >
                Submit private claim
              </button>
            </form>
          ) : null}
          {busy && <p role="status">Checking your private claim…</p>}
          {error && (
            <p role="alert" className="ht-workspace-state">
              {error}{" "}
              {claimId && (
                <a className="ht-workspace-link" href={CLAIM_PATH}>
                  Return to this flat
                </a>
              )}
            </p>
          )}
          {claimId && uuid.test(claimId) && (
            <div className="flex gap-4 my-4">
              <button
                className="ht-workspace-control"
                disabled={busy}
                onClick={() => setRefresh((value) => value + 1)}
              >
                Refresh claim status
              </button>
              <a className="ht-workspace-link" href={returnPath}>
                Save or bookmark this status link
              </a>
            </div>
          )}
          {receipt && (
            <section
              aria-label="Your claim status"
              className="ht-workspace-state"
            >
              <h2>
                Your {receipt.relationship_type} claim:{" "}
                {receipt.status?.replaceAll("_", " ")}
              </h2>
              <p>
                Evidence:{" "}
                {receipt.evidence_status === "submitted"
                  ? "Synthetic proof attached automatically"
                  : receipt.evidence_status || "missing"}
              </p>
              {receipt.missing_evidence && <p>{receipt.missing_evidence}</p>}
              {receipt.review_reason && (
                <p>Reviewer’s reason: {receipt.review_reason}</p>
              )}
              {receipt.status === "pending" && (
                <p>Your claim is waiting for review.</p>
              )}
            </section>
          )}
          {summary && (
            <section
              aria-label="Approved scoped summary"
              className="ht-workspace-state my-4"
            >
              <h2>Approved · scoped synthetic tenancy summary</h2>
              <p>
                {summary.address} · {summary.postcode}
              </p>
              <p>
                Relationship: {summary.relationship_type}. Property type:{" "}
                {summary.property?.property_type}.
              </p>
              <p>
                Tenancy validity: {summary.tenancy?.valid_from} to{" "}
                {summary.tenancy?.valid_to}.
              </p>
              <p>
                This receipt grants this limited summary only. It does not
                establish ownership, household membership or access to private
                facts, documents or another resident’s records.
              </p>
            </section>
          )}
        </>
      )}
      <a
        className="ht-workspace-link inline-block mt-8"
        href="/demo?to=address-lookup"
      >
        Return to address lookup
      </a>
    </main>
  );
}
export default function DemoPropertyClaim() {
  return localAddressLookupEnabled() ? (
    <PropertyClaimJourney />
  ) : (
    <Navigate to="/login" replace />
  );
}
