import React, { useState, useEffect, useRef } from "react";
import api from "../api/api";
import { Button, Panel } from "./homepage/HomeTruth";
import "./sourceReview.css";
const approval = {
  comparison: "Save my choice",
  claim: "Save private request",
  transfer: "Add service check",
  item: "Save reminder",
  event: "Add alert check",
  plan: "Prepare private draft",
  preference: "Apply selected settings",
  aggregate: "Queue programme review",
};
const labels = {
  home: "Review home suggestions",
  shortlist: "Compare annual charges",
  exchange: "Review missing service records",
  programme: "Review campaign metrics",
};
function Fields({ c, op }) {
  const v = c.value || {};
  const field = (name, label, type = "text", required = true) => (
    <label>
      {label}
      <input
        name={name}
        type={type}
        required={required}
        maxLength={600}
        defaultValue={v[name] || ""}
      />
    </label>
  );
  if (op === "defer") return field("reviewOn", "Review on", "date");
  if (op === "edit")
    return (
      <label>
        Next step
        <input name="title" defaultValue={c.title} required maxLength={180} />
      </label>
    );
  if (["dismiss", "dispute"].includes(op)) return field("reason", "Reason");
  if (op === "preview")
    return field("recipient", "Intended recipient (simulation only)");
  if (op === "share")
    return (
      <>
        <p>{v.preview.recipient} will see only this text</p>
        <blockquote>
          {v.preview.scope} · {v.preview.priorities}
        </blockquote>
        <label>
          <input type="checkbox" name="confirm" required /> I approve this
          preview for this recipient
        </label>
      </>
    );
  if (op === "withdraw") return <p>Stop using these settings for this home.</p>;
  if (op === "confirm")
    return (
      <>
        {field("proof", "Evidence confirming damage")}
        {c.values.choices?.length > 0 && (
          <label>
            Link to a reviewed observation (optional)
            <select name="association">
              <option value="">Keep separate</option>
              {c.values.choices.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </>
    );
  if (op === "close") return field("result", "How did the check end?");
  switch (c.origin) {
    case "comparison":
      return (
        <>
          <label>
            Keep on my shortlist
            <select name="choice" required defaultValue="">
              <option value="">Choose a listing</option>
              {c.values.pair.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          {field("reason", "Why this listing?")}
        </>
      );
    case "claim":
      return c.value ? (
        field("reply", "Reply received")
      ) : (
        <p>Save a prompt for the service record. Nothing will be sent.</p>
      );
    case "plan":
      return (
        <>
          {field("scope", "Scope")}
          {field("priorities", "Priorities")}
          {field("budget", "Budget (private)", "text", false)}
          {field("constraints", "Constraints (private)", "text", false)}
        </>
      );
    case "preference":
      return (
        <>
          {Object.entries(c.values.prefs)
            .filter(([, value]) => value)
            .map(([key, value]) => (
              <label key={key}>
                <input type="checkbox" name={key} />{" "}
                {key.endsWith("tone") ? "Tone" : "Format"} · {value}
              </label>
            ))}
          <label>
            <input type="checkbox" name="confirm" required /> Use my selection
            on this home only
          </label>
        </>
      );
    case "item":
      return c.value ? (
        <>
          {field("date", "Date of care", "date")}
          {field("result", "What was done?")}
        </>
      ) : (
        field("due", "Remind me on", "date")
      );
    case "transfer":
      return c.value ? (
        <>
          {field(
            "date",
            "Service date (leave blank if unknown)",
            "date",
            false,
          )}
          {field("proof", "Source of date", "text", false)}
        </>
      ) : null;
    case "event":
      return c.value ? field("observation", "What did you observe?") : null;
    case "aggregate":
      return c.value
        ? field("result", "Programme decision")
        : field("reason", "Reason to investigate");
    default:
      return null;
  }
}
function Card({ c, save, busy }) {
  const [op, set] = useState("");
  const form = useRef(null);
  useEffect(() => {
    if (op) form.current?.querySelector("input,select,button")?.focus();
  }, [op]);
  const v = c.value;
  const button = (label, name, immediate = false) => (
    <Button
      key={name}
      disabled={busy}
      type="button"
      variant="secondary"
      onClick={() => (immediate ? save(c, name, {}) : set(name))}
    >
      {label}
    </Button>
  );
  const submit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    if (d.choice) d.choice = Number(d.choice);
    for (const key of ["confirm", "communication_tone", "communication_style"])
      if (d[key]) d[key] = true;
    if (op === "share") d.token = c.token;
    save(c, op, d);
  };
  return (
    <article>
      <small>
        {c.scope} · {c.verb} · {c.progress || c.status}{" "}
        {c.reviewOn && " · " + c.reviewOn}
      </small>
      <h3>{c.title}</h3>
      <p>{c.why}</p>
      {c.origin === "event" && c.receivedAt && <p>Received {c.receivedAt}</p>}
      {v && (
        <>
          <p>
            {v.prompt} {v.reply} {v.result} {v.reason} {v.state} {v.observation}{" "}
            {v.linked && "Linked to the reviewed concern"} {v.proof} {v.due}{" "}
            {v.performed} {v.date}{" "}
            {v.choice && c.values.pair.find((x) => x.id === v.choice)?.label}
          </p>
          {v.scope && (
            <>
              <p>
                {v.scope} · {v.priorities}
              </p>
              <p>
                Private · {v.budget} {v.constraints}
              </p>
              {v.disclosures.map((x) => (
                <p key={x.at}>
                  Simulated disclosure to {x.recipient} · {x.scope} ·{" "}
                  {x.priorities}
                </p>
              ))}
            </>
          )}
          {v.selected && (
            <p>
              {v.withdrawnAt
                ? "Withdrawn"
                : Object.values(v.selected).join(" · ") +
                  " until " +
                  v.expires.slice(0, 10)}
            </p>
          )}
        </>
      )}
      {op ? (
        <form onSubmit={submit} ref={form}>
          <Fields c={c} op={op} />
          <Button disabled={busy} type="submit">
            {op === "approve"
              ? approval[c.origin]
              : op === "share"
                ? "Confirm simulated disclosure"
                : "Save"}
          </Button>
          {button("Cancel", "")}
        </form>
      ) : c.status === "available" ? (
        button("Review", "review", true)
      ) : c.status === "pending" ? (
        <>
          {c.clarification ? (
            <p>{c.clarification}</p>
          ) : (
            button(approval[c.origin], "approve")
          )}
          {["edit", "defer", "dismiss", "dispute"].map((x) =>
            button(x[0].toUpperCase() + x.slice(1), x),
          )}
        </>
      ) : c.status !== "approved" ? (
        button("Reconsider", "reconsider", true)
      ) : c.progress !== "planned" ? null : c.origin === "plan" ? (
        <>
          {button("Amend brief", "save")}
          {button("Preview sharing", "preview")}
          {v.preview && button("Review disclosure", "share")}
        </>
      ) : c.origin === "preference" ? (
        button("Withdraw", "withdraw")
      ) : c.origin === "event" && v.state !== "suspected" ? (
        <>
          {v.state === "observed" && button("Confirm damage", "confirm")}
          {button("Close check", "close")}
        </>
      ) : (
        button(
          {
            claim: "Record reply",
            item: "Record care",
            transfer: "Record service date",
            event: "Record observation",
            aggregate: "Record decision",
          }[c.origin],
          "save",
        )
      )}
    </article>
  );
}
export default function SourceReview({ context, onChange, campaignName }) {
  const [data, set] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [open, show] = useState(false);
  const status = useRef(null),
    seq = useRef(0);
  const key = JSON.stringify(context);
  async function load(c, decision, details) {
    const n = ++seq.current;
    setBusy(true);
    setError("");
    try {
      const r = await api.post("/api/action-review", {
        ...JSON.parse(key),
        ...(c
          ? { key: c.key, id: c.id, revision: c.revision, decision, details }
          : {}),
      });
      if (n !== seq.current) return;
      set(r.data.data);
      if (decision) {
        if (["approve", "close", "save"].includes(decision)) onChange?.();
        status.current?.focus();
      }
    } catch (e) {
      if (n === seq.current) {
        set(null);
        setError(e.response?.data?.message || "Review unavailable. Try again.");
      }
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }
  useEffect(() => {
    set(null);
    show(false);
    setError("");
    const invalidate = () => {
      seq.current++;
    };
    const refresh = () => load();
    if (context.area === "home" || context.area === "exchange") refresh();
    window.addEventListener("focus", refresh);
    return () => {
      invalidate();
      window.removeEventListener("focus", refresh);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const alerts =
    data?.cards.filter(
      (c) =>
        c.origin === "event" &&
        !c.value &&
        ["available", "pending"].includes(c.status),
    ) || [];
  if (
    !data?.cards.length &&
    !data?.notes.length &&
    !error &&
    ["home", "exchange"].includes(context.area)
  )
    return null;
  return (
    <Panel className="ht-panel ht-centre-section ht-source-review">
      <div aria-live="polite" role="status" tabIndex={-1} ref={status}>
        {busy
          ? "Checking sources…"
          : error || alerts.map((c) => <p key={c.key}>{c.why}</p>)}
      </div>
      <Button
        disabled={busy}
        onClick={() => {
          if (!open) {
            set(null);
            load();
          }
          show(!open);
        }}
      >
        {open
          ? "Hide suggestions"
          : campaignName
            ? "Review campaign metrics · " + campaignName
            : labels[context.area]}
      </Button>
      {open && data && (
        <>
          {data.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          {!data.cards.length && !data.notes.length && (
            <p>No suggestions to review.</p>
          )}
          {data.cards.map((c) => (
            <Card
              key={c.key + ":" + c.revision}
              c={c}
              save={load}
              busy={busy}
            />
          ))}
        </>
      )}
    </Panel>
  );
}
