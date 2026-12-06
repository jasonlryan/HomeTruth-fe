import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { localAddressLookupEnabled } from "../utils/demoEntry";
import {
  claimRequest,
  useClaimSessionToken,
} from "../services/demoPropertyClaims";
import { Button, Panel } from "../components/homepage/HomeTruth";
import "./admin-property-claims.css";

function ClaimReview({ claim, token, onDecision }) {
  const [decision, setDecision] = useState("needs_more_evidence");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const proof = claim.evidence;
  const canApprove =
    claim.relationship_type === "tenant" &&
    claim.evidence_status === "submitted" &&
    proof?.synthetic === true &&
    proof?.restricted === true &&
    proof?.relationship_type === "tenant" &&
    Boolean(proof?.reference) &&
    new Date(claim.evidence_expires_at || proof?.expires_at).getTime() >
      Date.now();
  async function submit(event) {
    event.preventDefault();
    if (busy || !reason.trim() || (decision === "approved" && !canApprove))
      return;
    setBusy(true);
    setError("");
    try {
      const updated = await claimRequest(
        `/${encodeURIComponent(claim.id)}/review`,
        {
          token,
          method: "POST",
          body: { decision, reason: reason.trim() },
        },
      );
      onDecision(updated);
    } catch (failure) {
      setError(
        failure.status === 422
          ? "Approval requires current, independently supplied proof. Refresh the queue before trying again."
          : failure.status === 409
            ? "This claim has changed or was already decided. Refresh the queue."
            : failure.status === 403
              ? "Only the designated reviewer can decide claims. Self-review is forbidden."
              : "Couldn’t save the decision. Retry or refresh the queue.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel className="ht-panel ht-claim-review">
      <h2>
        {claim.applicant?.name || "Synthetic applicant"} ·{" "}
        {claim.relationship_type}
      </h2>
      <p>{claim.applicant?.email}</p>
      <p>
        {claim.address} · {claim.postcode}
      </p>
      <p>
        Status:{" "}
        {claim.status === "needs_more_evidence"
          ? "More evidence requested"
          : "Awaiting review"}
      </p>
      <h3>Restricted synthetic proof</h3>
      {proof ? (
        <dl>
          <dt>Proof reference</dt>
          <dd>{proof.reference}</dd>
          <dt>Relationship supported</dt>
          <dd>{proof.relationship_type}</dd>
          <dt>Valid from</dt>
          <dd>{proof.valid_from || "Not supplied"}</dd>
          <dt>Valid until</dt>
          <dd>
            {proof.valid_to ||
              proof.expires_at ||
              claim.evidence_expires_at ||
              "Not supplied"}
          </dd>
          <dt>Provenance</dt>
          <dd>
            {proof.provenance === "server_generated_synthetic_tenancy_v1"
              ? "Controlled demo tenancy fixture"
              : "Synthetic fixture"}
          </dd>
          <dt>Evidence status</dt>
          <dd>{claim.evidence_status}</dd>
        </dl>
      ) : (
        <p>No proof available. {claim.missing_evidence}</p>
      )}
      {!canApprove && (
        <p>
          Approval is unavailable without current role-specific synthetic proof.
        </p>
      )}
      {claim.review_reason && (
        <p>Previous review reason: {claim.review_reason}</p>
      )}
      <form onSubmit={submit}>
        <label htmlFor={`decision-${claim.id}`}>Decision</label>
        <select
          id={`decision-${claim.id}`}
          value={decision}
          disabled={busy}
          onChange={(event) => setDecision(event.target.value)}
        >
          <option value="needs_more_evidence">Request more evidence</option>
          <option value="approved" disabled={!canApprove}>
            Approve scoped summary access
          </option>
          <option value="rejected">Reject</option>
        </select>
        <label htmlFor={`reason-${claim.id}`}>Review reason (required)</label>
        <textarea
          id={`reason-${claim.id}`}
          value={reason}
          maxLength={500}
          required
          disabled={busy}
          onChange={(event) => setReason(event.target.value)}
        />
        <Button
          type="submit"
          disabled={
            busy || !reason.trim() || (decision === "approved" && !canApprove)
          }
        >
          {busy ? "Saving decision…" : "Save review decision"}
        </Button>
        {error && <p role="alert">{error}</p>}
      </form>
    </Panel>
  );
}

export function PropertyClaimsQueue({ token }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    claimRequest("/review-queue", { token, signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted)
          setResult(
            Array.isArray(data?.claims)
              ? { claims: data.claims }
              : { error: 0 },
          );
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ error: error.status ?? 0 });
      });
    return () => controller.abort();
  }, [token, attempt]);
  return (
    <section className="ht-ui ht-admin-overview">
      <header>
        <h1>Property claim reviews</h1>
        <Link to="/admin">Back to admin tools</Link>
      </header>
      <p>
        Synthetic demo only. Review independently supplied proof before granting
        the applicant’s minimal claim summary. Approval does not establish
        ownership, household membership or access to private property records.
      </p>
      <Button
        variant="secondary"
        onClick={() => setAttempt((value) => value + 1)}
      >
        Refresh queue
      </Button>
      {message && <p role="status">{message}</p>}
      {!result && <p role="status">Loading private review queue…</p>}
      {result?.error !== undefined && (
        <p role="alert">
          {result.error === 403
            ? "This account is not the designated demo reviewer. An admin role alone does not grant review access."
            : result.error === 401
              ? "Sign in again to access the private review queue."
              : result.error === 404
                ? "Synthetic claim review is unavailable in this environment."
                : "Couldn’t load the review queue. Use Refresh queue to retry."}
        </p>
      )}
      {result?.claims?.length === 0 && <p>No claims awaiting review.</p>}
      {result?.claims?.map((claim) => (
        <ClaimReview
          key={claim.id}
          claim={claim}
          token={token}
          onDecision={(updated) => {
            setMessage(
              `Decision saved: ${updated.status.replaceAll("_", " ")}.`,
            );
            setAttempt((value) => value + 1);
          }}
        />
      ))}
    </section>
  );
}

export default function AdminPropertyClaims() {
  const { user } = useAuth();
  const token = useClaimSessionToken(user?.token);
  if (localAddressLookupEnabled() && !token)
    return (
      <section className="ht-ui ht-admin-overview">
        <h1>Property claim reviews</h1>
        <p role="alert">
          Your session changed. Sign in again before reviewing private claims.
        </p>
        <Link to="/login">Sign in</Link>
      </section>
    );
  return localAddressLookupEnabled() ? (
    <PropertyClaimsQueue key={token} token={token} />
  ) : (
    <section className="ht-ui ht-admin-overview">
      <h1>Property claim reviews</h1>
      <p>Synthetic claim review is unavailable in this environment.</p>
    </section>
  );
}
