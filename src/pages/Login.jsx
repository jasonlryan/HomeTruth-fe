import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { completeGuestClaim, retainGuestClaim } from "../utils/guestConversation";
import { loginUser } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { Button, Field } from "../components/homepage/HomeTruth";
import AccountPage, { AccountPasswordField } from "../components/homepage/AccountPage";
import { controlCentreEnabled, isLocalDemoOrigin } from "../utils/localDemo";
import { clearLocalInsurerSession, INSURER_IDENTITIES, localInsurerApiEnabled, setLocalInsurerSession } from "../utils/localInsurerSession";
import partnerAccounts from "../utils/localPartnerAccounts.json";
import { demoReturnTo, localMayaEntry, localAddressLookupEnabled } from "../utils/demoEntry";
import { getEntryPartnerInvite, HOME_RECORD_PATH, HOME_RECORD_REDIRECT } from "../utils/homeRecordEntry";

function comingSoonDestination(user) {
  return user?.role === "admin" ? "/admin" : "/";
}

export default function Login({ comingSoon = false }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  const { login, logout, user: signedInUser, loading: checkingSession } = useAuth();
  const loginSucceeded = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const requestedRedirect = searchParams.get("redirect");
  const redirectTo = requestedRedirect && /^\/(?![/\\])/.test(requestedRedirect) ? requestedRedirect : null;
  const continuingPropertyClaim = redirectTo?.startsWith("/demo/property-claim?selection=demo-brighton%3A456") && localAddressLookupEnabled();
  const startingRecord = redirectTo === HOME_RECORD_PATH;
  const openingControlCentre = controlCentreEnabled() &&
    (redirectTo === "/control-centre" || redirectTo?.startsWith("/control-centre?"));
  const partnerInvite = getEntryPartnerInvite(searchParams, startingRecord || openingControlCentre);
  const guestSessionId = searchParams.get("guest_session_id") || sessionStorage.getItem("guest_session_id_redirect") || null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [pending, setPending] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    await signIn();
  };

  const signIn = async (localAccount, localDestination) => {
    const localAdmin = localAccount === "admin";
    if (pending) return;
    setError("");
    setEmailError("");
    setPasswordError("");

    let valid = true;
    if (!localAccount && !/\S+@\S+\.\S+/.test(email)) {
      setEmailError("Please enter a valid email address.");
      valid = false;
    }
    if (!localAccount && password.length < 6) {
      setPasswordError("Password must be at least 6 characters.");
      valid = false;
    }
    if (!valid) return;

    setPending(true);
    try {
      let res;
      if (localAccount) {
        const response = await fetch(`/_local/${localAccount}-login`, {
          method: "POST",
          headers: { [`X-HomeTruth-Local-${localAccount}`]: "1" },
        });
        res = await response.json();
        if (!response.ok) throw new Error(res.message || "Local demo login failed.");
      } else {
        res = await loginUser({ email, password });
      }

      const token = res.data?.token || res.data?.data?.token;
      const user = res.data?.user || res.data?.data?.user;
      const userRole = user?.role;

      if (!token) throw new Error("Token not found in response.");
      if (localAccount === "maya" && continuingPropertyClaim &&
          (user?.email !== "maya.demo@example.invalid" || !["user", "customer"].includes(user?.role) || !user?.id)) {
        throw new Error("Maya’s demo identity could not be verified. Your current account was kept.");
      }

      if (localAccount?.startsWith("insurer-") &&
          (user?.email !== INSURER_IDENTITIES[localAccount] || !["user", "customer"].includes(user?.role) || !user?.id)) {
        throw new Error("The insurer preview identity could not be verified. Your current account was kept.");
      }
      loginSucceeded.current = true;
      if (localAccount && signedInUser) logout();
      clearLocalInsurerSession();
      login(token, user);

      if (userRole) {
        localStorage.setItem("user_role", userRole);
      }

      const { first_name, last_name } = user || {};
      if (first_name && last_name) {
        localStorage.setItem("user_name", `${first_name} ${last_name}`);
        // Don't override new_user flag - let it be determined by registration or previous state
      } else {
        localStorage.setItem("require_profile", "true");
      }
      localStorage.setItem("user_email", localAccount ? user.email : email);
      if (localAccount?.startsWith("insurer-") && localInsurerApiEnabled()) {
        setLocalInsurerSession(localAccount, token, user);
      }

      if (localAccount?.startsWith("insurer-")) {
        navigate(localAccount === "insurer-homeowner" ? "/partner/kan25-insurer-preview-v1" : "/partner-programmes", { replace: true });
        return;
      }

      if (partnerAccounts.some(account => account.name === localAccount) || (localAdmin && localDestination)) {
        navigate(localAdmin ? localDestination : "/partner-programmes", { replace: true });
        return;
      }

      // Handle extension redirect if present
      const redirectUri = new URLSearchParams(window.location.search).get(
        "redirect_uri"
      );

      if (!localAdmin && redirectUri?.startsWith("chrome-extension://")) {
        window.location.href = `${redirectUri}#access_token=${token}`;
        return;
      }

      if (comingSoon) {
        navigate(comingSoonDestination(user), { replace: true });
        return;
      }

      if (!localAdmin && partnerInvite) {
        localStorage.setItem("partner_invite_code", partnerInvite);
        const partnerRedirect =
          redirectTo?.startsWith("/partner/")
            ? redirectTo
            : `/partner/${encodeURIComponent(partnerInvite)}`;
        navigate(partnerRedirect, { replace: true });
        return;
      }

      // Guest session continuity: claim guest chat and redirect to Ask AI with conversation
      if (guestSessionId && (redirectTo === "/ask-ai" || redirectTo === "ask-ai")) {
        retainGuestClaim(user.id, guestSessionId);
        try {
          const conversationId = await completeGuestClaim(user.id, guestSessionId);
          if (!active.current || localStorage.getItem("token") !== token || String(localStorage.getItem("userId")) !== String(user.id)) return;
          navigate("/ask-ai", { replace: true, state: { conversationId } });
        } catch {
          if (!active.current || localStorage.getItem("token") !== token || String(localStorage.getItem("userId")) !== String(user.id)) return;
          navigate("/ask-ai", { replace: true });
        }
        return;
      }

      if (localAdmin ? startingRecord : redirectTo?.startsWith("/")) {
        navigate(redirectTo, { replace: true, state: { claimHomepageAnswer: startingRecord } });
      } else if (localAdmin) {
        navigate("/admin/operations", { replace: true });
      } else {
        // Continue to the ordinary workspace without an onboarding gate.
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      console.error("Login error:", err);

      if (err.response?.status === 401) {
        setPasswordError("Invalid email or password.");
        return;
      }

      const serverMessage =
        err.response?.data?.message || err.message || "Login failed.";
      const field = err.response?.data?.field;
      if (field === "email") {
        setEmailError(serverMessage);
      } else if (field === "password") {
        setPasswordError(serverMessage);
      } else {
        setError(serverMessage);
      }
    } finally {
      setPending(false);
    }
  };

  const showLocalMaya = localMayaEntry();
  const showLocalAdmin = process.env.REACT_APP_LOCAL_ADMIN_LOGIN === "true" &&
    process.env.REACT_APP_LOCAL_APPLIANCE_FLOW === "true" && isLocalDemoOrigin();
  const showLocalPartnerRoles = process.env.REACT_APP_LOCAL_PARTNER_ROLE_LOGIN === "true" &&
    process.env.REACT_APP_LOCAL_APPLIANCE_FLOW === "true" && isLocalDemoOrigin();
  const showLocalAnalyst = (process.env.REACT_APP_LOCAL_ANALYST_LOGIN === "true" || showLocalPartnerRoles) &&
    process.env.REACT_APP_LOCAL_APPLIANCE_FLOW === "true" && isLocalDemoOrigin();
  const showInsurerPreview = process.env.REACT_APP_LOCAL_INSURER_PREVIEW === "true" &&
    process.env.REACT_APP_LOCAL_APPLIANCE_FLOW === "true" && isLocalDemoOrigin();
  const switchingLocalAccount = (showInsurerPreview || showLocalMaya || showLocalAdmin || showLocalAnalyst || showLocalPartnerRoles) && searchParams.get("switch") === "1";
  if (checkingSession) return null;
  if (signedInUser && !loginSucceeded.current && !switchingLocalAccount) {
    if (comingSoon) return <Navigate to={comingSoonDestination(signedInUser)} replace />;
    if (continuingPropertyClaim) return <Navigate to={redirectTo} replace />;
    if (startingRecord) return <Navigate to={HOME_RECORD_PATH} replace state={{ claimHomepageAnswer: true }} />;
    return <Navigate to={openingControlCentre ? redirectTo : "/dashboard"} replace />;
  }

  const demoReturn = demoReturnTo(redirectTo);
  const demoDestination = demoReturn ? `/demo?returnTo=${encodeURIComponent(demoReturn)}` : "/demo";

  const registrationHref = partnerInvite
    ? `/register?partner_invite=${encodeURIComponent(partnerInvite)}&redirect=/partner/${encodeURIComponent(partnerInvite)}`
    : startingRecord ? "/register" + HOME_RECORD_REDIRECT
      : redirectTo === "/ask-ai" ? `/register?${new URLSearchParams({redirect: "/ask-ai", ...(guestSessionId ? {guest_session_id: guestSessionId} : {})})}` : "/register";

  return (
    <AccountPage title="Log in to HomeTruth" description={startingRecord ? "Log in to set up or return to your home record." : undefined}>
      {state?.accountCreated && <p role="status">Account created. Log in to continue.</p>}
      <form onSubmit={handleLogin}>
        <Field id="login-email" label="Email" type="email" autoComplete="username"
          required value={email} error={emailError} onChange={event => setEmail(event.target.value)} />
        <AccountPasswordField id="login-password" autoComplete="current-password"
          required value={password} error={passwordError} onChange={event => setPassword(event.target.value)} />
        <a href="/forgot-password">Forgot your password?</a>
        {error && <p className="ht-error" role="alert">{error}</p>}
        <Button variant="cyan" type="submit" pending={pending}>{pending ? "Logging in…" : "Log in"}</Button>
      </form>
      {(showInsurerPreview || showLocalAdmin || showLocalMaya || showLocalAnalyst || showLocalPartnerRoles) && (
        <section className="ht-demo-accounts" aria-label="Local demo sign-in">
          <h2>Explore the demo as…</h2>
          {localAddressLookupEnabled() && <a className="ht-workspace-link" href="/demo?to=address-lookup">Try the synthetic address lookup (read-only)</a>}
          <p>Switch between synthetic accounts. Each view uses that account’s existing permissions.</p>
          {showInsurerPreview && <div className="ht-demo-account-group">
            <h3>Harbour Mutual insurer preview</h3>
            <div className="ht-journey-actions">
              {[["sponsor", "Programme sponsor"], ["homeowner", "Robin · homeowner"],
                ["analyst", "Programme analyst"], ["auditor", "Privacy auditor"]].map(([role, label]) => (
                <Button key={role} variant="secondary" disabled={pending} onClick={() => signIn("insurer-" + role)}>{label}</Button>
              ))}
            </div>
          </div>}
          {showLocalMaya && <div className="ht-demo-account-group">
            <h3>Homeowner</h3>
            <Button variant="secondary" disabled={pending} onClick={() => (continuingPropertyClaim || (guestSessionId && redirectTo === "/ask-ai")) ? signIn("maya") : navigate(demoDestination)}>Log in as Maya</Button>
          </div>}
          {showLocalAdmin && <div className="ht-demo-account-group">
            <h3>HomeTruth team</h3>
            <p>The partnership manager is an internal HomeTruth admin, separate from a partner’s programme manager.</p>
            <div className="ht-journey-actions">
              <Button variant="secondary" disabled={pending} onClick={() => signIn("admin", "/admin/partner-programmes")}>HomeTruth partnership manager</Button>
              <Button variant="secondary" disabled={pending} onClick={() => signIn("admin")}>Admin login · localhost only</Button>
            </div>
          </div>}
          {showLocalAnalyst && <div className="ht-demo-account-group">
            <h3>Partner client team</h3>
            <p>These accounts belong to the synthetic partner programme. They do not receive access to homeowner records.</p>
            {partnerAccounts.filter(account => showLocalPartnerRoles || account.name === "analyst").map(account => (
              <div className="ht-demo-role" key={account.name}>
                <Button variant="secondary" disabled={pending} onClick={() => signIn(account.name)}>Log in as {account.label}</Button>
                <p>{account.description}</p>
              </div>
            ))}
          </div>}
        </section>
      )}
      {!comingSoon && <p>New to HomeTruth? <a href={registrationHref}>Create an account</a></p>}
    </AccountPage>
  );
}
