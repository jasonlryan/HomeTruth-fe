import "../../components/workspace.css";
import HTGlyph from "../../components/HTGlyph";
import useSettingsForm from "./useSettingsForm";
import PageTitle from "../../components/PageTitle";
import { getPrivacySettings, updatePrivacySettings, resetPrivacySettings } from "../../api/api";

const defaultSettings = {
  enableBehaviorBasedPersonalization: true,
  useChatHistoryToRefineInsights: false,
  gdprDataCollectionConsent: true,
  allowAnonymousUsageAnalytics: false,
  disableDocumentRetention: true,
};

const adapter = {
  defaults: defaultSettings,
  load: getPrivacySettings,
  loadError: "⚠️ Failed to load settings from server.",
  reset: resetPrivacySettings,
  save(settings) {
    const days = settings.documentRetentionPeriod;
    if (days < 0 || days > 3650) throw new Error("Invalid retention period");
    const payload = {};
    for (const key of [...Object.keys(defaultSettings), "optOutOfAttitudinalProfiling", "documentRetentionPeriod", "id"]) {
      if (key in settings) payload[key] = settings[key];
    }
    return updatePrivacySettings(payload);
  },
};

export default function DataPrivacySettings() {
  const { settings, loading, saving, error, saveStatus, toggle, saveSettings, handleReset } =
    useSettingsForm(adapter);

  if (loading) return <div className="p-4">Loading settings...</div>;
  if (error) return <div className="p-4 text-red-500">{error}</div>;

  return (
    <div className="ht-workspace-page space-y-6">
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 flex items-center justify-center bg-sky-50 text-ht-cyan rounded-full">
          <HTGlyph name="consent" size={20} />
        </div>
        <PageTitle>Data Privacy</PageTitle>
      </div>

      <Section
        title="Settings / Data Privacy"
        description="Manage how your data is stored, personalized, and used to power your HomeTruth experience."
      >
        <div className="ml-8">
          <h2 className="font-extrabold text-lg text-ht-black mt-12 ">
            Personalisation preferences
          </h2>
          <p className="text-sm text-gray-500 mb-4">
            Control how your behavior and profile answers are used to tailor
            suggestions and tone.
          </p>
          <ToggleRow
            label="Enable behavior-based personalization"
            value={settings.enableBehaviorBasedPersonalization}
            onChange={() => toggle("enableBehaviorBasedPersonalization")}
            border={true}
          />
          <ToggleRow
            label="Use chat history to refine insights"
            value={settings.useChatHistoryToRefineInsights}
            onChange={() => toggle("useChatHistoryToRefineInsights")}
          />
        </div>
      </Section>

      <Section
        title="Consent & Analytics"
        description="Manage your consent and how anonymous data helps improve the platform."
      >
        <ToggleRow
          label="GDPR Data Collection Consent"
          value={settings.gdprDataCollectionConsent}
          onChange={() => toggle("gdprDataCollectionConsent")}
          border={true}
        />
        <ToggleRow
          label="Allow anonymous usage analytics"
          value={settings.allowAnonymousUsageAnalytics}
          onChange={() => toggle("allowAnonymousUsageAnalytics")}
        />
      </Section>

      <Section
        title="Data Control Options"
        description="Export or delete your profile, preferences, and documents at any time."
      >
        <div className="flex gap-4 mt-2">
          <button
            onClick={() => alert("📤 Export feature coming soon...")}
            className="bg-white border border-gray-300 text-gray-800 px-4 py-2 rounded-lg text-sm hover:bg-gray-100"
          >
            Export My Data
          </button>
          <button
            onClick={() =>
              window.confirm("Are you sure?") &&
              alert("🗑️ Delete feature coming soon...")
            }
            className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700"
          >
            Delete My Data
          </button>
        </div>
      </Section>

      <Section
        title="Uploaded Document Settings"
        description="Control how long your files are stored and used after insights are generated."
        pro={true}
      >

        <ToggleRow
          label="Disable document retention"
          value={settings.disableDocumentRetention}
          onChange={() => toggle("disableDocumentRetention")}
        />
      </Section>

      {/* ✅ Inline Status Message */}
      {saveStatus === "success" && (
        <div className=" text-green-800 px-4 py-2 rounded-md text-sm">
          ✅ Privacy settings saved successfully.
        </div>
      )}
      {saveStatus === "error" && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-2 rounded-md text-sm">
          ❌ Failed to save privacy settings.
        </div>
      )}

      <div className="flex justify-end gap-2 mb-4">
        <button
          disabled={saving}
          onClick={handleReset}
          className="px-4 py-2 rounded-lg bg-gray-100 border-ht-cyan text-ht-cyan text-sm hover:bg-gray-200 border"
        >
          Return to Default
        </button>
        <button
          disabled={saving}
          onClick={saveSettings}
          className="px-4 py-2 rounded-lg bg-ht-cyan text-white text-sm hover:bg-ht-cyan-light"
        >
          Save Settings
        </button>
      </div>
    </div>
  );
}


function Section({ title, description, children, pro = false }) {
  return (
    <div className="bg-white p-6 rounded-xl shadow border space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="font-extrabold text-lg text-ht-black">{title}</h2>
          {pro && (
            <span className="text-xs bg-ht-cyan text-white px-2 py-0.5 rounded-full">
              PRO
            </span>
          )}
        </div>
        {description && <p className="text-sm text-gray-500">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function ToggleRow({ label, value, onChange, border }) {
  return (
    <div
      className={`flex justify-between items-start ${
        border ? "border-b border-gray-200 pb-4" : ""
      }`}
    >
      <div className="mr-4 flex items-center gap-1">
        <span className="font-normal text-sm mt-4 text-ht-black">{label}</span>
        <HTGlyph name="info" size={24}
          className="text-[16px] mt-4 text-gray-400 cursor-pointer"
          title="Info"
         />
      </div>
      <label className="relative inline-flex items-center cursor-pointer">
        <input
          type="checkbox"
          className="sr-only"
          checked={value}
          onChange={onChange}
        />
        <div
          className={`relative w-11 h-6 mt-3 rounded-full shadow-inner transition ${
            value ? "bg-ht-cyan" : "bg-gray-300"
          }`}
        >
          <div
            className={`absolute left-0 top-0 w-6 h-6 bg-white rounded-full shadow transition-transform ${
              value ? "translate-x-full" : ""
            }`}
          ></div>
        </div>
      </label>
    </div>
  );
}
