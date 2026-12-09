import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PropertyClaimJourney } from "./DemoPropertyClaim";
import { useAuth } from "../context/AuthContext";
import { claimRequest, CLAIM_PATH } from "../services/demoPropertyClaims";
jest.mock("../context/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../services/demoPropertyClaims", () => ({
  ...jest.requireActual("../services/demoPropertyClaims"),
  claimRequest: jest.fn(),
}));
const user = { id: 7, email: "maya.demo@example.invalid", token: "secret" };
const id = "11111111-1111-4111-8111-111111111111";
const receipt = {
  id,
  status: "pending",
  relationship_type: "tenant",
  evidence_status: "submitted",
};
const mount = (path = CLAIM_PATH) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <PropertyClaimJourney />
    </MemoryRouter>,
  );
beforeEach(() => {
  sessionStorage.clear();
  localStorage.setItem("token", "secret");
  useAuth.mockReturnValue({ user, loading: false });
  claimRequest.mockReset();
});
test("anonymous exact selection continues through login without submitting", () => {
  useAuth.mockReturnValue({ user: null, loading: false });
  mount();
  expect(
    screen.getByRole("link", { name: "Log in to continue this claim" }),
  ).toHaveAttribute(
    "href",
    `/login?redirect=${encodeURIComponent(CLAIM_PATH)}`,
  );
  expect(claimRequest).not.toHaveBeenCalled();
});
test("role confirmation submits only selection and role, with automatically attached proof", async () => {
  claimRequest.mockImplementation((path) =>
    Promise.resolve(path === "" ? { id } : receipt),
  );
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Submit private claim" }));
  expect(
    await screen.findByText("Synthetic proof attached automatically", {
      exact: false,
    }),
  ).toBeInTheDocument();
  expect(claimRequest).toHaveBeenCalledWith("", {
    token: "secret",
    method: "POST",
    body: {
      address_selection_id: "demo-brighton:456",
      relationship_type: "tenant",
    },
  });
  expect(claimRequest).not.toHaveBeenCalledWith(
    expect.stringContaining("/access"),
    expect.anything(),
  );
});
test("pending owner has missing evidence and no access request", async () => {
  claimRequest.mockResolvedValue({
    ...receipt,
    relationship_type: "owner",
    evidence_status: "missing",
    missing_evidence: "Current verified owner proof required",
  });
  mount(`${CLAIM_PATH}&claim=${id}`);
  expect(
    await screen.findByText("Current verified owner proof required"),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Your claim is waiting for review."),
  ).toBeInTheDocument();
  expect(claimRequest).toHaveBeenCalledTimes(1);
});
test("approved claim loads scoped summary only and masks previous identity immediately", async () => {
  claimRequest
    .mockResolvedValueOnce({ ...receipt, status: "approved" })
    .mockResolvedValueOnce({
      address: "Exact flat",
      postcode: "BN1",
      relationship_type: "tenant",
      property: { property_type: "flat" },
      tenancy: { valid_from: "2026", valid_to: "2027" },
    });
  const view = mount(`${CLAIM_PATH}&claim=${id}`);
  expect(
    await screen.findByRole("region", { name: "Approved scoped summary" }),
  ).toHaveTextContent("Exact flat");
  localStorage.setItem("token", "other");
  useAuth.mockReturnValue({
    user: { ...user, id: 8, token: "other" },
    loading: false,
  });
  claimRequest.mockRejectedValue(
    new Error("Claim unavailable for this account or demo."),
  );
  view.rerender(
    <MemoryRouter>
      <PropertyClaimJourney />
    </MemoryRouter>,
  );
  expect(screen.queryByText("Exact flat")).not.toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Claim unavailable",
  );
});
test("late response cannot show another account receipt", async () => {
  let resolve;
  claimRequest.mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const view = mount(`${CLAIM_PATH}&claim=${id}`);
  await waitFor(() => expect(claimRequest).toHaveBeenCalledTimes(1));
  useAuth.mockReturnValue({ user: null, loading: false });
  view.rerender(
    <MemoryRouter>
      <PropertyClaimJourney />
    </MemoryRouter>,
  );
  await act(async () => resolve(receipt));
  expect(
    screen.queryByRole("region", { name: "Your claim status" }),
  ).not.toBeInTheDocument();
});
test("access denial keeps current receipt and cross-tab account switch hides it", async () => {
  claimRequest
    .mockResolvedValueOnce({ ...receipt, status: "approved" })
    .mockRejectedValueOnce(new Error("Current access denied."));
  mount(`${CLAIM_PATH}&claim=${id}`);
  expect(
    await screen.findByRole("region", { name: "Your claim status" }),
  ).toHaveTextContent("approved");
  expect(screen.getByRole("alert")).toHaveTextContent("Current access denied.");
  localStorage.setItem("token", "other");
  act(() =>
    window.dispatchEvent(
      new StorageEvent("storage", { key: "token", newValue: "other" }),
    ),
  );
  expect(
    screen.queryByRole("region", { name: "Your claim status" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Log in to continue this claim" }),
  ).toBeInTheDocument();
});

test("a reset forgets only the current account’s missing saved claim and never resubmits", async () => {
  const key = "demo-property-claim:7:demo-brighton:456";
  const other = "demo-property-claim:8:demo-brighton:456";
  sessionStorage.setItem(key, id);
  sessionStorage.setItem(other, id);
  claimRequest.mockRejectedValue(
    Object.assign(new Error("Claim unavailable"), { status: 404 }),
  );
  mount();
  await screen.findByRole("button", { name: "Submit private claim" });
  expect(sessionStorage.getItem(key)).toBeNull();
  expect(sessionStorage.getItem(other)).toBe(id);
  expect(claimRequest.mock.calls.every(([, options]) => !options.method)).toBe(
    true,
  );
});
test("switching accounts carries only the public dwelling selection", async () => {
  claimRequest.mockResolvedValue(receipt);
  mount(CLAIM_PATH + "&claim=" + id);
  const link = await screen.findByRole("link", { name: "Switch demo account" });
  expect(decodeURIComponent(link.getAttribute("href"))).toContain(CLAIM_PATH);
  expect(link.getAttribute("href")).not.toContain(id);
});

test("returning to the tab while a new claim is submitting keeps the submit button disabled", () => {
  claimRequest.mockReturnValue(new Promise(() => {}));
  mount();
  const submit = screen.getByRole("button", { name: "Submit private claim" });
  fireEvent.click(submit);
  fireEvent.focus(window);
  expect(submit).toBeDisabled();
  expect(claimRequest).toHaveBeenCalledTimes(1);
});
