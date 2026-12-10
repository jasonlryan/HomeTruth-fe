import { isLocalDemoOrigin } from "./localDemo";

const KEY = "hometruth_local_insurer_session";
export const INSURER_IDENTITIES = Object.freeze({
  "insurer-sponsor": "sponsor.insurer.demo@example.invalid",
  "insurer-analyst": "analyst.insurer.demo@example.invalid",
  "insurer-auditor": "privacy_auditor.insurer.demo@example.invalid",
  "insurer-homeowner": "homeowner.insurer.demo@example.invalid",
});
export const localInsurerApiEnabled = () =>
  process.env.REACT_APP_LOCAL_INSURER_API === "true" &&
  process.env.REACT_APP_LOCAL_INSURER_PREVIEW === "true" &&
  process.env.REACT_APP_LOCAL_APPLIANCE_FLOW === "true" && isLocalDemoOrigin();
export const insurerStorageChanged = (event) => localInsurerApiEnabled() &&
  event.storageArea === localStorage && (event.key === null || event.oldValue !== event.newValue) &&
  [null, "token", "user_email", "userId", KEY].includes(event.key);
export const clearLocalInsurerSession = () => localStorage.removeItem(KEY);

export function setLocalInsurerSession(account, token, user) {
  clearLocalInsurerSession();
  if (!localInsurerApiEnabled()) return;
  if (!INSURER_IDENTITIES[account] || user?.email !== INSURER_IDENTITIES[account] ||
      !["user", "customer"].includes(user.role) || !user.id || typeof token !== "string" || !token) {
    throw new Error("The insurer preview identity could not be verified.");
  }
  localStorage.setItem(KEY, JSON.stringify({ token, email: user.email, userId: String(user.id) }));
}

export function routeLocalInsurerRequest(config, token) {
  if (!localInsurerApiEnabled()) return config;
  // Ordinary authentication always belongs to the main backend, even when switching accounts.
  if (["/api/auth/login", "/api/auth/register"].includes(config.url)) return config;
  const raw = localStorage.getItem(KEY);
  const email = localStorage.getItem("user_email");
  if (!raw) {
    if (token && Object.values(INSURER_IDENTITIES).includes(email)) {
      throw new Error("Reopen the insurer preview using its local sign-in shortcut.");
    }
    return config;
  }
  let session;
  try { session = JSON.parse(raw); } catch { throw new Error("Reopen the insurer preview using its local sign-in shortcut."); }
  if (!token || session.token !== token || session.email !== email ||
      !Object.values(INSURER_IDENTITIES).includes(email) || session.userId !== localStorage.getItem("userId")) {
    throw new Error("The local insurer session changed. Sign in again.");
  }
  let path;
  try { path = decodeURIComponent(config.url.split("?")[0]); } catch { path = ""; }
  if (!/^\/api\//.test(path) || /[\\\r\n%]/.test(path) || path.split("/").some(segment => segment === "." || segment === "..")) {
    throw new Error("The insurer preview only supports its same-origin API.");
  }
  return { ...config, baseURL: "", url: `/_local/insurer-api${config.url}`,
    headers: { ...config.headers, Authorization: `Bearer ${token}` } };
}
