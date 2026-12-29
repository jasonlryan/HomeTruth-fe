export const FREE_TIER_LIMITS = Object.freeze({
  SESSION: 3,
  NOTES: 5,
});

export const isLimitErrorMessage = (message = "") =>
  /(limit|quota|max(?:imum)?|upgrade to pro|saved.*limit)/i.test(
    String(message)
  );

export const readSavedItemQuota = (data) => {
  const used = data?.totalSavedItems ?? data?.used;
  const limit = data?.savedItemLimit ?? data?.limit ?? FREE_TIER_LIMITS.NOTES;
  if (!Number.isSafeInteger(used) || used < 0 || !Number.isSafeInteger(limit) || limit < 1) return null;
  return { used, limit };
};
