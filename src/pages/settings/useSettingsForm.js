import { useEffect, useRef, useState } from "react";

// Each page supplies a stable adapter for its own wire format and defaults.
export default function useSettingsForm(adapter) {
  const [settings, setSettings] = useState(adapter.defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saveStatus, setSaveStatus] = useState(null);
  const edits = useRef(new Set());

  useEffect(() => {
    let active = true;
    adapter.load()
      .then(data => { if (active) setSettings({ ...adapter.defaults, ...data }); })
      .catch(() => { if (active) setError(adapter.loadError); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [adapter]);

  useEffect(() => {
    if (!saveStatus) return undefined;
    const timer = setTimeout(() => setSaveStatus(null), 3000);
    return () => clearTimeout(timer);
  }, [saveStatus]);

  function toggle(key) {
    edits.current.add(key);
    setSaveStatus(null);
    setSettings(prev => ({ ...prev, [key]: !prev[key] }));
  }

  async function persist(reset) {
    if (saving) return;
    const changed = new Set();
    edits.current = changed;
    setSaving(true);
    setSaveStatus(null);
    try {
      if (reset) {
        const data = await adapter.reset();
        setSettings(prev => ({
          ...prev, ...data,
          ...Object.fromEntries([...changed].map(key => [key, prev[key]])),
        }));
      } else {
        await adapter.save(settings);
      }
      if (!changed.size) setSaveStatus("success");
    } catch {
      setSaveStatus("error");
    } finally {
      setSaving(false);
    }
  }

  return {
    settings, loading, saving, error, saveStatus, toggle,
    saveSettings: () => persist(false),
    handleReset: () => persist(true),
  };
}
