import { useState } from "react";
import { getAllSavedItems } from "../api/api";
import { readSavedItemQuota } from "../utils/saveGating";

export default function useSavedItemQuota(setError) {
  const [reached, setReached] = useState(null);

  // Re-read for each attempt so saves and deletions elsewhere never leave a stale gate.
  const canSave = async () => {
    setError("");
    setReached(null);
    try {
      const response = await getAllSavedItems({ page: 1, limit: 1 });
      const quota = readSavedItemQuota(response?.data?.pagination);
      if (quota) {
        if (quota.used < quota.limit) return true;
        setReached(quota);
        return false;
      }
    } catch {
      // Neither page length nor a notes-only count includes the full allowance.
    }
    setError("Couldn't check your saved items. Please try again.");
    return false;
  };

  const handleSaveError = (error) => {
    const data = error?.response?.data;
    const quota = readSavedItemQuota(data);
    if (data?.code === "SAVED_ITEM_LIMIT" && quota) {
      setReached(quota);
    } else {
      setError(data?.message || "Couldn’t save this item. Please try again.");
    }
  };

  return { canSave, handleSaveError, reached, dismiss: () => setReached(null) };
}
