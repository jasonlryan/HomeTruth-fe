import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import PartnerProgrammeWorkspace from "./PartnerProgrammeWorkspace";
import { getPartnerProgramme, getPartnerProgrammes, getPartnerEvidence,
  getPartnerEvidenceDefinitions } from "../api/api";

jest.mock("../api/api", () => ({
  getPartnerProgramme: jest.fn(), getPartnerProgrammes: jest.fn(),
  getPartnerEvidence: jest.fn(), getPartnerEvidenceDefinitions: jest.fn(),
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
