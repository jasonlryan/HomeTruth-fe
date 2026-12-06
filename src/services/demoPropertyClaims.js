import { useEffect, useState } from "react";
// Tokens travel only in the request header. Errors never repeat server evidence.
export async function claimRequest(
  path,
  { token, method = "GET", body, signal } = {},
) {
  if (!token || localStorage.getItem("token") !== token)
    throw new Error("Log in to view your private claim.");
  const response = await fetch(`/api/demo/property-claims${path}`, {
    method,
    credentials: "omit",
    cache: "no-store",
    signal,
    headers: {
      Authorization: token,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const error = new Error(
      {
        401: "Your session has expired. Log in again.",
        403: "This account does not have access to this claim.",
        404: "Claim unavailable for this account or demo.",
        422: "Current verified proof is unavailable. Your claim has not been approved.",
      }[response.status] ||
        "The claim request could not be completed. Please try again.",
    );
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  if (localStorage.getItem("token") !== token)
    throw new Error("Account changed. Log in to continue.");
  if (!data.success || !data.data)
    throw new Error("The claim response was unavailable. Please try again.");
  return data.data;
}
export const CLAIM_SELECTION = "demo-brighton:456";
export const CLAIM_PATH = `/demo/property-claim?selection=${encodeURIComponent(CLAIM_SELECTION)}`;

// AuthContext does not subscribe to cross-tab changes. Hide private claim data
// immediately when another tab changes the browser account.
export function useClaimSessionToken(authToken) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const changed = (event) => {
      if (!event.key || ["token", "userId"].includes(event.key))
        setRevision((value) => value + 1);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  void revision;
  return authToken && authToken === localStorage.getItem("token")
    ? authToken
    : null;
}
