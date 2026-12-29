import SourceReview from "../components/SourceReview";
import { useCallback, useEffect, useRef, useState } from "react";
import { isLocalDemoOrigin } from "../utils/localDemo";
import HTGlyph from "./HTGlyph";
import SponsorReviewReport, { printableSponsorReport } from "./SponsorReviewReport";
import { isWaterPilot } from "./WaterPilotEvidence";
import { isDevicePilot } from "./DevicePilotEvidence";
import {
  exportPartnerEvidence,
  getPartnerEvidence,
  getPartnerEvidenceDefinitions,
} from "../api/api";

export const lastCompleteMonth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
};
const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] px-4 py-2 text-sm disabled:opacity-50";
const input =
  "min-h-11 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)] px-3 text-sm";

export default function PartnerEvidencePanel({ entry, loadOnOpen = false }) {
  const syntheticInsurer = isLocalDemoOrigin() && entry.programme.programmeKey === "kan25-insurer-preview-v1";
  const canView = entry.capabilities?.includes("report:view");
  const canExport = entry.capabilities?.includes("report:export");
  const reportingDefaults = entry.programme.reportingDefaults;
  const [initialMonth] = useState(() => {
    const configured = reportingDefaults?.month;
    if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(configured || '') && configured <= lastCompleteMonth()) {
      return configured;
    }
    const syntheticMonth = isLocalDemoOrigin() &&
      ["ht331-synthetic-evidence-v1", "kan25-insurer-preview-v1"].includes(entry.programme.programmeKey);
    return syntheticMonth ? "2026-10" : lastCompleteMonth();
  });
  const [month, setMonth] = useState(initialMonth);
  const [campaignId, setCampaignId] = useState("");
  const [report, setReport] = useState(null);
  const [definitions, setDefinitions] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [printDocument, setPrintDocument] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useRef(0);
  const defaultCampaignChosen = useRef(false);
  const filters = () => ({ month, ...(campaignId ? { campaignId } : {}) });

  useEffect(() => {
    let cancelled = false;
    getPartnerEvidenceDefinitions(entry.programme.id)
      .then((data) => {
        if (!cancelled) setDefinitions(data);
      })
      .catch(() => {
        if (!cancelled) setError("Metric definitions could not be loaded.");
      });
    return () => {
      cancelled = true;
      request.current += 1;
    };
  }, [entry.programme.id]);

  const clear = () => {
    request.current += 1;
    setLoading(false);
    setReport(null);
    setPrintDocument(null);
    setError("");
    setNotice("");
  };
  const load = useCallback(async (selectedFilters) => {
    const current = ++request.current;
    setLoading(true);
    setReport(null);
    setPrintDocument(null);
    setError("");
    setNotice("");
    try {
      const data = await getPartnerEvidence(entry.programme.id, selectedFilters);
      if (request.current !== current) return;
      if (!selectedFilters.campaignId && data.partitions)
        setCampaigns(data.partitions.map((partition) => partition.campaign));
      const supported = partition => isDevicePilot(partition.devicePilot) || isWaterPilot(partition.waterPilot);
      const preferredKey = reportingDefaults?.campaignKey || 'kan59-water-readiness-v1';
      const preferred = !defaultCampaignChosen.current && syntheticInsurer && !selectedFilters.campaignId &&
        data.partitions?.find(partition => partition.campaign?.campaignKey === preferredKey && supported(partition));
      if (data.state === "available" && data.partitions?.length) defaultCampaignChosen.current = true;
      if (preferred) {
        setCampaignId(String(preferred.campaign.id));
        setReport({ ...data, partitions: [preferred] });
      } else setReport(data);
    } catch (failure) {
      if (request.current === current)
        setError(
          failure.response?.data?.message ||
            "Evidence could not be loaded. Check your programme access and try again.",
        );
    } finally {
      if (request.current === current) setLoading(false);
    }
  }, [entry.programme.id, syntheticInsurer, reportingDefaults?.campaignKey]);
  useEffect(() => {
    if (loadOnOpen && canView) load({ month: initialMonth });
  }, [load, loadOnOpen, canView, initialMonth]);

  const download = async (print = false) => {
    const current = request.current;
    setPrintDocument(null);
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const data = await exportPartnerEvidence(entry.programme.id, filters());
      if (request.current !== current) return;
      if (data.state !== "available") {
        setReport(null);
        setPrintDocument(null);
        setError("Programme reporting awaits product and privacy approval. No report can be exported.");
        return;
      }
      if (print) {
        setReport(data);
        setPrintDocument(printableSponsorReport(data, data.definitions || definitions, syntheticInsurer));
        return;
      }
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `programme-evidence-${month}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setNotice(
        "Aggregate review pack downloaded. It contains current, consent-filtered evidence and definitions.",
      );
    } catch (failure) {
      if (request.current === current) {
        setReport(null);
        setPrintDocument(null);
        setError(
          failure.response?.data?.message ||
            "The review pack could not be exported.",
        );
      }
    } finally {
      setExporting(false);
    }
  };
  return (
    <section
      className="mt-5 border-t border-[var(--color-border-default)] pt-5"
      aria-label="Programme evidence"
    >
      <h3 className="text-lg font-bold text-[var(--color-text-default)]">
        Programme evidence
      </h3>
      <p className="mt-2 text-sm leading-6 text-[var(--color-text-muted)]">
        Review engagement by complete UTC calendar month and campaign. Small
        groups and small metric cells are protected. Individual records and
        programme-total rollups are excluded.
      </p>
      {canView && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">
            Calendar month
            <input
              className={input}
              type="month"
              value={month}
              max={lastCompleteMonth()}
              onChange={(event) => {
                clear();
                setMonth(event.target.value);
              }}
            />
          </label>
          <label className="grid gap-1 text-sm">
            Campaign
            <select
              className={input}
              value={campaignId}
              onChange={(event) => {
                clear();
                setCampaignId(event.target.value);
              }}
            >
              <option value="">All campaign partitions</option>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={button}
            onClick={() => load(filters())}
            disabled={loading || !month}
          >
            <HTGlyph name="refresh" size={16} />
            {loading ? "Loading evidence…" : "Load evidence"}
          </button>
          {canExport && report?.state === "available" && (
            <>
            <button
              type="button"
              className={button}
              onClick={() => download()}
              disabled={exporting || loading}
            >
              <HTGlyph name="download" size={16} />
              {exporting ? "Exporting…" : "Download review pack"}
            </button>
            <button type="button" className={button} onClick={() => download(true)} disabled={exporting || loading}>
              <HTGlyph name="download" size={16} /> Print sponsor report
            </button>
            </>
          )}
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="mt-4 text-sm text-[var(--color-text-default)]"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm">
          {notice}
        </p>
      )}
      {report?.state === "approval_required" && (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4 text-sm"
        >
          Programme reporting awaits product and privacy approval. No
          participant evidence is available.
        </p>
      )}
      {canView && report?.state === "available" && (
        <SponsorReviewReport report={report} definitions={report.definitions || definitions} syntheticInsurer={syntheticInsurer} />
      )}
      {entry.role==="programme_manager" && canView && report?.state==="available" && report.partitions?.filter(p=>p.state==="available" && p.metrics?.some(m=>m.state==="measured" && m.count>0)).map(p=><SourceReview campaignName={p.campaign.name} key={p.campaign.id+":"+report.month} context={{area:"programme",programme:entry.programme.id,month:report.month,campaign:p.campaign.id}}/>)}
      {canExport && printDocument && (
        <iframe
          title="Authorised sponsor report print document"
          className="sponsor-print-frame"
          srcDoc={printDocument}
          onLoad={(event) => {
            const target = event.currentTarget.contentWindow;
            target?.focus();
            target?.print();
          }}
        />
      )}
      {definitions && (
        <details className="mt-5 text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-bold">
            Metric definitions and coverage
          </summary>
          <p className="mt-2 leading-6">{definitions.denominator}</p>
          <p className="mt-2 leading-6">{definitions.interpretation}</p>
          <p className="mt-2 leading-6">
            Minimum group: {definitions.minimumParticipants}. Non-zero metric
            cells and complements below {definitions.minimumCell} are protected.
          </p>
          <dl className="mt-4 grid gap-3">
            {definitions.metrics.map((metric) => (
              <div key={metric.key}>
                <dt className="font-bold">
                  {metric.label} · {metric.coverage}
                </dt>
                <dd className="mt-1 leading-6 text-[var(--color-text-muted)]">
                  {metric.definition} Source: {metric.sources.join(", ")}. Unit:{" "}
                  {metric.unit}.
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {!canView && (
        <p className="mt-3 text-sm text-[var(--color-text-muted)]">
          Your privacy-audit role can review definitions. Participant metrics
          and exports require a reporting role.
        </p>
      )}
    </section>
  );
}
