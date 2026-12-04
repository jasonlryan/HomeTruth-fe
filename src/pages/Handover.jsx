import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  getPropertyRecords,
  getHandoverWorkspace,
  previewHandover,
  createHandoverOffer,
  readHandoverOffer,
  acceptHandoverOffer,
  withdrawHandoverOffer,
  downloadHandoverDocument,
  authoriseOwnHandover,
  releaseHandoverDocument,
  approveHandoverField,
} from "../api/api";
import PageTitle from "../components/PageTitle";
import { Button, Panel, Status } from "../components/homepage/HomeTruth";
import "../components/workspace.css";
import "./handover.css";

const same = (a, b) => String(a) === String(b);
const newKey = () =>
  window.crypto?.randomUUID?.() ||
  `handover-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const denied = (failure) =>
  [401, 403, 404, 410].includes(failure?.response?.status);
const fieldText = (field) =>
  typeof field.value === "string" || typeof field.value === "number"
    ? String(field.value)
    : field.value?.text ||
      field.value?.name ||
      field.value?.description ||
      (field.value?.amount != null
        ? `${field.value.currency || "GBP"} ${field.value.amount}`
        : "Recorded field");

// Keep private values in memory only. Recheck on return and regularly while open.
function useCurrentRead(load, poll = true) {
  const [state, setState] = useState({ data: null, error: "" });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    let controller;
    let active = true;
    const check = () => {
      controller?.abort();
      setState({ data: null, error: "" });
      if (document.visibilityState === "hidden") return;
      controller = new AbortController();
      const request = controller;
      load(request.signal)
        .then((data) => {
          if (active && !request.signal.aborted) setState({ data, error: "" });
        })
        .catch((failure) => {
          if (active && !request.signal.aborted)
            setState({
              data: null,
              error: denied(failure)
                ? "This handover is unavailable to your account."
                : "Couldn’t check this handover. Try again.",
            });
        });
    };
    check();
    const interval = poll ? setInterval(check, 15000) : null;
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(interval);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [load, revision, poll]);
  return { ...state, refresh };
}

export function HandoverFields({ fields = [], onOpenDocument, busy }) {
  return (
    <ul className="ht-handover-fields">
      {fields.map((field) => (
        <li key={field.id || field.fieldRevisionId}>
          <p>
            <strong>
              {field.kind === "cost"
                ? "Disclosed cost"
                : field.kind === "document"
                  ? "Document"
                  : field.kind === "care"
                    ? "Care instructions"
                    : "Completed work"}
            </strong>
          </p>
          <p>{fieldText(field)}</p>
          <p className="ht-workspace-muted">
            {field.attributions
              ?.map((actor) =>
                typeof actor === "string"
                  ? actor
                  : actor.label || actor.name || actor.displayName || "Owner",
              )
              .join(", ") || "Owner"}{" "}
            ·{" "}
            {field.verification === "source_available" &&
            field.kind === "document"
              ? "shared document version available"
              : "owner-reported"}
          </p>
          {field.kind === "document" && onOpenDocument && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => onOpenDocument(field)}
            >
              Open shared document
            </Button>
          )}
          {field.evidenceStatus === "unavailable" && (
            <p className="ht-workspace-muted">
              Supporting evidence is no longer available. This statement is
              owner-reported.
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function HandoverReceipt({ propertyId, offer, userId, onChange }) {
  return (
    <Receipt
      key={`${userId}:${propertyId}:${offer.id}`}
      {...{ propertyId, offer, userId, onChange }}
    />
  );
}
function Receipt({ propertyId, offer, userId, onChange }) {
  const load = useCallback(
    (signal) => readHandoverOffer(propertyId, offer.id, signal),
    [propertyId, offer.id],
  );
  const current = useCurrentRead(load);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const key = useRef(newKey());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function accept() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await acceptHandoverOffer(propertyId, offer.id, key.current);
      if (mounted.current) {
        current.refresh();
        onChange?.();
      }
    } catch (failure) {
      if (mounted.current) {
        current.refresh();
        setError(
          denied(failure)
            ? "This offer can no longer be accepted."
            : "Couldn’t accept this offer. Retry uses the same request.",
        );
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function openDocument(field) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const blob = await downloadHandoverDocument(
        propertyId,
        offer.id,
        field.id || field.fieldRevisionId,
      );
      if (!mounted.current) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = field.value?.name || "shared-document";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (mounted.current) {
        current.refresh();
        setError(
          "This document is no longer available. Its access has been checked again.",
        );
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  const status = current.data?.status || offer.status;
  const pending = offer.status === "pending" && !current.data;
  return (
    <Panel aria-label="Incoming home handover">
      <h2>Your home handover</h2>
      <Status tone="neutral" appearance="pill">
        {status}
      </Status>
      {pending ? (
        <>
          <p>
            An offer is waiting for this account. Its contents stay private
            until you accept and HomeTruth checks your incoming relationship.
          </p>
          <Button pending={busy} onClick={accept}>
            Accept handover
          </Button>
        </>
      ) : (
        <>
          {!current.data && !current.error && (
            <p role="status">Checking your current access…</p>
          )}
          {current.error && <p role="alert">{current.error}</p>}
          {current.data?.status === "withdrawn" && (
            <p>
              This handover was withdrawn. Its contents are no longer available.
            </p>
          )}
          {current.data?.status === "accepted" && (
            <>
              <HandoverFields
                fields={current.data.fields}
                onOpenDocument={openDocument}
                busy={busy}
              />
              {!current.data.fields?.length && (
                <p>No statements are currently available.</p>
              )}
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <Button variant="text" onClick={current.refresh} disabled={busy}>
        Check current access
      </Button>
    </Panel>
  );
}

function ReviewedSelection({ propertyId, selection, onSent }) {
  const [preview, setPreview] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const key = useRef(newKey()),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    setPreview(null);
    setError("");
    const controller = new AbortController();
    previewHandover(propertyId, selection, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setPreview(value);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "Couldn’t prepare the current preview. Check the selection again.",
          );
      });
    return () => {
      alive.current = false;
      controller.abort();
    };
  }, [propertyId, selection]);
  async function send() {
    if (busy || !preview || preview.omitted?.length || !preview.fields?.length)
      return;
    setBusy(true);
    setError("");
    try {
      await createHandoverOffer(propertyId, {
        ...selection,
        previewToken: preview.previewToken,
        idempotencyKey: key.current,
      });
      if (alive.current) onSent();
    } catch (failure) {
      if (alive.current) {
        const changed = denied(failure) || failure?.response?.status === 409;
        if (changed) setPreview(null);
        setError(
          changed
            ? "Authority or selected records changed. Prepare a new preview before sharing."
            : "Couldn’t create the offer. Retry uses the same request.",
        );
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  return (
    <section
      className="ht-handover-review"
      aria-label="Exact recipient preview"
    >
      <h3>What the incoming owner will receive</h3>
      {!preview && !error && (
        <p role="status">Checking each selected revision and its authority…</p>
      )}
      {preview && (
        <>
          <HandoverFields fields={preview.fields} />
          {preview.omitted?.length > 0 && (
            <p role="alert">
              Some fields are no longer eligible. Change the selection and
              review again.
            </p>
          )}
          <p>
            Only the fields and document versions listed above are included. The
            recipient must sign in and accept before access begins.
          </p>
          {preview.fields.some((field) => field.kind === "document") && (
            <p>
              Selected documents are shared in full and may include amounts or
              personal details, even when a separate cost field is off.
            </p>
          )}
          <p>
            Withdrawal stops future access here. A recipient may already have
            exported a copy.
          </p>
          <Button
            pending={busy}
            disabled={
              !preview.fields?.length || Boolean(preview.omitted?.length)
            }
            onClick={send}
          >
            Share this selection once
          </Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function OwnStatementAuthority({ propertyId, onChange }) {
  const [acknowledged, setAcknowledged] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const key = useRef(newKey());
  async function authorise() {
    if (!acknowledged || busy) return;
    setBusy(true);
    setError("");
    try {
      await authoriseOwnHandover(propertyId, key.current);
      onChange();
    } catch {
      setError("Couldn’t record your authority. Nothing has been shared.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel>
      <h2>Authority for your own statements</h2>
      <label className="ht-handover-choice">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
        />
        <span>
          I authorise handover of my own attributed statements for this home.
          Sharing another person’s statement or a document needs separate
          authority.
        </span>
      </label>
      <Button disabled={!acknowledged} pending={busy} onClick={authorise}>
        Record my handover authority
      </Button>
      {error && <p role="alert">{error}</p>}
    </Panel>
  );
}

function DocumentRelease({ propertyId, field, recipientUserId, onReleased }) {
  const [acknowledged, setAcknowledged] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const key = useRef(newKey()),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function release() {
    if (!acknowledged || busy) return;
    setBusy(true);
    setError("");
    try {
      await releaseHandoverDocument(
        propertyId,
        field.id,
        Number(recipientUserId),
        key.current,
      );
      if (alive.current) onReleased();
    } catch {
      if (alive.current)
        setError(
          "Document release could not be recorded. You can remove this document and share independently authorised work.",
        );
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  return (
    <section
      className="ht-handover-review"
      aria-label={`Release ${fieldText(field)}`}
    >
      <h3>Release this document version</h3>
      <p>{fieldText(field)}</p>
      <p>
        The full document will be shared, including any amounts or personal
        details inside it.
      </p>
      <label className="ht-handover-choice">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
        />
        <span>
          I control this document version, have authority to release it to this
          recipient for the home handover, and have reviewed third-party
          details.
        </span>
      </label>
      <Button disabled={!acknowledged} pending={busy} onClick={release}>
        Authorise this document version
      </Button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function HandoverPicker({
  propertyId,
  workspace,
  statementId,
  recipientUserId,
  onRecipientChange,
  onChange,
}) {
  const statements =
    workspace.statements?.filter(
      (statement) => !statementId || same(statement.id, statementId),
    ) || [];
  const fields = statements.flatMap((statement) => statement.fields || []);
  const [recipient, setRecipient] = useState(() =>
    String(
      workspace.recipients?.find((person) => same(person.id, recipientUserId))
        ?.id ||
        (workspace.recipients?.length === 1 ? workspace.recipients[0].id : ""),
    ),
  );
  const [selected, setSelected] = useState(() =>
    fields
      .filter(
        (field) =>
          field.eligible &&
          field.defaultSelected &&
          ["work", "care"].includes(field.kind),
      )
      .map((field) => field.id),
  );
  const [review, setReview] = useState(null);
  const [releases, setReleases] = useState([]);
  const selectedDocuments = fields.filter(
    (field) =>
      field.kind === "document" && selected.some((id) => same(id, field.id)),
  );
  const hasRelease = (field) =>
    releases.includes(`${recipient}:${field.id}`) ||
    field.releasedRecipientUserIds?.some((id) => same(id, recipient));
  const [sent, setSent] = useState(false);
  function changeSelection(id, checked) {
    setReview(null);
    setSent(false);
    setSelected((current) =>
      checked ? [...current, id] : current.filter((value) => !same(value, id)),
    );
  }
  return (
    <Panel aria-label="Prepare a home handover">
      <h2>Choose what to pass on</h2>
      <p>
        Share selected completed work and care with a named incoming owner. Cost
        and documents require separate choices and authority.
      </p>
      <label className="ht-field">
        Incoming owner
        <select
          aria-label="Incoming owner"
          className="ht-workspace-input"
          value={recipient}
          onChange={(event) => {
            setRecipient(event.target.value);
            onRecipientChange?.(event.target.value);
            setReview(null);
            setSent(false);
          }}
        >
          <option value="">Choose a recipient</option>
          {workspace.recipients?.map((person) => (
            <option key={person.id} value={person.id}>
              {person.label}
            </option>
          ))}
        </select>
      </label>
      {!workspace.recipients?.length && (
        <p>
          No eligible incoming owner is available. An address alone grants no
          access.
        </p>
      )}
      {!fields.length && (
        <p>
          No eligible recorded fields were found for this selection. Return to
          Ask to record completed work or choose another home record.
        </p>
      )}
      <fieldset>
        <legend>Exact fields to share</legend>
        <ul className="ht-handover-fields">
          {fields.map((field) => (
            <li key={field.id}>
              <label className="ht-handover-choice">
                <input
                  type="checkbox"
                  checked={selected.some((id) => same(id, field.id))}
                  disabled={!field.eligible}
                  onChange={(event) =>
                    changeSelection(field.id, event.target.checked)
                  }
                />
                <span>
                  <strong>{field.kind}</strong> · {fieldText(field)}
                  {!field.eligible && (
                    <span className="ht-workspace-muted">
                      {" "}
                      · Authority unavailable
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      {recipient &&
        selectedDocuments
          .filter((field) => !hasRelease(field))
          .map((field) => (
            <DocumentRelease
              key={`${recipient}:${field.id}`}
              propertyId={propertyId}
              field={field}
              recipientUserId={recipient}
              onReleased={() => {
                setReleases((current) => [
                  ...current,
                  `${recipient}:${field.id}`,
                ]);
                setReview(null);
              }}
            />
          ))}
      <Button
        variant="secondary"
        disabled={
          !recipient ||
          !selected.length ||
          selectedDocuments.some((field) => !hasRelease(field))
        }
        onClick={() => {
          setSent(false);
          setReview({
            recipientUserId: Number(recipient),
            purpose: "home_handover",
            fieldRevisionIds: selected,
          });
        }}
      >
        Review recipient preview
      </Button>
      {review && (
        <ReviewedSelection
          key={JSON.stringify(review)}
          propertyId={propertyId}
          selection={review}
          onSent={() => {
            setReview(null);
            setSent(true);
            onChange?.();
          }}
        />
      )}
      {sent && (
        <p role="status">
          Offer created. No access begins until the named recipient accepts.
        </p>
      )}
    </Panel>
  );
}

function ScopedHandoverPicker({
  workspace,
  statementId,
  statementIds,
  requireStatementSelection,
  ...props
}) {
  const [chosen, setChosen] = useState("");
  if (!requireStatementSelection || statementId)
    return (
      <HandoverPicker
        {...props}
        workspace={workspace}
        statementId={statementId}
      />
    );
  const candidates = workspace.statements.filter((statement) =>
    statementIds?.some((id) => same(id, statement.id)),
  );
  return (
    <Panel aria-label="Choose completed work">
      <h2>Choose the completed work</h2>
      {!candidates.length ? (
        <p>
          No matching completed work was found. Return to Ask and identify the
          record to share.
        </p>
      ) : (
        <label className="ht-field">
          Home record
          <select
            aria-label="Completed work"
            className="ht-workspace-input"
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
          >
            <option value="">Choose one record</option>
            {candidates.map((statement) => (
              <option key={statement.id} value={statement.id}>
                {fieldText(
                  statement.fields.find((field) => field.kind === "work") ||
                    statement.fields[0],
                )}
              </option>
            ))}
          </select>
        </label>
      )}
      {chosen && (
        <HandoverPicker
          key={chosen}
          {...props}
          workspace={workspace}
          statementId={chosen}
        />
      )}
    </Panel>
  );
}

function JointApproval({ propertyId, request, recipients, onChange }) {
  const [recipient, setRecipient] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const keys = useRef(new Map());
  const approved = request.approvedRecipientUserIds.some((id) =>
    same(id, recipient),
  );
  async function approve() {
    if (!recipient || approved || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!keys.current.has(recipient)) keys.current.set(recipient, newKey());
      await approveHandoverField(
        propertyId,
        request.field.id,
        Number(recipient),
        keys.current.get(recipient),
      );
      onChange();
    } catch {
      setError(
        "This revision could not be approved. Nothing else has been authorised.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel aria-label="Joint statement approval">
      <h2>Review your joint attribution</h2>
      <HandoverFields fields={[request.field]} />
      <label className="ht-field">
        Named recipient
        <select
          className="ht-workspace-input"
          aria-label="Joint statement recipient"
          value={recipient}
          onChange={(event) => setRecipient(event.target.value)}
        >
          <option value="">Choose a recipient</option>
          {recipients.map((person) => (
            <option key={person.id} value={person.id}>
              {person.label}
            </option>
          ))}
        </select>
      </label>
      {approved ? (
        <p>Already approved for this recipient and statement revision.</p>
      ) : (
        <Button disabled={!recipient} pending={busy} onClick={approve}>
          Approve this revision for this recipient
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </Panel>
  );
}

export function HomeHandover({
  propertyId,
  userId,
  statementId,
  recipientUserId,
  requireStatementSelection,
  statementIds,
  onRecipientChange,
}) {
  const load = useCallback(
    (signal) => getHandoverWorkspace(propertyId, signal, recipientUserId),
    [propertyId, recipientUserId],
  );
  const current = useCurrentRead(load, false);
  const [error, setError] = useState("");
  const [withdrawing, setWithdrawing] = useState(null);
  const withdrawalKeys = useRef(new Map());
  const incoming =
    current.data?.offers
      ?.filter((offer) => same(offer.recipientId, userId))
      .sort((first, second) => {
        const priority = { pending: 0, accepted: 1 };
        return (
          (priority[first.status] ?? 2) - (priority[second.status] ?? 2) ||
          Number(second.id) - Number(first.id)
        );
      }) || [];
  async function withdraw(id) {
    if (withdrawing) return;
    setWithdrawing(id);
    setError("");
    try {
      if (!withdrawalKeys.current.has(id))
        withdrawalKeys.current.set(id, newKey());
      await withdrawHandoverOffer(
        propertyId,
        id,
        withdrawalKeys.current.get(id),
      );
      current.refresh();
    } catch {
      setError(
        "Couldn’t withdraw this offer. Check current access and try again.",
      );
    } finally {
      setWithdrawing(null);
    }
  }
  return (
    <>
      {!current.data && !current.error && (
        <p role="status">Checking this home’s handover records…</p>
      )}
      {current.error && (
        <p role="alert">
          {current.error}{" "}
          <Button variant="text" onClick={current.refresh}>
            Try again
          </Button>
        </p>
      )}
      {current.data && (
        <>
          <p className="ht-workspace-muted">{current.data.property?.label}</p>
          {current.data.canManage &&
            current.data.hasHandoverAuthority === false && (
              <OwnStatementAuthority
                propertyId={propertyId}
                onChange={current.refresh}
              />
            )}
          {current.data.canManage &&
            current.data.hasHandoverAuthority !== false && (
              <ScopedHandoverPicker
                propertyId={propertyId}
                requireStatementSelection={requireStatementSelection}
                statementIds={statementIds}
                statementId={statementId}
                recipientUserId={recipientUserId}
                onRecipientChange={onRecipientChange}
                workspace={current.data}
                onChange={current.refresh}
              />
            )}
          {current.data.approvalRequests?.map((request) => (
            <JointApproval
              key={request.field.id}
              propertyId={propertyId}
              request={request}
              recipients={current.data.recipients}
              onChange={current.refresh}
            />
          ))}
          {incoming.map((offer) => (
            <HandoverReceipt
              key={offer.id}
              {...{ propertyId, offer, userId }}
              onChange={current.refresh}
            />
          ))}
          {!current.data.canManage && !incoming.length && (
            <Panel>
              <h2>No handover received</h2>
              <p>
                Joining this home does not give access to the previous
                household’s private history.
              </p>
            </Panel>
          )}
          {current.data.offers
            ?.filter((offer) => same(offer.senderId, userId))
            .map((offer) => (
              <Panel key={offer.id}>
                <h2>Outgoing offer</h2>
                <p>Status: {offer.status}</p>
                {["pending", "accepted"].includes(offer.status) && (
                  <Button
                    variant="secondary"
                    pending={same(withdrawing, offer.id)}
                    onClick={() => withdraw(offer.id)}
                  >
                    Withdraw offer
                  </Button>
                )}
              </Panel>
            ))}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export default function Handover() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const propertyId = params.get("propertyId");
  const statementId = params.get("statementId");
  const recipientUserId = params.get("recipientUserId");
  const requireStatementSelection = params.get("chooseStatement") === "1";
  const statementIds = params.get("statementIds")?.split(",") || [];
  const [homes, setHomes] = useState([]),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setHomes([]);
    if (!propertyId && user?.id)
      getPropertyRecords()
        .then((value) => {
          if (active) setHomes(value || []);
        })
        .catch(() => {
          if (active) setError("Couldn’t load your homes.");
        });
    return () => {
      active = false;
    };
  }, [propertyId, user?.id]);
  return (
    <div className="ht-workspace-page ht-handover">
      <header>
        <PageTitle>Home handover</PageTitle>
        <p>Pass on selected home records with clear attribution.</p>
        <Link
          className="ht-workspace-link"
          to={
            propertyId
              ? `/property-profile?propertyId=${encodeURIComponent(propertyId)}`
              : "/property-profile"
          }
        >
          Back to home record
        </Link>
      </header>
      {propertyId && /^[1-9]\d*$/.test(propertyId) ? (
        <HomeHandover
          key={JSON.stringify([
            user?.id,
            propertyId,
            statementId,
            recipientUserId,
            requireStatementSelection,
            statementIds,
          ])}
          propertyId={Number(propertyId)}
          userId={user?.id}
          statementId={statementId}
          recipientUserId={recipientUserId}
          requireStatementSelection={requireStatementSelection}
          statementIds={statementIds}
          onRecipientChange={(recipient) => {
            const next = new URLSearchParams(params);
            recipient
              ? next.set("recipientUserId", recipient)
              : next.delete("recipientUserId");
            setParams(next);
          }}
        />
      ) : (
        <Panel>
          <h2>Choose a home</h2>
          {homes.map((home) => (
            <Button
              variant="secondary"
              key={home.property.id}
              onClick={() => setParams({ propertyId: home.property.id })}
            >
              {home.currentAddress?.addressLine1 || `Home ${home.property.id}`}
            </Button>
          ))}
          {error && <p role="alert">{error}</p>}
        </Panel>
      )}
    </div>
  );
}
