const mockProxyOptions = [];
const mockReadFile = jest.fn();
jest.mock("node:fs/promises", () => ({readFile: (...args) => mockReadFile(...args)}));
jest.mock("node:module", () => ({createRequire: () => name => {
  if (name === "http-proxy-middleware") return {createProxyMiddleware: (...args) => {mockProxyOptions.push(args); return jest.fn();}};
  if (name === "dotenv") return {parse: jest.fn()};
  throw new Error("Unexpected module");
}}));
const setupProxy = require("./setupProxy");
const original = {...process.env};
let app;
beforeEach(() => {
  process.env = {...original, NODE_ENV: "development", HOST: "127.0.0.1", PORT: "3000", REACT_APP_LOCAL_DEMO_PORT: "3000", REACT_APP_LOCAL_APPLIANCE_FLOW: "true", HOMETRUTH_PREVIEW_API_PROXY: "true", REACT_APP_LOCAL_INSURER_PREVIEW: "true", REACT_APP_LOCAL_INSURER_API: "true", HOMETRUTH_LOCAL_INSURER_API_PORT: "8364", HOMETRUTH_LOCAL_CORE_API_PORT: "8360", HOMETRUTH_LOCAL_INSURER_MANIFEST: "/persistent/synthetic.json", REACT_APP_LOCAL_INVESTOR_DATA_ROOM: "false", REACT_APP_HOMEOWNER_DEMO: "false", REACT_APP_LOCAL_PARTNER_ROLE_LOGIN: "false", REACT_APP_LOCAL_ANALYST_LOGIN: "false", REACT_APP_LOCAL_ADMIN_LOGIN: "false"};
  delete process.env.REACT_APP_API_BASE_URL;
  AbortSignal.timeout = jest.fn(() => undefined);
  app = {use: jest.fn(), post: jest.fn()}; mockProxyOptions.length = 0; global.fetch = jest.fn();
});
afterEach(() => {process.env = {...original};});
const req = (overrides = {}) => ({url: "/api/partner-programmes", socket: {remoteAddress: "127.0.0.1"}, get: key => ({host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000", "sec-fetch-site": "same-origin", authorization: "Bearer fixture.token.signature", ...overrides})[key]});
const response = () => {const res = {set: jest.fn(), status: jest.fn(), json: jest.fn(), sendStatus: jest.fn()}; res.status.mockReturnValue(res); return res;};
test("keeps ordinary API on main and installs an isolated fixed insurer proxy", () => {
  setupProxy(app);
  expect(mockProxyOptions.find(args => args[0] === "/api")[1].target).toBe("http://127.0.0.1:8360");
  const options = mockProxyOptions.find(args => args[0]?.target === "http://127.0.0.1:8364")[0];
  expect(options.pathRewrite).toEqual({"^/_local/insurer-api": ""});
  const proxyReq = {setHeader: jest.fn(), removeHeader: jest.fn()}; options.onProxyReq(proxyReq, req());
  expect(proxyReq.setHeader).toHaveBeenCalledWith("authorization", "fixture.token.signature");
  expect(proxyReq.removeHeader).toHaveBeenCalledWith("cookie");
  const proxyRes = {headers: {"set-cookie": ["private"]}}; options.onProxyRes(proxyRes); expect(proxyRes.headers["set-cookie"]).toBeUndefined();
});
test("prefix rejects cross-origin or missing bearer tokens without falling through to main", () => {
  setupProxy(app); const guard = app.use.mock.calls.find(args => args[0] === "/_local/insurer-api")[1];
  for (const overrides of [{authorization: undefined}, {host: "live.invalid"}, {origin: "https://live.invalid"}, {"sec-fetch-site": "cross-site"}]) {
    const res = response(); const next = jest.fn(); guard(req(overrides), res, next); expect(res.status).toHaveBeenCalledWith(403); expect(next).not.toHaveBeenCalled();
  }
  const next = jest.fn(); guard(req(), response(), next); expect(next).toHaveBeenCalledTimes(1);
});
test.each(["https://live.invalid", "8360", "8005", ""])("rejects unsafe insurer backend configuration %s", port => {
  process.env.HOMETRUTH_LOCAL_INSURER_API_PORT = port; expect(() => setupProxy(app)).toThrow(/dedicated 8364 API/);
});
test("insurer shortcut authenticates on dedicated service, leaving other shortcuts on main", async () => {
  setupProxy(app);
  mockReadFile.mockResolvedValue(JSON.stringify({synthetic: true, programmeKey: "kan25-insurer-preview-v1", sponsorEmail: "sponsor.insurer.demo@example.invalid", password: "x".repeat(40)}));
  fetch.mockResolvedValue({ok: true, json: async () => ({data: {token: "synthetic-token", user: {email: "sponsor.insurer.demo@example.invalid", role: "user"}}})});
  const handler = app.post.mock.calls.find(args => args[0] === "/_local/insurer-sponsor-login")[1];
  await handler(req({"x-hometruth-local-insurer-sponsor": "1"}), response());
  expect(fetch).toHaveBeenCalledWith("http://127.0.0.1:8364/api/auth/login", expect.any(Object));
});

test.each(["/api/../auth", "/api/%2e%2e/auth", "/api/%252e%252e/auth", "/api/%5c..%5c/auth"])("blocks prefix traversal %s", path => {
  setupProxy(app); const guard = app.use.mock.calls.find(args => args[0] === "/_local/insurer-api")[1];
  const request = req(); request.url = path; const res = response(); const next = jest.fn(); guard(request, res, next);
  expect(res.sendStatus).toHaveBeenCalledWith(400); expect(next).not.toHaveBeenCalled();
});
