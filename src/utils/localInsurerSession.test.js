import { isLocalDemoOrigin } from "./localDemo";
import { clearLocalInsurerSession, setLocalInsurerSession, routeLocalInsurerRequest, insurerStorageChanged } from "./localInsurerSession";
jest.mock("./localDemo", () => ({isLocalDemoOrigin: jest.fn()}));
const original = {...process.env};
const user = {id: 23, role: "user", email: "sponsor.insurer.demo@example.invalid"};
const config = {url: "/api/partner-programmes", baseURL: "http://main.invalid", headers: {}};
beforeEach(() => {
  localStorage.clear(); isLocalDemoOrigin.mockReturnValue(true);
  Object.assign(process.env, {REACT_APP_LOCAL_INSURER_API: "true", REACT_APP_LOCAL_INSURER_PREVIEW: "true", REACT_APP_LOCAL_APPLIANCE_FLOW: "true"});
});
afterEach(() => {process.env = {...original};});
function signIn() {
  localStorage.setItem("token", "insurer-token"); localStorage.setItem("userId", "23"); localStorage.setItem("user_email", user.email);
  setLocalInsurerSession("insurer-sponsor", "insurer-token", user);
}
test("routes only the explicitly authenticated synthetic session through the same-origin prefix and survives reload", () => {
  signIn();
  expect(routeLocalInsurerRequest(config, localStorage.getItem("token"))).toEqual({...config, baseURL: "", url: "/_local/insurer-api/api/partner-programmes", headers: {Authorization: "Bearer insurer-token"}});
  expect(routeLocalInsurerRequest(config, "insurer-token").url).toContain("/_local/insurer-api/");
});
test("normal users, anonymous requests, unflagged and nonlocal origins keep normal routing", () => {
  expect(routeLocalInsurerRequest(config, null)).toBe(config);
  localStorage.setItem("user_email", "maya.demo@example.invalid");
  expect(routeLocalInsurerRequest(config, "maya-token")).toBe(config);
  signIn(); isLocalDemoOrigin.mockReturnValue(false);
  expect(routeLocalInsurerRequest(config, "insurer-token")).toBe(config);
  isLocalDemoOrigin.mockReturnValue(true); process.env.REACT_APP_LOCAL_INSURER_API = "false";
  expect(routeLocalInsurerRequest(config, "insurer-token")).toBe(config);
});
test("changed token, unknown identity, missing marker and external paths fail closed", () => {
  signIn(); expect(() => routeLocalInsurerRequest(config, "main-token")).toThrow(/session changed/);
  expect(() => routeLocalInsurerRequest({...config, url: "https://live.invalid/api/users"}, "insurer-token")).toThrow(/same-origin/);
  expect(() => setLocalInsurerSession("insurer-sponsor", "token", {...user, email: "other@example.invalid"})).toThrow(/identity/);
  expect(() => routeLocalInsurerRequest(config, "insurer-token")).toThrow(/local sign-in shortcut/);
});
test("ordinary login remains on main and clearing the marker permits switching to Maya", () => {
  signIn(); expect(routeLocalInsurerRequest({...config, url: "/api/auth/login"}, "insurer-token").url).toBe("/api/auth/login");
  clearLocalInsurerSession(); localStorage.setItem("user_email", "maya.demo@example.invalid");
  expect(routeLocalInsurerRequest(config, "maya-token")).toBe(config);
});

test("account changes in another tab invalidate mounted insurer or main data", () => {
  expect(insurerStorageChanged({storageArea: localStorage, key: "token", oldValue: "old", newValue: "new"})).toBe(true);
  expect(insurerStorageChanged({storageArea: localStorage, key: null, oldValue: null, newValue: null})).toBe(true);
  expect(insurerStorageChanged({storageArea: localStorage, key: "user_name", oldValue: "old", newValue: "new"})).toBe(false);
  expect(insurerStorageChanged({storageArea: sessionStorage, key: "token", oldValue: "old", newValue: "new"})).toBe(false);
});
