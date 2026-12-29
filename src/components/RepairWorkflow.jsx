import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { repairRecord } from "../api/api";
import { Button, Status } from "./homepage/HomeTruth";
import "./repair.css";

export function RepairLink({ propertyId, taskId }) {
  if (
    !propertyId ||
    !taskId ||
    process.env.REACT_APP_QUOTE_SIMULATOR_ENABLED !== "true"
  )
    return null;
  return (
    <Link
      className="ht-workspace-link"
      to={`/control-centre?propertyId=${propertyId}&repair=${taskId}`}
    >
      Open repair record
    </Link>
  );
}
const label = (v) => v.replaceAll("_", " ");
const date = (v) =>
  v
    ? new Date(v.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Date unknown";
const money = (v, c) => (c === "GBP" ? "£" + v : c + " " + v);
const last = (list) => list?.[list.length - 1];
function Input({
  name,
  title,
  type = "text",
  optional = false,
  options,
  value,
}) {
  const props = { name, required: !optional, defaultValue: value ?? "" };
  return (
    <label className="ht-field">
      <span>
        {title}
        {optional ? " (optional)" : ""}
      </span>
      {options ? (
        <select {...props}>
          <option value="">Choose…</option>
          {options.map((o) => (
            <option key={o.id ?? o} value={o.id ?? o}>
              {o.name ?? label(o)}
            </option>
          ))}
        </select>
      ) : type === "area" ? (
        <textarea {...props} rows="3" />
      ) : (
        <input {...props} type={type} />
      )}
    </label>
  );
}
function Form({ children, submit, onSave }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        for (const k of [
          "visitId",
          "invoiceId",
          "sourceId",
          "documentId",
          "page",
          "supersedes",
        ])
          if (k in data) data[k] = Number(data[k]) || null;
        onSave(data);
      }}
    >
      {children}
      <Button type="submit">{submit}</Button>
    </form>
  );
}
function Source({ s, required = false }) {
  return (
    <Input
      title="Private evidence"
      name="sourceId"
      optional={!required}
      options={s.sources.map((d) => ({
        id: d.id,
        name: `${d.name} · p. ${d.page} · ${d.text.slice(0, 45)}`,
      }))}
    />
  );
}
function Library({ s, save }) {
  return (
    <details>
      <summary>Review or add private evidence</summary>
      {s.sources.map((d) => (
        <details key={d.id}>
          <summary>
            {d.name} · p. {d.page} · {date(d.date)}
          </summary>
          <blockquote>{d.text}</blockquote>
        </details>
      ))}
      <p>
        Save a short page from a PDF already linked to this home. Only you can
        use it here.
      </p>
      <Form submit="Save evidence page" onSave={(d) => save("source", d)}>
        <Input name="documentId" title="Home document" options={s.documents} />
        <Input name="page" title="Page" type="number" value="1" />
        <Input name="date" title="Document date" type="date" optional />
      </Form>
    </details>
  );
}
function Review({ s, save, initial = false }) {
  const [kind, setKind] = useState(initial ? "observation" : "recorded_work");
  return (
    <Form
      submit={initial ? "Confirm this observation" : "Save reviewed account"}
      onSave={(d) => {
        const passage = initial
          ? s.passage
          : s.sources.find((x) => x.id === d.sourceId).passage;
        save("review", {
          concernId: s.choices.find((c) => c.id === s.selected)?.concernId,
          review: {
            passage,
            kind,
            assertion: d.assertion,
            ...(initial ? { title: d.title } : {}),
            basis: d.basis,
            decision: d.decision || "confirmed",
            eventDate: d.date || null,
            expectedRevision: 0,
            author: d.author
              ? { status: "passage_attributed", name: d.author }
              : { status: "unknown" },
            ...(kind === "inspection_observation"
              ? { testedScope: d.scope, limits: d.limits }
              : {}),
          },
        });
      }}
    >
      {initial ? (
        <Input name="title" title="Repair name" />
      ) : (
        <>
          <Source s={s} required />
          <label className="ht-field">
            Record type
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="recorded_work">Recorded work</option>
              <option value="inspection_observation">Inspection</option>
            </select>
          </label>
          <Input
            name="decision"
            title="Review"
            options={["confirmed", "disputed"]}
          />
        </>
      )}
      <Input
        name="assertion"
        title={
          initial ? "What did the survey say?" : "What does the source report?"
        }
        type="area"
      />
      <Input name="author" title="Author named in the source" optional />
      <Input name="date" title="Event date" type="date" optional />
      {kind === "inspection_observation" && (
        <>
          <Input name="scope" title="What was tested?" />
          <Input name="limits" title="What remains unknown?" />
        </>
      )}
      <Input name="basis" title="Basis for your review" />
    </Form>
  );
}
function Request({ s, save }) {
  const r = last(s.requests),
    p = r?.outbound_payload,
    delivery = last(s.deliveries);
  const [edit, setEdit] = useState(!r);
  if (!s.choices.length) return <Review s={s} save={save} initial />;
  if (edit)
    return (
      <Form
        submit="Preview request"
        onSave={(d) =>
          save("draft", {
            ...d,
            selection: s.selected || d.selection,
            include: !!d.include,
          })
        }
      >
        {!s.selected && (
          <Input
            name="selection"
            title="Reviewed observation"
            options={s.choices.map((c) => ({
              id: c.id,
              name:
                c.assertion +
                (s.choices.length > 1 ? " · " + c.concernId.slice(0, 8) : ""),
            }))}
            value={s.choices.length === 1 ? s.choices[0].id : ""}
          />
        )}
        <Input name="name" title="Provider" value={p?.recipient.name} />
        <Input
          name="email"
          title="Contact email"
          type="email"
          value={p?.recipient.email}
        />
        <Input
          name="message"
          title="What would you like quoted?"
          type="area"
          value={p?.message}
        />
        <label>
          <input
            type="checkbox"
            name="include"
            defaultChecked={!!p?.observation}
          />{" "}
          Include the survey passage shown above
        </label>
        <p>No files are attached. Changes need fresh approval.</p>
      </Form>
    );
  return (
    <>
      <Status tone="neutral" appearance="pill">
        {s.status === "ambiguous" ? "Delivery unknown" : s.status}
      </Status>
      <h3>Contractor preview</h3>
      <div className="repair-note">
        <strong>{p.recipient.name}</strong>
        <p>{p.recipient.email}</p>
        <p>{p.message}</p>
        {p.observation && <blockquote>{p.observation}</blockquote>}
      </div>
      {!p.observation && <p>The survey stays private.</p>}
      {s.status !== "ambiguous" && (
        <Button variant="secondary" onClick={() => setEdit(true)}>
          Edit request
        </Button>
      )}
      {s.status === "draft" && (
        <Button
          onClick={() =>
            save("approve", { selection: s.selected, revision: r.revision })
          }
        >
          Approve this preview
        </Button>
      )}
      {["approved", "failed", "ambiguous"].includes(s.status) && (
        <Form
          submit={
            s.status === "ambiguous"
              ? "Record checked result"
              : "Simulate delivery"
          }
          onSave={(d) =>
            save(s.status === "ambiguous" ? "reconcile" : "dispatch", {
              ...d,
              deliveryId: delivery?.id,
              revision: r.revision,
            })
          }
        >
          <Input
            name="outcome"
            title="Simulated result"
            options={[
              "sent",
              "failed",
              ...(s.status === "ambiguous"
                ? []
                : [{ id: "ambiguous", name: "unknown" }]),
            ]}
          />
        </Form>
      )}
      <details>
        <summary>Request history</summary>
        {s.requests.map((x) => (
          <article key={x.id}>
            Revision {x.revision} · {x.approved_at ? "Approved" : "Draft"} ·{" "}
            {x.recipient_snapshot.name} · {x.recipient_snapshot.email}
            <p>{x.scope}</p>
            {x.outbound_payload.observation && (
              <blockquote>{x.outbound_payload.observation}</blockquote>
            )}
            {s.deliveries
              .filter((d) => d.revision === x.revision)
              .map((d) => (
                <p key={d.id}>
                  Simulation · {d.outcome}
                  {d.reconciled_outcome && " → " + d.reconciled_outcome}
                </p>
              ))}
          </article>
        ))}
      </details>
    </>
  );
}
function Quotes({ s, save }) {
  const r = last(s.requests),
    q = last(s.quotes);
  return (
    <>
      <h3>{r.recipient_snapshot.name}</h3>
      <p>Requested · {r.scope}</p>
      {s.quotes.map((x) => {
        const decision = s.decisions.find(
          (d) => d.quotation_version_id === x.id,
        );
        return x.unavailable ? (
          <p key={x.id}>Quotation evidence unavailable</p>
        ) : (
          <article key={x.id}>
            <strong>
              {x.external_reference} · {money(x.amount, x.currency)}
            </strong>
            <p>
              {x.provider_snapshot.name} · {label(x.origin)} ·{" "}
              {x !== q ? "Superseded" : decision?.decision || "Proposal only"}
            </p>
            <p>{x.scope}</p>
            <p>Excluded · {x.exclusions || "Unknown"}</p>
            <p>VAT · {x.vat_statement || "Unknown"}</p>
            <p>
              Issued {date(x.issued_on)} · Valid until {date(x.valid_until)}{" "}
              {x.valid_until &&
                x.issued_on &&
                " · " +
                  Math.round(
                    (Date.parse(x.valid_until) - Date.parse(x.issued_on)) /
                      86400000,
                  ) +
                  " days"}
              {x.valid_until && x.valid_until < s.today && "· Expired"}
            </p>
            {decision ? (
              <p>
                {date(decision.decided_at)} · {decision.basis}
              </p>
            ) : (
              x === q &&
              x.request_revision === r.revision && (
                <Form
                  submit="Record decision"
                  onSave={(d) => save("decision", { quoteId: x.id, ...d })}
                >
                  <p>
                    Record an agreement made elsewhere. A visit still needs
                    separate confirmation.
                  </p>
                  <Input
                    title="Decision"
                    name="decision"
                    options={["accepted", "declined"]}
                  />
                  <Input title="Decision date" name="date" type="date" />
                  <Input title="How was it agreed?" name="basis" />
                </Form>
              )
            )}
          </article>
        );
      })}
      <details open={!q}>
        <summary>
          {q ? "Record a revised quotation" : "Record quotation"}
        </summary>
        <Form
          submit="Save quotation"
          onSave={(d) =>
            save("quote", {
              ...d,
              synthetic: !!d.synthetic,
              providerId: r.provider_contact_id,
              revision: r.revision,
            })
          }
        >
          <Input
            title="Reply or external exchange reference"
            name="reference"
          />
          <Source s={s} />
          <Input title="Proposed work" name="scope" type="area" />
          <Input title="Exclusions" name="exclusions" optional />
          <Input title="Total" name="amount" />
          <Input
            title="Currency"
            name="currency"
            options={["GBP", "EUR", "USD"]}
            value="GBP"
          />
          <Input title="VAT statement" name="vat" optional />
          <Input title="Issued" name="issued" type="date" optional />
          <Input title="Valid until" name="valid" type="date" optional />
          {s.status === "sent" && (
            <label>
              <input type="checkbox" name="synthetic" /> Label this reply as
              simulated
            </label>
          )}
        </Form>
      </details>
    </>
  );
}
function Work({ o, s, save }) {
  const visits = o.visits.map((v) => ({
    id: v.id,
    name: `Visit ${v.id} · ${date(last(v.events).scheduled_on)} · ${last(v.events).state}`,
  }));
  return (
    <>
      {o.events.map((e) => (
        <p key={e.id}>
          {date(e.effective_on)} · {label(e.state)} · {e.basis}
        </p>
      ))}
      <h3>Visits</h3>
      {!visits.length && <p>No visit arranged.</p>}
      {o.visits.map((v) => (
        <article key={v.id}>
          <strong>
            Visit {v.id} {v.item_visit_id && "· Linked to service history"}
          </strong>
          {v.events.map((e) => (
            <p key={e.id}>
              {date(e.scheduled_on)} · {e.state} · {e.basis}
            </p>
          ))}
        </article>
      ))}
      <details>
        <summary>Arrange or update a visit</summary>
        <Form
          submit="Save visit"
          onSave={(d) =>
            save("visit", {
              ...d,
              ...s.itemVisits
                .filter((v) => v.itemVisitId === d.itemVisit)
                .map(({ itemId, itemVisitId }) => ({ itemId, itemVisitId }))[0],
            })
          }
        >
          {visits.length > 0 && (
            <Input
              name="visitId"
              title="Existing visit · leave blank for a new visit"
              options={visits}
              optional
            />
          )}
          {!!s.itemVisits.length && (
            <Input
              name="itemVisit"
              title="Link an existing item visit"
              options={s.itemVisits.map((v) => ({
                id: v.itemVisitId,
                name: `Item ${v.itemId} · ${date(v.date)} · ${v.status}`,
              }))}
              optional
            />
          )}
          <Input
            name="state"
            title="Visit status"
            options={[
              "proposed",
              "confirmed",
              "rescheduled",
              "missed",
              "cancelled",
              "attended",
            ]}
          />
          <Input name="date" type="date" title="Visit date (UK local)" />
          <Input name="basis" title="How do you know?" />
        </Form>
      </details>
      <details>
        <summary>Record progress or reopen work</summary>
        <Form submit="Record progress" onSave={(d) => save("work", d)}>
          <Input
            name="state"
            title="Work status"
            options={[
              "in_progress",
              "partial",
              "reported_complete",
              "cancelled",
            ]}
          />
          <Input name="date" type="date" title="Work date" />
          <Input name="basis" title="Who reported what?" type="area" />
        </Form>
      </details>
      <h3>Work and inspections</h3>
      <p>Each test covers only what was checked. The concern stays open.</p>
      {o.links
        .filter((l) => !l.record)
        .map((l, i) => (
          <p key={i}>Earlier evidence changed or is unavailable.</p>
        ))}
      {s.records.map((a) => (
        <article key={a.revisionId}>
          <strong>
            {label(a.kind)} · {date(a.eventDate)}
          </strong>
          <p>{a.assertion}</p>
          <p>
            {a.author.name || "Author unknown"} · {a.documentName} ·{" "}
            {date(a.sourceDate)}
          </p>
          {a.limits && (
            <p>
              Tested · {a.testedScope}
              <br />
              Limits · {a.limits}
            </p>
          )}
          {a.disputed ? (
            "Disputed"
          ) : o.links.some((l) => l.record?.revisionId === a.revisionId) ? (
            "Linked to this order"
          ) : (
            <Form
              submit="Link to this order"
              onSave={(d) => save("evidence", { ...d, recordId: a.revisionId })}
            >
              {!!visits.length && (
                <Input
                  title="Related visit"
                  name="visitId"
                  options={visits}
                  optional
                />
              )}
            </Form>
          )}
        </article>
      ))}
      <details>
        <summary>Review a work or inspection source</summary>
        <Review s={s} save={save} />
      </details>
      <details>
        <summary>
          Follow-up check ·{" "}
          {o.reminder ? date(o.reminder.due_date) : "No date chosen"}
        </summary>
        <Form submit="Save check" onSave={(d) => save("check", d)}>
          <Input
            title="Check date"
            name="date"
            type="date"
            value={o.reminder?.due_date}
          />
        </Form>
      </details>
    </>
  );
}
function Costs({ o, s, save }) {
  const invoices = o.invoices.filter((i) => !i.unavailable && !i.superseded);
  return (
    <>
      <h3>Private costs</h3>
      <p>These entries record money handled elsewhere.</p>
      {["invoice", "payment"].map((type) => {
        const bill = type === "invoice",
          rows = bill ? o.invoices : o.payments;
        return (
          <section key={type}>
            {rows.map((x) =>
              x.unavailable ? (
                <p key={x.id}>Evidence unavailable</p>
              ) : (
                <article key={x.id}>
                  <strong>
                    {x.provider_reference} · {money(x.amount, x.currency)}
                  </strong>
                  <p>
                    {date(x.issued_on || x.paid_on)} · {x.kind || "Invoice"} ·{" "}
                    {rows.some((y) => y.supersedes_id === x.id)
                      ? "Superseded"
                      : x.status}
                  </p>
                  <p>{x.source_basis}</p>
                  {bill && !x.superseded && (
                    <strong>
                      {x.remaining == null
                        ? "Payment unknown"
                        : x.remaining.startsWith("-")
                          ? money(x.remaining.slice(1), x.currency) +
                            " overpaid"
                          : money(x.remaining, x.currency) + " remaining"}
                    </strong>
                  )}
                  {bill && x.amount !== o.amount && (
                    <p>The invoice differs from the authorised total.</p>
                  )}
                </article>
              ),
            )}
            {(bill || invoices.length > 0) && (
              <details>
                <summary>
                  {bill ? "Record invoice" : "Record payment, credit or refund"}
                </summary>
                <Form
                  submit={bill ? "Save invoice" : "Save payment record"}
                  onSave={(d) =>
                    save(type, {
                      ...d,
                      currency: o.currency,
                      providerEmail: o.provider_snapshot.email,
                    })
                  }
                >
                  {!bill && (
                    <>
                      <Input
                        title="Invoice"
                        name="invoiceId"
                        options={invoices.map((i) => ({
                          id: i.id,
                          name: i.provider_reference,
                        }))}
                      />
                      <Input
                        title="Entry type"
                        name="kind"
                        options={["payment", "credit", "refund"]}
                      />
                    </>
                  )}
                  {!!rows.length && (
                    <Input
                      title="Correct a previous entry"
                      name="supersedes"
                      options={rows
                        .filter(
                          (x) =>
                            !x.unavailable &&
                            !rows.some((y) => y.supersedes_id === x.id),
                        )
                        .map((x) => ({ id: x.id, name: x.provider_reference }))}
                      optional
                    />
                  )}
                  <Input title="Provider reference" name="reference" />
                  <Input title={"Amount in " + o.currency} name="amount" />
                  <Input
                    title={bill ? "Invoice date" : "Transaction date"}
                    name="date"
                    type="date"
                  />
                  <Input
                    title="Evidence status"
                    name="status"
                    options={["reported", "evidenced", "disputed", "reversed"]}
                  />
                  <Source s={s} />
                  <Input title="What supports this entry?" name="basis" />
                </Form>
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}
const tabs = ["Request", "Quotation", "Work & visits", "Costs"];
export default function RepairWorkflow({ propertyId, taskId, home }) {
  const [s, set] = useState(null),
    [tab, open] = useState(0),
    [error, fail] = useState(""),
    [busy, pending] = useState(false),
    [notice, say] = useState("");
  const retry = useRef(null),
    lock = useRef(false),
    heading = useRef(null);
  useEffect(() => {
    let active = true;
    repairRecord(propertyId, taskId)
      .then((data) => {
        if (active) {
          set(data);
          open(
            data.status === "ambiguous"
              ? 0
              : data.orders?.length
                ? 2
                : data.quotes?.length
                  ? 1
                  : 0,
          );
        }
      })
      .catch(() => {
        if (active) fail("This repair or its survey evidence is unavailable.");
      });
    return () => {
      active = false;
    };
  }, [propertyId, taskId]);
  async function save(action, fields) {
    if (lock.current) return;
    lock.current = true;
    pending(true);
    fail("");
    say("");
    const payload = { action, version: s.version, ...fields },
      fingerprint = JSON.stringify(payload);
    if (retry.current?.fingerprint !== fingerprint)
      retry.current = { fingerprint, key: window.crypto.randomUUID() };
    const key = retry.current.key;
    if (payload.review) payload.review.idempotencyKey = key;
    try {
      const result = await repairRecord(propertyId, taskId, {
        ...payload,
        key,
      });
      set(result);
      retry.current = null;
      if (action === "decision" && fields.decision === "accepted") open(2);
      say(
        action === "check"
          ? "Check saved in Control centre."
          : "Saved to this repair.",
      );
    } catch (e) {
      if ([401, 403, 404, 409].includes(e.response?.status)) set(null);
      fail(
        e.response?.data?.message ||
          "Couldn’t confirm the result. Retry the same entry safely.",
      );
    } finally {
      pending(false);
      lock.current = false;
      heading.current?.focus();
    }
  }
  const order = last(s?.orders),
    active = s?.choices.find((c) => c.id === s.selected);
  return (
    <main className="ht-workspace-page repair">
      <Link
        className="ht-workspace-link"
        to={`/control-centre?propertyId=${propertyId}`}
      >
        ← Control centre · {home}
      </Link>
      <header>
        <p>Private home record</p>
        <h1>Repair record</h1>
        {s?.status === "sent" && tab === 0 && (
          <Button variant="secondary" onClick={() => open(1)}>
            Review quotation
          </Button>
        )}
        <p>
          Owner recorded · Simulations never contact a provider, book work or
          move money.
        </p>
      </header>
      {!s && !error && <p role="status">Checking the survey…</p>}
      {s && (
        <>
          <aside className="repair-note">
            <strong>{active?.assertion || "Survey finding"}</strong>
            <blockquote>{s.text}</blockquote>
            <Link
              className="ht-workspace-link"
              to={`/documents?propertyId=${propertyId}&followUp=${taskId}`}
            >
              Open survey passage
            </Link>
          </aside>
          {s.legacy?.map((q) => (
            <details key={q.requestId}>
              <summary>
                Earlier simulation · request {q.requestId} · {q.status}
              </summary>
              {q.proposal && (
                <p>
                  {q.proposal.scope} ·{" "}
                  {money(q.proposal.amount, q.proposal.currency)}
                </p>
              )}
              <p>
                This earlier simulation is separate from the current quotation
                and authorisation.
              </p>
            </details>
          ))}
          <nav aria-label="Repair stages">
            {tabs.map((t, i) => (
              <button
                type="button"
                key={t}
                aria-current={tab === i ? "step" : undefined}
                disabled={
                  busy ||
                  (i > 0 && (!s.selected || s.status === "ambiguous")) ||
                  (i > 1 && !order)
                }
                onClick={() => {
                  open(i);
                  say("");
                  fail("");
                }}
              >
                {t}
              </button>
            ))}
          </nav>
        </>
      )}
      <div ref={heading} tabIndex={-1}>
        {error && (
          <p role="alert">
            {error}{" "}
            {!s && (
              <Button onClick={() => window.location.reload()}>
                Reload record
              </Button>
            )}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </div>
      {s && (
        <fieldset
          disabled={busy}
          key={
            s.version +
            ":" +
            tab +
            ":" +
            s.records.length +
            ":" +
            s.choices.length
          }
        >
          {s.selected && tab > 0 && <Library s={s} save={save} />}
          {tab === 0 && <Request s={s} save={save} />}
          {tab === 1 && <Quotes s={s} save={save} />}
          {tab > 1 &&
            s.orders.map((o) =>
              o.unavailable ? (
                <p key={o.id}>Order evidence unavailable</p>
              ) : (
                <section key={o.id}>
                  <h2>
                    {o.provider_snapshot.name} · {money(o.amount, o.currency)}
                  </h2>
                  <p>{o.agreed_terms.scope}</p>
                  <p>Excluded · {o.agreed_terms.exclusions || "Unknown"}</p>
                  <p>
                    {label(o.agreed_terms.origin)} · Order {o.id}
                  </p>
                  {o !== order && <strong>Superseded order</strong>}
                  {tab === 2 ? (
                    <fieldset
                      disabled={
                        o !== order || last(o.events)?.state === "cancelled"
                      }
                    >
                      <Work
                        o={o}
                        s={s}
                        save={(a, d) => save(a, { ...d, orderId: o.id })}
                      />
                    </fieldset>
                  ) : (
                    <Costs
                      o={o}
                      s={s}
                      save={(a, d) => save(a, { ...d, orderId: o.id })}
                    />
                  )}
                </section>
              ),
            )}
        </fieldset>
      )}
    </main>
  );
}
