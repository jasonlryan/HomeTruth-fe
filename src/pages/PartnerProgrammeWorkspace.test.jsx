import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import PartnerProgrammeWorkspace from "./PartnerProgrammeWorkspace";
import { getPartnerProgramme, getPartnerProgrammes, getPartnerEvidence,
  getPartnerEvidenceDefinitions } from "../api/api";

jest.mock("../api/api", () => ({
  getPartnerProgramme: jest.fn(), getPartnerProgrammes: jest.fn(),
  getPartnerEvidence: jest.fn(), getPartnerEvidenceDefinitions: jest.fn(),
}));
const mockNavigate = jest.fn();
const mockLogout = jest.fn();
jest.mock("react-router-dom", () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => mockNavigate,
}));
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { name: "Graham Sponsor" }, logout: mockLogout }),
}));
jest.mock("../utils/localDemo", () => ({ isLocalDemoOrigin: () => true }));

const entry = {
  assignmentStatus: "active", role: "analyst", capabilities: ["programme:view", "report:view"],
  partner: { name: "Alder Vale Homes", status: "active" },
  programme: { id: 1, name: "Seasonal Home Care", status: "active", programmeKey: "ht331-synthetic-evidence-v1" },
};

test("opening the seeded programme checks access and loads its reporting month; closing hides it", async () => {
  getPartnerProgrammes.mockResolvedValue([entry]);
  getPartnerProgramme.mockResolvedValue(entry);
  getPartnerEvidenceDefinitions.mockResolvedValue(null);
  getPartnerEvidence.mockResolvedValue({state: "approval_required"});
  render(<PartnerProgrammeWorkspace />);
  const open = await screen.findByRole("button", { name: "Open programme" });
  expect(getPartnerEvidence).not.toHaveBeenCalled();
  fireEvent.click(open);
  expect(await screen.findByLabelText("Calendar month")).toHaveValue("2026-10");
  expect(getPartnerProgramme).toHaveBeenCalledWith(1);
  expect(getPartnerEvidence).toHaveBeenCalledWith(1, { month: "2026-10" });
  fireEvent.click(screen.getByRole("button", { name: "Close programme" }));
  expect(screen.queryByLabelText("Calendar month")).toBeNull();
});


beforeEach(() => {
  jest.clearAllMocks();
  getPartnerEvidenceDefinitions.mockResolvedValue(null);
  getPartnerEvidence.mockResolvedValue({state: "approval_required"});
});

test("one active sponsor programme opens through authorised detail and then loads evidence", async () => {
  const sponsor = { ...entry, role: "sponsor" };
  getPartnerProgrammes.mockResolvedValue([sponsor]);
  let resolveDetail;
  getPartnerProgramme.mockImplementation(() => new Promise(resolve => { resolveDetail = resolve; }));
  render(<PartnerProgrammeWorkspace />);
  await waitFor(() => expect(getPartnerProgramme).toHaveBeenCalledWith(1));
  expect(getPartnerEvidence).not.toHaveBeenCalled();
  await act(async () => { resolveDetail(sponsor); });
  expect(await screen.findByLabelText("Calendar month")).toHaveValue("2026-10");
  expect(getPartnerEvidence).toHaveBeenCalledWith(1, { month: "2026-10" });
  expect(screen.getByRole("heading", { name: "Programme review" })).toBeVisible();
  expect(screen.getByText("Graham Sponsor")).toBeVisible();
  expect(screen.getByRole("link", { name: "Back to HomeTruth" })).toHaveAttribute("href", "/");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith("/login", { replace: true });
});

test("multiple programmes remain selectable and paused sponsors never auto-open", async () => {
  getPartnerProgrammes.mockResolvedValue([{ ...entry, role: "sponsor" }, { ...entry, programme: { ...entry.programme, id: 2 } }]);
  const view = render(<PartnerProgrammeWorkspace />);
  expect(await screen.findAllByRole("button", { name: "Open programme" })).toHaveLength(2);
  expect(getPartnerProgramme).not.toHaveBeenCalled();
  view.unmount();
  getPartnerProgrammes.mockResolvedValue([{ ...entry, role: "sponsor", programme: { ...entry.programme, status: "paused" } }]);
  render(<PartnerProgrammeWorkspace />);
  expect(await screen.findByText("Programme paused")).toBeVisible();
  expect(getPartnerProgramme).not.toHaveBeenCalled();
  expect(getPartnerEvidence).not.toHaveBeenCalled();
});

test("a sponsor detail denial stays visible and never loads reporting", async () => {
  getPartnerProgrammes.mockResolvedValue([{ ...entry, role: "sponsor" }]);
  getPartnerProgramme.mockRejectedValue({ response: { data: { message: "Programme assignment revoked." } } });
  render(<PartnerProgrammeWorkspace />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Programme assignment revoked.");
  expect(getPartnerEvidence).not.toHaveBeenCalled();
});

test("refreshing access invalidates an in-flight programme detail", async () => {
  getPartnerProgrammes.mockResolvedValue([entry]);
  let resolveDetail;
  getPartnerProgramme.mockImplementation(() => new Promise(resolve => { resolveDetail = resolve; }));
  render(<PartnerProgrammeWorkspace />);
  fireEvent.click(await screen.findByRole("button", { name: "Open programme" }));
  getPartnerProgrammes.mockResolvedValue([]);
  fireEvent.click(screen.getByRole("button", { name: "Refresh access" }));
  expect(await screen.findByText("No partner programme access")).toBeVisible();
  await act(async () => { resolveDetail(entry); });
  expect(screen.queryByLabelText("Calendar month")).toBeNull();
  expect(getPartnerEvidence).not.toHaveBeenCalled();
});
