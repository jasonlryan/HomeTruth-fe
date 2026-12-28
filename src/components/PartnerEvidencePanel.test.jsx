import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import PartnerEvidencePanel from "./PartnerEvidencePanel";
import { isLocalDemoOrigin } from "../utils/localDemo";
import {
  getPartnerEvidence,
  getPartnerEvidenceDefinitions,
  exportPartnerEvidence,
} from "../api/api";
jest.mock("../utils/localDemo", () => ({isLocalDemoOrigin: jest.fn(() => true)}));
jest.mock("../api/api", () => ({
  getPartnerEvidence: jest.fn(),
  getPartnerEvidenceDefinitions: jest.fn(),
  exportPartnerEvidence: jest.fn(),
}));
const entry = {
  programme: { id: 3 },
  capabilities: ["report:view", "report:export"],
};
const definitions = {
  minimumParticipants: 10,
  minimumCell: 5,
  denominator: "Current consent required",
  interpretation: "Recorded engagement",
  metrics: [
    {
      key: "activation",
      label: "Activation",
      definition: "Recorded signup",
      sources: ["signup_completed"],
      coverage: "instrumented",
      unit: "participants",
    },
  ],
};
beforeEach(() => {
  jest.clearAllMocks();
  isLocalDemoOrigin.mockReturnValue(true);
  getPartnerEvidenceDefinitions.mockResolvedValue(definitions);
});
test("shows protected cells without turning null into zero", async () => {
  getPartnerEvidence.mockResolvedValue({
    state: "available",
    month: "2026-09",
    generatedAt: "2026-10-25T00:00:00Z",
    partitions: [
      {
        campaign: { id: 5, name: "Autumn campaign" },
        state: "available",
        eligibleParticipants: 10,
        metrics: [
          { key: "activation", state: "suppressed", count: null, rate: null },
        ],
      },
    ],
  });
  render(<PartnerEvidencePanel entry={entry} />);
  fireEvent.click(screen.getByRole("button", { name: "Load evidence" }));
  expect(await screen.findByText("Protected")).toBeInTheDocument();
  expect(screen.queryByText("0 · 0%")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Download review pack" }),
  ).toBeInTheDocument();
});
test("clears old evidence when filters change or access is denied", async () => {
  getPartnerEvidence
    .mockResolvedValueOnce({
      state: "available",
      month: "2026-09",
      generatedAt: "2026-10-25T00:00:00Z",
      partitions: [
        {
          campaign: { id: 5, name: "Hidden group" },
          state: "suppressed",
          metrics: [],
        },
      ],
    })
    .mockRejectedValueOnce({
      response: { data: { message: "Access denied" } },
    });
  render(<PartnerEvidencePanel entry={entry} />);
  fireEvent.click(screen.getByRole("button", { name: "Load evidence" }));
  expect(await screen.findByText(/Evidence is suppressed/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Calendar month"), {
    target: { value: "2026-08" },
  });
  expect(
    screen.queryByRole("heading", { name: "Hidden group" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Load evidence" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Access denied");
  expect(
    screen.queryByRole("button", { name: "Download review pack" }),
  ).not.toBeInTheDocument();
});
test("keeps approval-required reports empty and limits privacy auditors to definitions", async () => {
  getPartnerEvidence.mockResolvedValue({
    state: "approval_required",
    partitions: [],
  });
  const { unmount } = render(<PartnerEvidencePanel entry={entry} />);
  fireEvent.click(screen.getByRole("button", { name: "Load evidence" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "awaits product and privacy approval",
  );
  unmount();
  render(
    <PartnerEvidencePanel
      entry={{
        programme: { id: 3 },
        capabilities: ["report:definitions:view"],
      }}
    />,
  );
  expect(
    await screen.findByText("Metric definitions and coverage"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Load evidence" }),
  ).not.toBeInTheDocument();
});

test("exports freshly authorized evidence and handles export denial without keeping stale metrics", async () => {
  getPartnerEvidence.mockResolvedValue({
    state: "available",
    month: "2026-09",
    generatedAt: "2026-10-25T00:00:00Z",
    partitions: [],
  });
  exportPartnerEvidence.mockRejectedValue({
    response: { data: { message: "Export denied" } },
  });
  render(<PartnerEvidencePanel entry={entry} />);
  fireEvent.click(screen.getByRole("button", { name: "Load evidence" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Download review pack" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Export denied");
  expect(exportPartnerEvidence).toHaveBeenCalledWith(
    3,
    expect.objectContaining({ month: expect.any(String) }),
  );
  expect(
    screen.queryByRole("button", { name: "Download review pack" }),
  ).not.toBeInTheDocument();
});


test("prints only a freshly authorised response and clears stale preview on denial", async () => {
  getPartnerEvidence.mockResolvedValue({state: "available", month: "2026-09", partitions: [], generatedAt: "2026-10-25T00:00:00Z"});
  exportPartnerEvidence.mockRejectedValue({response: {data: {message: "Print denied"}}});
  render(<PartnerEvidencePanel entry={entry} />);
  fireEvent.click(screen.getByRole("button", {name: "Load evidence"}));
  fireEvent.click(await screen.findByRole("button", {name: "Print sponsor report"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("Print denied");
  expect(exportPartnerEvidence).toHaveBeenCalledWith(3, expect.objectContaining({month: expect.any(String)}));
  expect(screen.queryByLabelText("Sponsor programme review")).not.toBeInTheDocument();
  expect(screen.queryByTitle("Authorised sponsor report print document")).not.toBeInTheDocument();
});

test("uses the insurer synthetic month only on a local demo origin", async () => {
  getPartnerEvidence.mockResolvedValue({state: "approval_required", partitions: []});
  render(<PartnerEvidencePanel entry={{...entry, programme: {id: 3, programmeKey: "kan25-insurer-preview-v1"}}} loadOnOpen />);
  expect(await screen.findByRole("status")).toHaveTextContent("awaits product and privacy approval");
  expect(getPartnerEvidence).toHaveBeenCalledWith(3, {month: "2026-10"});
});

test("builds print content from the fresh export rather than the displayed snapshot", async () => {
  const frameWindow = jest.spyOn(HTMLIFrameElement.prototype, "contentWindow", "get").mockReturnValue({focus: jest.fn(), print: jest.fn()});
  getPartnerEvidence.mockResolvedValue({state: "available", month: "2026-09", programme: {name: "Old preview"}, partitions: []});
  exportPartnerEvidence.mockResolvedValue({state: "available", month: "2026-09", programme: {name: "Fresh authorized copy"}, definitions, partitions: []});
  render(<PartnerEvidencePanel entry={entry} />);
  fireEvent.click(screen.getByRole("button", {name: "Load evidence"}));
  fireEvent.click(await screen.findByRole("button", {name: "Print sponsor report"}));
  const frame = await screen.findByTitle("Authorised sponsor report print document");
  expect(frame.getAttribute("srcdoc")).toContain("Fresh authorized copy");
  expect(frame.getAttribute("srcdoc")).not.toContain("Old preview");
  fireEvent.change(screen.getByLabelText("Calendar month"), {target: {value: "2026-08"}});
  expect(screen.queryByTitle("Authorised sponsor report print document")).not.toBeInTheDocument();
  frameWindow.mockRestore();
});

test("defaults to the governed water campaign once and keeps other campaigns selectable", async () => {
 const water={campaign:{id:59,name:'Water readiness',campaignKey:'kan59-water-readiness-v1'},state:'available',waterPilot:{version:'water-readiness-v1',synthetic:true,state:'suppressed'}};
 const legacy={campaign:{id:5,name:'Autumn campaign'},state:'no_data'};
 getPartnerEvidence.mockResolvedValue({state:'available',month:'2026-10',partitions:[legacy,water]});
 render(<PartnerEvidencePanel entry={{...entry,programme:{id:3,programmeKey:'kan25-insurer-preview-v1'}}} loadOnOpen />);
 expect(await screen.findByText(/Water pilot evidence is protected/)).toBeInTheDocument();
 expect(screen.getByLabelText('Campaign')).toHaveValue('59');
 expect(screen.getByRole('option',{name:'Autumn campaign'})).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Campaign'),{target:{value:''}});
 fireEvent.click(screen.getByRole('button',{name:'Load evidence'}));
 expect(await screen.findByRole('heading',{name:'Autumn campaign'})).toBeInTheDocument();
 expect(screen.getByLabelText('Campaign')).toHaveValue('');
});

test('uses governed programme month and device campaign defaults, preserving existing campaign options',async()=>{
 const device={campaign:{id:3,name:'LeakBot operations',campaignKey:'kan60-leakbot-device-v1'},state:'available',devicePilot:{version:'device-pilot-v1',synthetic:true,state:'suppressed'}};
 const water={campaign:{id:2,name:'Water readiness',campaignKey:'kan59-water-readiness-v1'},state:'no_data'};
 getPartnerEvidence.mockResolvedValue({state:'available',month:'2026-11',partitions:[water,device]});
 render(<PartnerEvidencePanel entry={{...entry,programme:{id:3,programmeKey:'kan25-insurer-preview-v1',reportingDefaults:{month:'2026-11',campaignKey:'kan60-leakbot-device-v1'}}}} loadOnOpen/>);
 expect(await screen.findByText(/Device pilot evidence is protected/)).toBeInTheDocument();expect(getPartnerEvidence).toHaveBeenCalledWith(3,{month:'2026-11'});
 expect(screen.getByLabelText('Campaign')).toHaveValue('3');expect(screen.getByRole('option',{name:'Water readiness'})).toBeInTheDocument();
});
