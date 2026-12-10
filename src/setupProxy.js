const { readFile } = require("node:fs/promises");
const { createRequire } = require("node:module");
const partnerAccounts = require("./utils/localPartnerAccounts.json");

const loopback = (value, fallback) => {
  const port = value || fallback;
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) {
    throw new Error("Expected a valid loopback port for the local demo.");
  }
  return `http://127.0.0.1:${port}`;
};

const safeInsurerApiPath = (url) => {
  try {
    const path = decodeURIComponent(url.split("?")[0]);
    return /^\/api\//.test(path) && !/[\\\r\n%]/.test(path) &&
      !path.split("/").some(segment => segment === "." || segment === "..");
  } catch { return false; }
};

const sameOriginDemoRequest = (req, port, header) => {
  const host = req.get("host");
  return req.socket.remoteAddress === "127.0.0.1" &&
    [`localhost:${port}`, `127.0.0.1:${port}`].includes(host) &&
    req.get("origin") === `http://${host}` && req.get("sec-fetch-site") === "same-origin" &&
    req.get(header) === "1";
};

module.exports = app => {
  const investorDemo = process.env.REACT_APP_LOCAL_INVESTOR_DATA_ROOM === "true";
  const dedicatedInsurer = process.env.REACT_APP_LOCAL_INSURER_API === "true";
  if (process.env.HOMETRUTH_PREVIEW_API_PROXY !== "true") {
    if (dedicatedInsurer) throw new Error("The insurer preview requires its same-origin proxy.");
    if (investorDemo) throw new Error("The investor Data Room requires the same-origin demo proxy.");
    return;
  }
  const requireFromCRA = createRequire(require.resolve("react-scripts/package.json"));
  const { createProxyMiddleware } = requireFromCRA("http-proxy-middleware");
  const port = process.env.REACT_APP_LOCAL_DEMO_PORT || "3014";
  const isLocalDemo = process.env.NODE_ENV === "development" && process.env.HOST === "127.0.0.1" &&
    process.env.PORT === port && process.env.REACT_APP_LOCAL_APPLIANCE_FLOW === "true";

  const investorPort = process.env.HOMETRUTH_LOCAL_INVESTOR_API_PORT;
  if (investorDemo && (!isLocalDemo || process.env.REACT_APP_API_BASE_URL ||
      !investorPort || investorPort === "8005")) {
    throw new Error("The investor Data Room requires a loopback demo server and a dedicated investor API port.");
  }

  if (dedicatedInsurer && (!isLocalDemo || process.env.REACT_APP_API_BASE_URL ||
      process.env.REACT_APP_LOCAL_INSURER_PREVIEW !== "true" ||
      process.env.HOMETRUTH_LOCAL_INSURER_API_PORT !== "8364" ||
      !process.env.HOMETRUTH_LOCAL_INSURER_MANIFEST)) {
    throw new Error("The insurer preview requires a loopback demo, its manifest and the dedicated 8364 API.");
  }

  if (isLocalDemo) {
    const core = investorDemo ? loopback(investorPort) : loopback(process.env.HOMETRUTH_LOCAL_CORE_API_PORT, "8005");
    const ask = investorDemo ? core : loopback(process.env.HOMETRUTH_LOCAL_ASK_API_PORT, "8015");
    const items = investorDemo ? core : loopback(process.env.HOMETRUTH_LOCAL_ITEMS_API_PORT, "8014");
    if (process.env.REACT_APP_LOCAL_ADMIN_LOGIN === "true" && process.env.HOMETRUTH_LOCAL_ADMIN_ENV_FILE) {
      serveLocalAdminLogin(app, requireFromCRA("dotenv").parse, { core, port });
    }
    if (process.env.REACT_APP_HOMEOWNER_DEMO === "true" &&
        process.env.HOMETRUTH_LOCAL_MAYA_EMAIL === "maya.demo@example.invalid" &&
        process.env.HOMETRUTH_LOCAL_MAYA_PASSWORD) {
      serveLocalCustomerLogin(app, {
        name: "maya",
        email: process.env.HOMETRUTH_LOCAL_MAYA_EMAIL,
        getPassword: () => process.env.HOMETRUTH_LOCAL_MAYA_PASSWORD,
        core, port,
      });
    }
    if (process.env.REACT_APP_HOMEOWNER_DEMO === "true" &&
        process.env.HOMETRUTH_LOCAL_BUYER_PASSWORD) {
      serveLocalCustomerLogin(app, {
        name: "handover-buyer", email: "incoming.demo@example.invalid",
        getPassword: () => process.env.HOMETRUTH_LOCAL_BUYER_PASSWORD,
        core, port,
      });
    }
    const insurerCore = dedicatedInsurer ? "http://127.0.0.1:8364" : core;
    if (dedicatedInsurer) {
      app.use("/_local/insurer-api", (req, res, next) => {
        const host = req.get("host");
        if (req.socket.remoteAddress !== "127.0.0.1" ||
            ![`localhost:${port}`, `127.0.0.1:${port}`].includes(host) ||
            req.get("sec-fetch-site") !== "same-origin" ||
            (req.get("origin") && req.get("origin") !== `http://${host}`) ||
            !/^Bearer [A-Za-z0-9._-]+$/.test(req.get("authorization") || "")) {
          return res.status(403).json({ message: "Local insurer preview access is unavailable." });
        }
        if (!safeInsurerApiPath(req.url)) return res.sendStatus(400);
        res.set("Cache-Control", "no-store");
        next();
      }, createProxyMiddleware({
        target: insurerCore, changeOrigin: true,
        pathRewrite: { "^/_local/insurer-api": "" },
        onProxyReq(proxyReq, req) {
          proxyReq.setHeader("authorization", req.get("authorization").slice(7));
          proxyReq.removeHeader("cookie");
        },
        onProxyRes(proxyRes) { delete proxyRes.headers["set-cookie"]; },
      }));
    }
    const insurerManifest = process.env.HOMETRUTH_LOCAL_INSURER_MANIFEST;
    if (process.env.REACT_APP_LOCAL_INSURER_PREVIEW === "true" && insurerManifest) {
      for (const [role, field, identity] of [
        ["sponsor", "sponsorEmail", "sponsor"],
        ["analyst", "analystEmail", "analyst"],
        ["auditor", "auditorEmail", "privacy_auditor"],
        ["homeowner", "homeownerEmail", "homeowner"],
      ]) {
        const email = identity + ".insurer.demo@example.invalid";
        serveLocalCustomerLogin(app, {
          name: "insurer-" + role, email, core: insurerCore, port,
          getPassword: async () => {
            const manifest = JSON.parse(await readFile(insurerManifest, "utf8"));
            if (manifest.synthetic !== true || manifest.programmeKey !== "kan25-insurer-preview-v1" ||
                manifest[field] !== email || typeof manifest.password !== "string" || manifest.password.length < 32) {
              throw new Error("Insurer preview unavailable");
            }
            return manifest.password;
          },
        });
      }
    }
    const partnerFixture = process.env.HOMETRUTH_LOCAL_PARTNER_EVIDENCE_FILE;
    for (const { name, email } of partnerAccounts) {
      const enabled = name === "analyst"
        ? process.env.REACT_APP_LOCAL_ANALYST_LOGIN === "true" || process.env.REACT_APP_LOCAL_PARTNER_ROLE_LOGIN === "true"
        : process.env.REACT_APP_LOCAL_PARTNER_ROLE_LOGIN === "true";
      if (!enabled || !partnerFixture) continue;
      serveLocalCustomerLogin(app, {
        name, core, port, email,
        getPassword: async () => {
          const fixture = JSON.parse(await readFile(partnerFixture, "utf8"));
          if (fixture.staff?.[name]?.email !== email || typeof fixture.password !== "string" || !fixture.password) {
            throw new Error("Partner role demo fixture unavailable");
          }
          return fixture.password;
        },
      });
    }
    app.use(createProxyMiddleware("/api/ai_chat", { target: ask, changeOrigin: true }));
    app.use(createProxyMiddleware(path => /^\/api\/property-records\/[1-9]\d*\/items(?:\/|$)/.test(path), { target: items, changeOrigin: true }));
    const surveyPort = process.env.HOMETRUTH_LOCAL_SURVEY_API_PORT;
    if (surveyPort && !investorDemo) {
      const survey = loopback(surveyPort);
      app.use(createProxyMiddleware(path => /^\/api\/(?:user-documents\/[1-9]\d*\/pdf-page|property-records\/[1-9]\d*\/tasks(?:\/|$))/.test(path), { target: survey, changeOrigin: true }));
    }
    app.use(createProxyMiddleware("/api", { target: core, changeOrigin: true }));
    return;
  }

  app.use(createProxyMiddleware("/api", { target: process.env.HOMETRUTH_PREVIEW_API_TARGET || "http://localhost:8005", changeOrigin: true }));
};

