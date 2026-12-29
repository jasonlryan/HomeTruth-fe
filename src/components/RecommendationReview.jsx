import { useEffect, useState, useRef } from "react";
import { listRecommendations, reviewRecommendation } from "../api/api";
import { Button, Panel } from "./homepage/HomeTruth";
import "./recommendations.css";

function Proposal({ earlier, row, submit, busy }) {
  const [mode, setMode] = useState("");
  if (row.status === "blocked") return <p role="status">{row.title}</p>;
  const open = row.status === "pending";
  const send = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (values.dueDate === "") values.dueDate = null;
    if ("after" in values) values.after = Number(values.after) || null;
    submit(row, mode, values);
  };
  return (
    <article className="ht-rec">
      <small>
        {row.source}
        {row.page ? ` · Page ${row.page}` : ""} · {row.verb} · {row.status}
      </small>
      <h3>{row.title}</h3>
      <p>
        {row.method}
        {row.dueDate ? " · Due " + row.dueDate : ""}
      </p>
      {row.reason !== row.title && <p>{row.reason}</p>}
      {row.rationale && <p>{row.rationale}</p>}
      {row.excerpt && (
        <details>
          <summary>Read the source passage</summary>
          <blockquote>{row.excerpt}</blockquote>
        </details>
      )}
      {row.clarification && <p role="status">{row.clarification}</p>}
      {row.waiting && <p role="status">{row.waiting}</p>}
      {row.reviewOn && <p>Review on {row.reviewOn}</p>}
      {open && (
        <p>
          Approval adds one follow-up for this home. Nothing is sent or booked.
        </p>
      )}
      {mode ? (
        <form onSubmit={send}>
          {mode === "edit" ? (
            <>
              <label>
                Action title
                <input
                  name="title"
                  required
                  maxLength={180}
                  defaultValue={row.title}
                />
              </label>
              {(earlier.length > 0 || row.after) && (
                <label>
                  Wait for an earlier action
                  <select name="after" defaultValue={row.after || ""}>
                    <option value="">No prerequisite</option>
                    {row.after && !earlier.some((r) => r.id === row.after) && (
                      <option value={row.after}>
                        Keep existing prerequisite
                      </option>
                    )}
                    {earlier.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Due date (optional)
                <input
                  name="dueDate"
                  type="date"
                  defaultValue={row.dueDate || ""}
                />
              </label>
            </>
          ) : mode === "defer" ? (
            <label>
              Review date
              <input name="reviewOn" type="date" required />
            </label>
          ) : (
            <label>
              {mode === "dismiss"
                ? "Why set this aside?"
                : "What do you dispute?"}
              <input name="reason" maxLength={500} required />
            </label>
          )}
          <div>
            <Button type="submit" disabled={busy}>
              {mode === "edit"
                ? "Save for review"
                : mode === "defer"
                  ? "Defer review"
                  : mode === "dismiss"
                    ? "Dismiss suggestion"
                    : "Record dispute"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setMode("")}
              disabled={busy}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : open ? (
        <div>
          <Button
            disabled={busy || !!row.clarification || !!row.waiting}
            onClick={() => submit(row, "approve")}
          >
            Approve follow-up
          </Button>
          {["Edit", "Defer", "Dismiss", "Dispute"].map((t) => (
            <Button
              key={t}
              disabled={busy}
              variant="secondary"
              onClick={() => setMode(t.toLowerCase())}
            >
              {t}
            </Button>
          ))}
        </div>
      ) : (
        <Button
          disabled={busy}
          variant="secondary"
          onClick={() => submit(row, "reconsider")}
        >
          Reconsider
        </Button>
      )}
    </article>
  );
}
export default function RecommendationReview({ home, onApproved }) {
  const [rows, setRows] = useState([]),
    [attempt, reload] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    let current = true;
    const refresh = () => {
      if (current) {
        reload((v) => v + 1);
      }
    };
    window.addEventListener("focus", refresh);
    Promise.resolve()
      .then(() => listRecommendations(home))
      .then((data) => {
        if (current) setRows(data);
      })
      .catch(() => {
        if (current) {
          setRows([]);
          setError("Could not load suggestions.");
        }
      });
    return () => {
      current = false;
      window.removeEventListener("focus", refresh);
    };
  }, [home, attempt]);
  async function submit(row, decision, values = {}) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await reviewRecommendation(home, row.id, {
        revision: row.revision,
        decision,
        ...values,
      });
      if (alive.current && decision === "approve") onApproved?.();
    } catch (e) {
      if (alive.current)
        setError(
          e.response?.data?.message ||
            "Review unavailable. Check the latest version.",
        );
    } finally {
      if (alive.current) {
        setBusy(false);
        setRows([]);
        reload((v) => v + 1);
      }
    }
  }
  const pending = rows.filter(
    (r) =>
      r.status === "pending" ||
      r.status === "blocked" ||
      (r.status === "deferred" &&
        r.reviewOn <= new Date().toISOString().slice(0, 10)),
  );
  const others = rows.filter(
    (r) => !pending.includes(r) && r.status !== "approved",
  );
  if (!pending.length && !others.length && !error) return null;
  const card = (row) => (
    <Proposal
      key={row.id + "-" + row.revision}
      earlier={rows.filter((r) => r.id < row.id && r.status === "pending")}
      row={row}
      submit={submit}
      busy={busy}
    />
  );
  return (
    <Panel className="ht-panel ht-centre-section" aria-label="Recommendations">
      <h2 className="ht-centre-heading">Recommendations</h2>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              reload((v) => v + 1);
            }}
          >
            Retry
          </button>
        </p>
      )}
      {pending.map(card)}
      {!!others.length && (
        <details>
          <summary>Set aside ({others.length})</summary>
          {others.map(card)}
        </details>
      )}
    </Panel>
  );
}
