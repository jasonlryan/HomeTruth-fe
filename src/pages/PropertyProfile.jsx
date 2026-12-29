import SourceReview from "../components/SourceReview";
import { controlCentreEnabled } from "../utils/localDemo";
import { localManualAskEnabled, rememberManualContext } from "../features/items/manualAskContext";
import HTGlyph from "../components/HTGlyph";
import "../components/workspace.css";
import PageTitle from "../components/PageTitle";
import PropertyPurchases from "../components/PropertyPurchases";
import HomeHistory from '../components/HomeHistory';
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  attachPartnerOnboardingProperty,
  createPropertyRecord,
  generatePropertyTasks,
  getPropertyRecords,
  getPropertyTasks,
  updatePropertyTaskStatus,
} from "../api/api";
import { claimHomeRecordAnswer, getEntryPartnerInvite, getHomeRecordAnswer, getHomeRecordGuestSession, hasHomeRecordTask } from "../utils/homeRecordEntry";
import { useAuth } from "../context/AuthContext";
import { storedInviteContext } from "../utils/partnerAcquisition";

const initialForm = {
  addressLine1: "",
  addressLine2: "",
  townCity: "",
  county: "",
  postcode: "",
  country: "GB",
  relationshipType: "",
  propertyType: "unknown",
  tenure: "unknown",
};

const relationshipOptions = [
  { value: "owner", label: "Owner" },
  { value: "buyer", label: "Buyer" },
  { value: "landlord", label: "Landlord" },
  { value: "tenant", label: "Tenant" },
  { value: "investor", label: "Investor" },
  { value: "manager", label: "Manager" },
  { value: "viewer", label: "Viewer" },
  { value: "other", label: "Other" },
];

const propertyTypeOptions = [
  { value: "unknown", label: "Not sure yet" },
  { value: "house", label: "House" },
  { value: "flat", label: "Flat" },
  { value: "maisonette", label: "Maisonette" },
  { value: "bungalow", label: "Bungalow" },
  { value: "mixed_use", label: "Mixed use" },
];

const tenureOptions = [
  { value: "unknown", label: "Not sure yet" },
  { value: "freehold", label: "Freehold" },
  { value: "leasehold", label: "Leasehold" },
  { value: "share_of_freehold", label: "Share of freehold" },
  { value: "commonhold", label: "Commonhold" },
];

const formatLabel = (value) => {
  if (!value) return "Not set";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

const formatTaskDate = (date) => {
  if (!date) return "No due date";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
};

const taskTypeLabels = {
  service_due: "Service due",
  seasonal_check: "Seasonal check",
  document_expiry: "Document review",
  missing_baseline: "Profile detail",
  known_issue_follow_up: "Known issue",
  evidence_improvement: "Evidence",
};

const priorityStyles = {
  high: "border-[var(--color-action-primary)] text-[var(--color-action-primary)]",
  medium: "border-[var(--color-accent)] text-[var(--color-accent)]",
  low: "border-[var(--color-border-default)] text-[var(--color-text-muted)]",
};

function DetailRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border-default)]/40 py-3 last:border-b-0">
      <dt className="text-sm text-[var(--color-text-muted)]">{label}</dt>
      <dd className="max-w-[60%] text-right text-sm text-[var(--color-text-default)]">
        {value || "Not set"}
      </dd>
    </div>
  );
}

function SummaryMetric({ icon, label, value }) {
  return (
    <div className="flex min-h-24 items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)] p-4">
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-accent)_12%,var(--color-surface-default))] text-[var(--color-accent)]">
        <HTGlyph name={icon} size={20} aria-hidden="true" />
      </span>
      <div>
        <p className="text-sm text-[var(--color-text-muted)]">{label}</p>
        <p className="mt-1 text-2xl font-normal text-[var(--color-text-default)]">
          {value}
        </p>
      </div>
    </div>
  );
}

function StatusPanel({ title, body, icon, children }) {
  return (
    <section className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)] p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-secondary)_12%,var(--color-surface-default))] text-[var(--color-secondary)]">
          <HTGlyph name={icon} size={18} aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-base font-normal text-[var(--color-text-default)]">
            {title}
          </h3>
          <p className="mt-2 text-sm leading-6 text-[var(--color-text-muted)]">
            {body}
          </p>
          {children}
        </div>
      </div>
    </section>
  );
}