// Use the normal admin login for explicitly enabled loopback demos.
function serveLocalAdminLogin(app, parseEnv, { core, port }) {
  let pending = false;
  app.post("/_local/admin-login", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!sameOriginDemoRequest(req, port, "x-hometruth-local-admin")) return res.sendStatus(403);
    if (pending) return res.status(409).json({ message: "An admin login is already in progress." });

    pending = true;
    try {
      const localEnv = parseEnv(await readFile(process.env.HOMETRUTH_LOCAL_ADMIN_ENV_FILE));
      const email = localEnv.LOCAL_ADMIN_EMAIL;
      const password = localEnv.LOCAL_ADMIN_PASSWORD;
      if (!email || !password) throw new Error("Local admin credentials unavailable");
      const response = await fetch(core + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      const result = await response.json();
      if (!response.ok || typeof result.data?.token !== "string" || result.data?.user?.role !== "admin") {
        return res.status(403).json({ message: "The local credentials did not pass HomeTruth’s admin login check." });
      }
      return res.json({ data: { token: result.data.token, user: result.data.user } });
    } catch {
      return res.status(503).json({ message: "The local admin login is unavailable." });
    } finally {
      pending = false;
    }
  });
}

// The local demo opens the existing synthetic customer using the normal password check.
function serveLocalCustomerLogin(app, { name, email, getPassword, core, port }) {
  app.post(`/_local/${name}-login`, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!sameOriginDemoRequest(req, port, `x-hometruth-local-${name}`)) return res.sendStatus(403);

    try {
      const response = await fetch(core + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: await getPassword() }),
        redirect: "error",
        signal: AbortSignal.timeout(5000)
      });
      const { data } = await response.json();
      if (!response.ok || typeof data?.token !== "string" || data?.user?.email !== email ||
          !["user", "customer"].includes(data.user.role)) {
        return res.status(403).json({ message: "Couldn’t open the local demo account." });
      }
      return res.json({ data: { user: data.user, token: data.token } });
    } catch {
      return res.status(503).json({ message: "The local demo sign-in is unavailable." });
    }
  });
}
