import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminPropertyClaims, {
  PropertyClaimsQueue,
} from "./AdminPropertyClaims";
import { claimRequest } from "../services/demoPropertyClaims";
import { localAddressLookupEnabled } from "../utils/demoEntry";
jest.mock("../services/demoPropertyClaims", () => ({
  ...jest.requireActual("../services/demoPropertyClaims"),
  claimRequest: jest.fn(),
}));
jest.mock("../utils/demoEntry", () => ({
  localAddressLookupEnabled: jest.fn(),
}));
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { token: "reviewer" } }),
}));
const claim = {
  id: "claim-one",
  address: "Synthetic Flat",
  postcode: "BN1",
  relationship_type: "tenant",
  status: "pending",
  evidence_status: "submitted",
  applicant: { name: "Maya", email: "synthetic@example.invalid" },
  evidence_expires_at: "2099-12-31",
  evidence: {
    synthetic: true,
    restricted: true,
    relationship_type: "tenant",
    reference: "synthetic-proof",
    valid_from: "2026-01-01",
    valid_to: "2099-12-31",
    provenance: "fixture",
  },
};
const show = () =>
  render(
    <MemoryRouter>
      <PropertyClaimsQueue token="reviewer" />
    </MemoryRouter>,
  );
beforeEach(() => jest.clearAllMocks());
test("requires a review reason and submits only decision and reason after showing proof", async () => {
  claimRequest
    .mockResolvedValueOnce({ claims: [claim] })
    .mockResolvedValueOnce({ ...claim, status: "approved" })
    .mockResolvedValue({ claims: [] });
  show();
  expect(await screen.findByText("synthetic-proof")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Save review decision" }),
  ).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Decision"), {
    target: { value: "approved" },
  });
  fireEvent.change(screen.getByLabelText("Review reason (required)"), {
    target: { value: "Checked current tenancy" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save review decision" }));
  await waitFor(() =>
    expect(claimRequest).toHaveBeenCalledWith("/claim-one/review", {
      token: "reviewer",
      method: "POST",
      body: { decision: "approved", reason: "Checked current tenancy" },
    }),
  );
  expect(
    await screen.findByText("No claims awaiting review."),
  ).toBeInTheDocument();
});
test("missing proof cannot approve, but can request evidence", async () => {
  claimRequest.mockResolvedValue({
    claims: [{ ...claim, evidence: null, evidence_status: "missing" }],
  });
  show();
  expect(await screen.findByText(/No proof available/)).toBeInTheDocument();
  expect(
    screen.getByRole("option", { name: "Approve scoped summary access" }),
  ).toBeDisabled();
  expect(screen.getByLabelText("Decision")).toHaveValue("needs_more_evidence");
});
test("forbidden reviewer gets no private claim data and retry can recover", async () => {
  claimRequest
    .mockRejectedValueOnce({ status: 403 })
    .mockResolvedValue({ claims: [] });
  show();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "admin role alone",
  );
  expect(screen.queryByText("Maya")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Refresh queue" }));
  expect(
    await screen.findByText("No claims awaiting review."),
  ).toBeInTheDocument();
});
test("disabled synthetic gate never requests private data", () => {
  localAddressLookupEnabled.mockReturnValue(false);
  render(
    <MemoryRouter>
      <AdminPropertyClaims />
    </MemoryRouter>,
  );
  expect(
    screen.getByText(/unavailable in this environment/),
  ).toBeInTheDocument();
  expect(claimRequest).not.toHaveBeenCalled();
});
test("decision failure preserves reason without implying approval", async () => {
  claimRequest
    .mockResolvedValueOnce({ claims: [claim] })
    .mockRejectedValue({ status: 422 });
  show();
  await screen.findByText("synthetic-proof");
  fireEvent.change(screen.getByLabelText("Review reason (required)"), {
    target: { value: "Needs proof" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save review decision" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "independently supplied proof",
  );
  expect(screen.getByLabelText("Review reason (required)")).toHaveValue(
    "Needs proof",
  );
});
test("account switch in another tab clears private queue", async () => {
  localAddressLookupEnabled.mockReturnValue(true);
  localStorage.setItem("token", "reviewer");
  claimRequest.mockResolvedValue({ claims: [claim] });
  render(
    <MemoryRouter>
      <AdminPropertyClaims />
    </MemoryRouter>,
  );
  await screen.findByText("synthetic-proof");
  localStorage.removeItem("token");
  fireEvent(window, new StorageEvent("storage", { key: "token" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Your session changed");
  expect(screen.queryByText("synthetic-proof")).not.toBeInTheDocument();
});

test("network failure shows a retryable queue error", async () => {
  claimRequest
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce({ claims: [] });
  show();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn’t load the review queue",
  );
  fireEvent.click(screen.getByRole("button", { name: "Refresh queue" }));
  expect(
    await screen.findByText("No claims awaiting review."),
  ).toBeInTheDocument();
});