function PreventionTasksPanel({
  tasks,
  loading,
  generating,
  error,
  updatingTaskId,
  onRefresh,
  onUpdateStatus,
}) {
  return (
    <section id="property-next-actions" aria-labelledby="property-next-actions-title" className="ht-panel p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-accent)_12%,var(--color-surface-default))] text-[var(--color-accent)]">
            <HTGlyph name="repair" size={20} aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm text-[var(--color-secondary)]">
              Recommended actions
            </p>
            <h3 id="property-next-actions-title" tabIndex={-1} className="mt-1 text-xl font-normal text-[var(--color-text-default)]">
              Prevention tasks
            </h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--color-text-muted)]">
              Useful actions generated from this property profile, linked
              documents and recorded facts.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || generating}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] px-3 py-2 text-sm text-[var(--color-text-default)] transition hover:border-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <HTGlyph name="refresh"
            className={generating ? "animate-spin" : ""}
            size={16}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-action-primary)] bg-[color-mix(in_srgb,var(--color-action-primary)_10%,var(--color-surface-default))] p-3 text-sm text-[var(--color-text-default)]">
          <HTGlyph name="warning"
            className="mt-0.5 flex-none text-[var(--color-action-primary)]"
            size={16}
          />
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="mt-5 flex min-h-32 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-default)] text-sm text-[var(--color-text-muted)]">
          <HTGlyph name="loading" className="mr-2 animate-spin" size={18} />
          Loading actions
        </div>
      ) : tasks.length === 0 ? (
        <div className="mt-5 rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-default)] p-5 text-sm leading-6 text-[var(--color-text-muted)]">
          No open actions right now. Refresh after adding documents or property
          facts.
        </div>
      ) : (
        <div className="mt-5 grid gap-3">
          {tasks.map((task) => {
            const isUpdating = updatingTaskId === task.id;
            return (
              <article
                key={task.id}
                className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-[var(--radius-full)] border border-[var(--color-border-default)] px-2.5 py-1 text-xs text-[var(--color-text-muted)]">
                        {taskTypeLabels[task.taskType] ||
                          formatLabel(task.taskType)}
                      </span>
                      <span
                        className={`rounded-[var(--radius-full)] border px-2.5 py-1 text-xs ${
                          priorityStyles[task.priority] || priorityStyles.medium
                        }`}
                      >
                        {formatLabel(task.priority)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-full)] border border-[var(--color-border-default)] px-2.5 py-1 text-xs text-[var(--color-text-muted)]">
                        <HTGlyph name="reminder" size={13} aria-hidden="true" />
                        {formatTaskDate(task.dueDate)}
                      </span>
                    </div>
                    <h4 className="mt-3 text-lg font-normal text-[var(--color-text-default)]">
                      {task.title}
                    </h4>
                    {task.description && (
                      <p className="mt-2 text-sm leading-6 text-[var(--color-text-muted)]">
                        {task.description}
                      </p>
                    )}
                    {task.recommendedAction && (
                      <p className="mt-2 text-sm leading-6 text-[var(--color-text-default)]">
                        {task.recommendedAction}
                      </p>
                    )}
                  </div>
                  {task.sourceModel==="Recommendation"?<span>Record the result in home suggestions above.</span>:<div className="flex flex-wrap gap-2 md:justify-end">
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(task.id, "completed")}
                      disabled={isUpdating}
                      className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-success)] px-3 py-2 text-sm text-[var(--color-text-on-dark)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isUpdating ? (
                        <HTGlyph name="loading" className="animate-spin" size={15} />
                      ) : (
                        <HTGlyph name="check" size={15} aria-hidden="true" />
                      )}
                      Complete
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(task.id, "dismissed")}
                      disabled={isUpdating}
                      className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] px-3 py-2 text-sm text-[var(--color-text-default)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <HTGlyph name="close" size={15} aria-hidden="true" />
                      Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(task.id, "not_relevant")}
                      disabled={isUpdating}
                      className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] px-3 py-2 text-sm text-[var(--color-text-default)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <HTGlyph name="blocked" size={15} aria-hidden="true" />
                      Not relevant
                    </button>
                  </div>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function PropertyProfile() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id;
  const [homepageAnswer, setHomepageAnswer] = useState(() => getHomeRecordAnswer(userId));
  const [claimAttempt, setClaimAttempt] = useState(0);
  const claimHomepageAnswer = location.state?.claimHomepageAnswer === true;
  useEffect(() => {
    if (!claimHomepageAnswer) return;
    const sessionId = getHomeRecordGuestSession();
    if (!sessionId) return;
    let active = true;
    claimHomeRecordAnswer(userId, sessionId).then(conversationId => {
      if (active) setHomepageAnswer(conversationId);
    }).catch(() => {
      if (active) setHomepageAnswer(false);
    });
    return () => { active = false; };
  }, [claimAttempt, claimHomepageAnswer, userId]);
  const [records, setRecords] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksGenerating, setTasksGenerating] = useState(false);
  const [tasksError, setTasksError] = useState("");
  const [updatingTaskId, setUpdatingTaskId] = useState(null);
  const requestedPropertyId = Number(new URLSearchParams(location.search).get("propertyId"));

  useEffect(() => {
    let isMounted = true;

    const loadRecords = async () => {
      try {
        setLoading(true);
        setError("");
        const data = await getPropertyRecords();
        if (!isMounted) return;
        const available = Array.isArray(data) ? data : [];
        const requested = available.find(record => Number(record.property?.id) === requestedPropertyId);
        setRecords(available);
        setSelectedId(requested?.property.id ?? available[0]?.property?.id ?? null);
      } catch (loadError) {
        if (!isMounted) return;
        setError(
          loadError.response?.data?.message ||
            "Property profile could not be loaded."
        );
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadRecords();
    return () => {
      isMounted = false;
    };
  }, [requestedPropertyId]);

  const selectedRecord = useMemo(() => {
    if (!records.length) return null;
    return (
      records.find((record) => record.property?.id === selectedId) || records[0]
    );
  }, [records, selectedId]);

  useEffect(() => {
    if (loading || !selectedRecord || location.hash !== "#property-next-actions") return;
    const heading = document.getElementById("property-next-actions-title");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }, [loading, selectedRecord, location.hash]);

  const selectedPropertyLabel =
    selectedRecord?.currentAddress?.addressLine1 ||
    (selectedRecord?.property?.id
      ? `Property ${selectedRecord.property.id}`
      : "Selected property");

  const openTasks = useMemo(
    () => tasks.filter((task) => task.status === "open"),
    [tasks]
  );

  const loadTasks = useCallback(async (propertyId, options = {}) => {
    if (!propertyId) {
      setTasks([]);
      return;
    }

    try {
      setTasksError("");
      setTasksLoading(!options.refresh);
      setTasksGenerating(Boolean(options.refresh));

      if (options.refresh) {
        const generated = await generatePropertyTasks(propertyId);
        setTasks(Array.isArray(generated?.tasks) ? generated.tasks : []);
        return;
      }

      const data = await getPropertyTasks(propertyId, { status: "open" });
      setTasks(Array.isArray(data) ? data : []);
    } catch (taskError) {
      setTasksError(
        taskError.response?.data?.message || "Recommended actions could not be loaded."
      );
    } finally {
      setTasksLoading(false);
      setTasksGenerating(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedRecord?.property?.id) {
      setTasks([]);
      return;
    }

    loadTasks(selectedRecord.property.id, { refresh: true });
  }, [loadTasks, selectedRecord?.property?.id]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.addressLine1.trim()) {
      setError("Address line 1 is required.");
      return;
    }
    if (!relationshipOptions.some(option => option.value === form.relationshipType)) {
      setError("Choose your relationship to this property.");
      return;
    }

    try {
      setSaving(true);
      const created = await createPropertyRecord({
        relationshipType: form.relationshipType,
        propertyType: form.propertyType,
        tenure: form.tenure,
        address: {
          addressLine1: form.addressLine1.trim(),
          addressLine2: form.addressLine2.trim() || null,
          townCity: form.townCity.trim() || null,
          county: form.county.trim() || null,
          postcode: form.postcode.trim() || null,
          country: form.country.trim() || "GB",
        },
      });

      setRecords((current) => [created, ...current]);
      setSelectedId(created.property.id);
      setForm(initialForm);

      const partnerInvite = getEntryPartnerInvite(new URLSearchParams(location.search), claimHomepageAnswer);

      if (partnerInvite) {
        try {
          const linked = await attachPartnerOnboardingProperty(
            partnerInvite,
            created.property.id
          );
          localStorage.setItem(
            "partner_onboarding_context",
            JSON.stringify(storedInviteContext(partnerInvite, linked))
          );
          setSuccess("Property profile set up and linked to the programme.");
        } catch (linkError) {
          setError(
            linkError.response?.data?.message ||
              "Property profile was set up, but programme linking could not be completed."
          );
        }
      } else {
        setSuccess("Property profile set up.");
      }
    } catch (saveError) {
      setError(
        saveError.response?.data?.message ||
          "Property profile could not be saved."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTaskStatusUpdate = async (taskId, status) => {
    if (!selectedRecord?.property?.id) return;

    try {
      setTasksError("");
      setUpdatingTaskId(taskId);
      const updated = await updatePropertyTaskStatus(
        selectedRecord.property.id,
        taskId,
        { status }
      );

      setTasks((current) =>
        updated.status === "open"
          ? current.map((task) => (task.id === updated.id ? updated : task))
          : current.filter((task) => task.id !== updated.id)
      );
      setSuccess("Action updated.");
    } catch (taskError) {
      setTasksError(
        taskError.response?.data?.message || "Action could not be updated."
      );
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleAskAboutProperty = () => {
    if (!selectedRecord?.property?.id) return;

    const params = new URLSearchParams({
      propertyId: String(selectedRecord.property.id),
    });

    navigate(`/ask-ai?${params.toString()}`, {
      state: {
        propertyId: selectedRecord.property.id,
        propertyLabel: selectedPropertyLabel,
      },
    });
  };

  return (
    <div className="ht-workspace-page min-h-full">
      <div className="flex flex-col gap-6">
        <header className="border-b border-[var(--color-border-default)] pb-6">
          <p className="text-sm text-[var(--color-secondary)]">
            Property profile
          </p>
          <div className="mt-2 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <PageTitle>
                {selectedRecord ? "Your home record" : "Set up your property"}
              </PageTitle>
              <p className="mt-3 max-w-3xl text-base leading-7 text-[var(--color-text-muted)]">
                {selectedRecord ? "Documents, work history and useful next steps, together in one place." : "Create the home record that documents, facts and actions will attach to."}
              </p>
            </div>
            {selectedRecord && <Link className="ht-workspace-control" to={`/handover?propertyId=${selectedRecord.property.id}`}>Review home handover</Link>}
            {selectedRecord && controlCentreEnabled() && (
              <Link className="ht-workspace-control self-start lg:self-auto" to={`/control-centre?propertyId=${selectedRecord.property.id}`}>
                <HTGlyph name="calendar" size={18} /> Open Control centre
              </Link>
            )}
            {records.length > 1 && (
              <label className="flex flex-col gap-2 text-sm text-[var(--color-text-muted)]">
                Active property
                <select
                  value={selectedRecord?.property?.id || ""}
                  onChange={event => {
                    const homeId = Number(event.target.value);
                    if (localManualAskEnabled) rememberManualContext(user?.id, { homeId });
                    setSelectedId(homeId);
                  }}
                  className="ht-workspace-input w-full"
                >
                  {records.map((record) => (
                    <option key={record.property.id} value={record.property.id}>
                      {record.currentAddress?.addressLine1 ||
                        `Property ${record.property.id}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </header>

        {localManualAskEnabled && selectedRecord ? (
          <p><Link className="ht-workspace-link" to={`/appliances?home=${selectedRecord.property.id}`}>{hasHomeRecordTask() ? "Continue Find my manual" : "Open appliances and manuals"}</Link></p>
        ) : process.env.REACT_APP_HOMEPAGE_QUESTIONS === "true" && hasHomeRecordTask() && (
          <p><Link className="ht-workspace-link" to="/find-my-manual">Continue Find my manual preview</Link></p>
        )}
        {homepageAnswer && (
          <p><Link className="ht-workspace-link" to="/ask-ai" state={{ conversationId: homepageAnswer }}>Continue your homepage question</Link></p>
        )}
        {homepageAnswer === false && (
          <div className="ht-workspace-state">
            <p role="status">We couldn’t bring your homepage answer into this account. You can still set up your home record.</p>
            <button type="button" className="ht-workspace-control mt-2" onClick={() => { setHomepageAnswer(null); setClaimAttempt(attempt => attempt + 1); }}>
              Retry opening answer
            </button>
          </div>
        )}
        {error && (
          <div className="ht-workspace-state flex items-start gap-3" role="alert">
            <HTGlyph name="warning" className="mt-0.5 flex-none text-[var(--color-action-primary)]" size={18} />
            <p>{error}</p>
          </div>
        )}

        {success && (
          <div className="ht-workspace-state flex items-start gap-3" role="status">
            <HTGlyph name="success" className="mt-0.5 flex-none text-[var(--color-success)]" size={18} />
            <p>{success}</p>
          </div>
        )}

        {loading ? (
          <div className="ht-workspace-state flex min-h-40 items-center justify-center" role="status">
            <div className="flex items-center gap-3 text-[var(--color-text-muted)]">
              <HTGlyph name="loading" className="animate-spin" size={20} />
              <span>Loading property profile</span>
            </div>
          </div>
        ) : records.length === 0 ? (
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <form
              onSubmit={handleSubmit}
              className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)] p-5 sm:p-6"
            >
              <div className="mb-6 flex items-start gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-accent)_12%,var(--color-surface-default))] text-[var(--color-accent)]">
                  <HTGlyph name="home" size={20} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-xl font-normal text-[var(--color-text-default)]">
                    Property details
                  </h2>
                  <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                    Start with the address and your relationship to the home.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="text-sm text-[var(--color-text-muted)]">
                    Address line 1
                  </span>
                  <input
                    name="addressLine1"
                    value={form.addressLine1}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full"
                    autoComplete="address-line1"
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="text-sm text-[var(--color-text-muted)]">
                    Address line 2
                  </span>
                  <input
                    name="addressLine2"
                    value={form.addressLine2}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full"
                    autoComplete="address-line2"
                  />
                </label>
                <label>
                  <span className="text-sm text-[var(--color-text-muted)]">
                    Town or city
                  </span>
                  <input
                    name="townCity"
                    value={form.townCity}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full"
                    autoComplete="address-level2"
                  />
                </label>
                <label>
                  <span className="text-sm text-[var(--color-text-muted)]">
                    County
                  </span>
                  <input
                    name="county"
                    value={form.county}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full"
                  />
                </label>
                <label>
                  <span className="text-sm text-[var(--color-text-muted)]">
                    Postcode
                  </span>
                  <input
                    name="postcode"
                    value={form.postcode}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full uppercase"
                    autoComplete="postal-code"
                  />
                </label>
                <label>
                  <span className="text-sm text-[var(--color-text-muted)]">
                    Country
                  </span>
                  <input
                    name="country"
                    value={form.country}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full uppercase"
                    maxLength={2}
                  />
                </label>
                <label>
                  <span className="text-sm text-[var(--color-text-muted)]">
                    Relationship
                  </span>
                  <select
                    name="relationshipType"
                    required
                    value={form.relationshipType}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full"
                  >
                    <option value="" disabled>Choose your relationship</option>
                    {relationshipOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="text-sm text-[var(--color-text-muted)]">
                    Property type
                  </span>
                  <select
                    name="propertyType"
                    value={form.propertyType}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full"
                  >
                    {propertyTypeOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="text-sm text-[var(--color-text-muted)]">
                    Tenure
                  </span>
                  <select
                    name="tenure"
                    value={form.tenure}
                    onChange={handleChange}
                    className="ht-workspace-input mt-2 w-full"
                  >
                    {tenureOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-action-primary)] px-5 py-3 text-[var(--color-text-on-dark)] transition hover:bg-[var(--color-action-primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <HTGlyph name="loading" className="animate-spin" size={18} />}
                  Set up property
                </button>
              </div>
            </form>

            <aside className="grid gap-4">
              <StatusPanel
                icon="consent"
                title="Access is relationship-based"
                body="This profile starts by recording who you are in relation to the home."
              />
              <StatusPanel
                icon="document"
                title="Documents attach here next"
                body="Linked documents will appear against this property once the document flow is connected."
              />
              <StatusPanel
                icon="task"
                title="Actions stay property-specific"
                body="Future tasks and reminders will be tied to this home record."
              />
            </aside>
          </section>
        ) : (
          <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="space-y-6">
              <div className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)] p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                  <div>
                    <p className="text-sm text-[var(--color-secondary)]">
                      Active property
                    </p>
                    <h2 className="mt-2 text-2xl font-normal text-[var(--color-text-default)]">
                      {selectedRecord.currentAddress?.addressLine1 ||
                        `Property ${selectedRecord.property.id}`}
                    </h2>
                    <p className="mt-2 flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
                      <HTGlyph name="location" size={16} aria-hidden="true" />
                      {[
                        selectedRecord.currentAddress?.townCity,
                        selectedRecord.currentAddress?.postcode,
                      ]
                        .filter(Boolean)
                        .join(", ") || "Address details incomplete"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-fit rounded-[var(--radius-full)] border border-[var(--color-border-default)] px-3 py-2 text-sm text-[var(--color-text-muted)]">
                      {formatLabel(selectedRecord.relationship?.relationshipType)}
                    </span>
                    <button
                      type="button"
                      onClick={handleAskAboutProperty}
                      className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-action-primary)] px-3 py-2 text-sm text-[var(--color-text-on-dark)] transition hover:bg-[var(--color-action-primary-hover)]"
                    >
                      <HTGlyph name="assistant" size={16} aria-hidden="true" />
                      Ask about this property
                    </button>
                  </div>
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  <SummaryMetric
                    icon="document"
                    label="Linked documents"
                    value={selectedRecord.linkedDocumentCount || 0}
                  />
                  <SummaryMetric
                    icon="consent"
                    label="Current facts"
                    value={selectedRecord.currentFacts?.length || 0}
                  />
                  <SummaryMetric
                    icon="task"
                    label="Open actions"
                    value={openTasks.length}
                  />
                </div>
              </div>

              <HomeHistory record={selectedRecord} />

              <PropertyPurchases propertyId={selectedRecord.property.id} userId={userId} hash={location.hash}
                canWrite={['manage', 'contribute', 'admin'].includes(selectedRecord.relationship?.permissionLevel)} />

              {['manage','contribute','admin'].includes(selectedRecord.relationship?.permissionLevel)&&<SourceReview key={selectedRecord.property.id} context={{area:"home",home:Number(selectedRecord.property.id)}} onChange={()=>loadTasks(selectedRecord.property.id)}/>}
              <PreventionTasksPanel
                tasks={openTasks}
                loading={tasksLoading}
                generating={tasksGenerating}
                error={tasksError}
                updatingTaskId={updatingTaskId}
                onRefresh={() =>
                  loadTasks(selectedRecord.property.id, { refresh: true })
                }
                onUpdateStatus={handleTaskStatusUpdate}
              />

              <div className="grid gap-4 lg:grid-cols-3">
                <StatusPanel
                  icon="document"
                  title="Vault"
                  body={
                    selectedRecord.linkedDocumentCount
                      ? `${selectedRecord.linkedDocumentCount} document records are linked to this property.`
                      : "No linked documents yet."
                  }
                >
                  <Link className="ht-workspace-link inline-block mt-2" to="/documents" state={{ sourcePropertyId: selectedRecord.property.id, sourceUserId: userId }}>Open Vault</Link>
                </StatusPanel>
                <StatusPanel
                  icon="consent"
                  title="Property facts"
                  body={
                    selectedRecord.currentFacts?.length
                      ? `${selectedRecord.currentFacts.length} current facts are recorded.`
                      : "No current facts yet."
                  }
                />
                <StatusPanel
                  icon="task"
                  title="Next actions"
                  body={
                    openTasks.length
                      ? `${openTasks.length} open action${
                          openTasks.length === 1 ? "" : "s"
                        } to review.`
                      : "No open actions right now."
                  }
                />
              </div>
            </div>

            <aside className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)] p-5">
              <h3 className="text-lg font-normal text-[var(--color-text-default)]">
                Profile details
              </h3>
              <dl className="mt-4">
                <DetailRow
                  label="Address line 1"
                  value={selectedRecord.currentAddress?.addressLine1}
                />
                <DetailRow
                  label="Town or city"
                  value={selectedRecord.currentAddress?.townCity}
                />
                <DetailRow
                  label="Postcode"
                  value={selectedRecord.currentAddress?.postcode}
                />
                <DetailRow
                  label="Property type"
                  value={formatLabel(selectedRecord.property?.propertyType)}
                />
                <DetailRow
                  label="Tenure"
                  value={formatLabel(selectedRecord.property?.tenure)}
                />
                <DetailRow
                  label="Permission"
                  value={formatLabel(selectedRecord.relationship?.permissionLevel)}
                />
                <DetailRow
                  label="Verification"
                  value={formatLabel(
                    selectedRecord.relationship?.verificationStatus
                  )}
                />
              </dl>
            </aside>
          </section>
        )}
      </div>
    </div>
  );
}
