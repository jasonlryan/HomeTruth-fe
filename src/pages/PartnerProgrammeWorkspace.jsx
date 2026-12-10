import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import PartnerEvidencePanel from "../components/PartnerEvidencePanel";
import HTGlyph from "../components/HTGlyph";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getPartnerProgramme,
  getPartnerProgrammeAudit,
  getPartnerProgrammes,
} from "../api/api";
import {
  auditActorLabel,
  capabilityLabel,
  programmeAccessState,
  roleLabel,
} from "../utils/partnerAccess";

const surface =
  "rounded-[var(--radius-lg)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)]";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)] px-4 py-2 text-sm text-[var(--color-text-default)] transition hover:border-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50";
const primaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-action-primary)] px-4 py-2 text-sm text-[var(--color-text-on-dark)] transition hover:bg-[var(--color-action-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50";

const statusClasses = {
  active: "border-[var(--color-success)] bg-[color-mix(in_srgb,var(--color-success)_9%,var(--color-surface-default))]",
  paused: "border-[var(--color-action-primary)] bg-[color-mix(in_srgb,var(--color-action-primary)_9%,var(--color-surface-default))]",
  closed: "border-[var(--color-border-default)] bg-[color-mix(in_srgb,var(--color-text-muted)_7%,var(--color-surface-default))]",
  inactive: "border-[var(--color-border-default)] bg-[var(--color-surface-default)]",
};

const formatDateTime = (input) =>
  input
    ? new Date(input).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

function AuditPanel({ entry, onClose }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getPartnerProgrammeAudit(entry.programme.id)
      .then((data) => {
        if (!cancelled) setEvents(data);
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.response?.data?.message || "Audit evidence could not be loaded.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entry.programme.id]);

  return (
    <section className={`${surface} mt-4 p-5`} aria-labelledby={`audit-${entry.programme.id}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-bold text-[var(--color-secondary)]">Reviewable evidence</p>
          <h3 id={`audit-${entry.programme.id}`} className="mt-1 text-lg font-bold text-[var(--color-text-default)]">Programme access audit</h3>
          <p className="mt-2 text-sm text-[var(--color-text-muted)]">Homeowner identifiers and arbitrary request metadata are excluded.</p>
        </div>
        <button type="button" className={secondaryButton} onClick={onClose}>Close audit</button>
      </div>
      {error && <div role="alert" className="mt-4 flex gap-2 rounded-[var(--radius-md)] border border-[var(--color-action-primary)] p-3 text-sm"><HTGlyph name="warning" size={17} />{error}</div>}
      {loading ? (
        <p className="mt-5 text-sm text-[var(--color-text-muted)]">Loading audit evidence…</p>
      ) : events.length ? (
        <ol className="mt-5 grid gap-3">
          {events.map((event) => (
            <li key={event.id} className="grid gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4 sm:grid-cols-[1fr_auto]">
              <div>
                <p className="font-bold text-[var(--color-text-default)]">{event.action.replaceAll(":", " · ").replaceAll("_", " ")}</p>
                <p className="mt-1 text-sm text-[var(--color-text-muted)]">{auditActorLabel(event.actorType)} · {event.resourceType.replaceAll("_", " ")} · {event.outcome}{event.reasonCode ? ` · ${event.reasonCode.replaceAll("_", " ")}` : ""}</p>
              </div>
              <time className="text-sm text-[var(--color-text-muted)]">{formatDateTime(event.occurredAt)}</time>
            </li>
          ))}
        </ol>
      ) : <p className="mt-5 text-sm text-[var(--color-text-muted)]">No access events have been recorded yet.</p>}
    </section>
  );
}

function ProgrammeAccessCard({ entry, selectedAudit, onAudit, onOpen, busy, expanded, onClose }) {
  const state = programmeAccessState(entry);
  const canAudit = entry.capabilities?.includes("audit:view");
  const canOpen = entry.capabilities?.includes("programme:view");
  return (
    <article className={`${surface} overflow-hidden`}>
      <div className="h-1 bg-ht-gradient-cool" />
      <div className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap gap-2">
              <span className={`rounded-[var(--radius-full)] border px-3 py-1 text-xs font-bold ${statusClasses[state.key] || statusClasses.inactive}`}>{state.label}</span>
              <span className="rounded-[var(--radius-full)] border border-[var(--color-border-default)] px-3 py-1 text-xs text-[var(--color-text-muted)]">{roleLabel(entry.role)}</span>
            </div>
            <h2 className="mt-3 text-xl font-bold text-[var(--color-text-default)]">{entry.programme?.name}</h2>
            <p className="mt-1 text-sm text-[var(--color-text-muted)]">{entry.partner?.name} · {entry.partner?.partnerType?.replaceAll("_", " ")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canOpen && <button type="button" className={primaryButton} aria-expanded={expanded} disabled={busy} onClick={() => expanded ? onClose() : onOpen(entry)}>{busy ? <HTGlyph name="refresh" size={16} className="animate-spin" /> : <HTGlyph name="building" size={16} />} {expanded ? "Close programme" : "Open programme"}</button>}
            {canAudit && <button type="button" className={secondaryButton} onClick={() => onAudit(selectedAudit ? null : entry)}><HTGlyph name="task" size={16} /> {selectedAudit ? "Hide audit" : "View audit"}</button>}
          </div>
        </div>

        {!state.operational && (
          <div className="mt-5 flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-action-primary)] bg-[color-mix(in_srgb,var(--color-action-primary)_8%,var(--color-surface-default))] p-4 text-sm text-[var(--color-text-default)]">
            <HTGlyph name="warning" className="mt-0.5 flex-none text-[var(--color-action-primary)]" size={18} /> Operational and reporting access is unavailable while this programme is not active.{canAudit ? " Your role can still review historical audit evidence." : " Historical audit remains limited to authorised programme managers and privacy auditors."}
          </div>
        )}

        {expanded && <>
          {state.operational && <PartnerEvidencePanel key={`${entry.programme.id}:${entry.role}`} entry={entry} loadOnOpen />}
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <section className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4">
              <HTGlyph name="consent" size={19} className="text-[var(--color-success)]" />
              <h3 className="mt-3 font-bold text-[var(--color-text-default)]">Current capabilities</h3>
              <ul className="mt-2 space-y-1 text-sm text-[var(--color-text-muted)]">
                {entry.capabilities?.length ? entry.capabilities.map((capability) => <li key={capability}>{capabilityLabel(capability)}</li>) : <li>No operational capabilities</li>}
              </ul>
            </section>
            <section className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4">
              <HTGlyph name="analytics" size={19} className="text-[var(--color-accent)]" />
              <h3 className="mt-3 font-bold text-[var(--color-text-default)]">{entry.capabilities?.includes("report:view") ? "Aggregate evidence" : "Metric definitions"}</h3>
              <p className="mt-2 text-sm leading-5 text-[var(--color-text-muted)]">{entry.capabilities?.includes("report:view") ? "Review consent-filtered monthly campaign evidence above." : "Review the definitions and privacy thresholds used for reporting."}</p>
            </section>
            <section className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4">
              <HTGlyph name="document-locked" size={19} className="text-[var(--color-secondary)]" />
              <h3 className="mt-3 font-bold text-[var(--color-text-default)]">Always excluded</h3>
              <p className="mt-2 text-sm leading-5 text-[var(--color-text-muted)]">Individual homeowner, property, document, task, profile, chat and event records.</p>
            </section>
          </div>

        </>}
        {selectedAudit && <AuditPanel entry={entry} onClose={() => onAudit(null)} />}
      </div>
    </article>
  );
}

export default function PartnerProgrammeWorkspace() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [programmes, setProgrammes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [auditId, setAuditId] = useState(null);
  const [error, setError] = useState("");
  const request = useRef(0);

  const openProgramme = useCallback(async (entry, version = ++request.current) => {
    setBusyId(entry.programme.id);
    setOpenId(null);
    setError("");
    try {
      // Listing an assignment is not authority to show its report. Recheck detail.
      const current = await getPartnerProgramme(entry.programme.id);
      if (version !== request.current) return;
      setProgrammes((items) => items.map((item) => item.programme.id === current.programme.id ? current : item));
      setOpenId(current.programme.id);
    } catch (requestError) {
      if (version !== request.current) return;
      const accessError = requestError.response?.data?.message || "Programme access is no longer available.";
      try {
        const current = await getPartnerProgrammes();
        if (version !== request.current) return;
        setProgrammes(current);
      } catch {
        // Keep the authoritative detail denial if refreshing access also fails.
      }
      if (version === request.current) setError(accessError);
    } finally {
      if (version === request.current) setBusyId(null);
    }
  }, []);

  const load = useCallback(async () => {
    const version = ++request.current;
    setLoading(true);
    setOpenId(null);
    setAuditId(null);
    setBusyId(null);
    setError("");
    try {
      const current = await getPartnerProgrammes();
      if (version !== request.current) return;
      setProgrammes(current);
      setLoading(false);
      const only = current.length === 1 ? current[0] : null;
      if (only?.role === "sponsor" && programmeAccessState(only).operational && only.capabilities?.includes("programme:view")) {
        await openProgramme(only, version);
      }
    } catch (requestError) {
      if (version !== request.current) return;
      setProgrammes([]);
      setError(requestError.response?.data?.message || "Partner programmes could not be loaded.");
    } finally {
      if (version === request.current) setLoading(false);
    }
  }, [openProgramme]);

  useEffect(() => {
    load();
    return () => { request.current += 1; };
  }, [load]);

  const closeProgramme = () => {
    request.current += 1;
    setBusyId(null);
    setOpenId(null);
  };
  const signOut = () => {
    request.current += 1;
    logout();
    navigate("/login", { replace: true });
  };
  const accountName = user?.name || [user?.first_name, user?.last_name].filter(Boolean).join(" ") || user?.email || "Signed-in account";

  return (
    <div className="min-h-screen bg-[color-mix(in_srgb,var(--color-accent)_4%,var(--color-surface-default))] text-[var(--color-text-default)]">
      <header className="border-b border-[var(--color-border-default)] bg-[var(--color-surface-default)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-8">
          <Link to="/" aria-label="HomeTruth home" className="shrink-0"><img src="/assets/homepage/brand/hometruth-logo.svg" alt="HomeTruth" className="h-8 w-auto" /></Link>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
            <Link to="/" className="underline underline-offset-4">Back to HomeTruth</Link>
            <span className="max-w-64 break-words text-[var(--color-text-muted)]">{accountName}</span>
            <button type="button" className={secondaryButton} onClick={signOut}>Sign out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-8 sm:py-10">
        <div className="flex flex-col gap-5 border-b border-[var(--color-border-default)] pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-bold text-[var(--color-secondary)]">HomeTruth for partners</p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Programme review</h1>
            <p className="mt-3 max-w-2xl leading-6 text-[var(--color-text-muted)]">Understand how people are using your programme, with consent-filtered group evidence.</p>
          </div>
          <button type="button" className={secondaryButton} onClick={load} disabled={loading}><HTGlyph name="refresh" size={17} className={loading ? "animate-spin" : ""} /> Refresh access</button>
        </div>

        {error && <div role="alert" className="mt-5 flex gap-2 rounded-[var(--radius-md)] border border-[var(--color-action-primary)] bg-[color-mix(in_srgb,var(--color-action-primary)_8%,var(--color-surface-default))] p-4 text-sm"><HTGlyph name="warning" size={18} className="text-[var(--color-action-primary)]" />{error}</div>}

        <section className="mt-6" aria-labelledby="assigned-programmes">
          <h2 id="assigned-programmes" className="text-xl font-bold text-[var(--color-text-default)]">Assigned programmes</h2>
          {loading ? (
            <div className={`${surface} mt-4 flex min-h-48 items-center justify-center text-[var(--color-text-muted)]`}><HTGlyph name="refresh" size={18} className="mr-2 animate-spin" /> Loading governed access</div>
          ) : programmes.length ? (
            <div className="mt-4 grid gap-5">{programmes.map((entry) => <ProgrammeAccessCard key={entry.programme.id} entry={entry} selectedAudit={auditId === entry.programme.id} onAudit={(selected) => setAuditId(selected?.programme.id || null)} onOpen={openProgramme} expanded={openId === entry.programme.id} onClose={closeProgramme} busy={busyId !== null} />)}</div>
          ) : (
            <div className={`${surface} mt-4 flex min-h-56 flex-col items-center justify-center p-8 text-center`}><HTGlyph name="document-locked" size={32} className="text-[var(--color-secondary)]" /><h3 className="mt-4 text-lg font-bold text-[var(--color-text-default)]">No partner programme access</h3><p className="mt-2 max-w-lg text-sm leading-6 text-[var(--color-text-muted)]">Your account has no active programme assignment. A HomeTruth operator must grant access to a verified account; administrator or homeowner status does not grant it automatically.</p></div>
          )}
        </section>
        <section className="mt-8 border-t border-[var(--color-border-default)] pt-5" aria-label="Privacy boundary">
          <h2 className="flex items-center gap-2 text-sm font-bold"><HTGlyph name="consent" size={18} className="text-[var(--color-success)]" /> Aggregate-only programme access</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--color-text-muted)]">Your access is assigned per programme. Reports exclude individual homeowner, property, document, task and conversation records. Access to one programme never grants access to another.</p>
        </section>
      </main>
    </div>
  );
}
