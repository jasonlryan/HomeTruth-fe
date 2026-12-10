import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import SponsorReviewReport, { printableSponsorReport } from "./SponsorReviewReport";
const definitions = {version: "partner-evidence-v1", minimumParticipants: 10, minimumCell: 5, metrics: [{key: "taskEngagement", label: "Task engagement", coverage: "instrumented"}]};
const report = {state: "available", month: "2026-10", generatedAt: "2026-12-10T12:00:00Z", programme: {name: "Synthetic insurer"}, partitions: [{campaign: {id: 1, name: "Autumn"}, state: "available", eligibleParticipants: 10, metrics: [{key: "taskEngagement", state: "measured", count: 5, rate: 50}]}]};
test("shows task response with a decision and its actual limits", () => {
  render(<SponsorReviewReport report={report} definitions={definitions} syntheticInsurer />);
  expect(screen.getByText("Synthetic insurer programme · Demonstration evidence")).toBeInTheDocument();
  expect(screen.getByText("5 of 10 eligible participants responded to a task (50%).")).toBeInTheDocument();
  expect(screen.getByText(/Task response includes completion, dismissal/)).toBeInTheDocument();
  expect(screen.getByRole("heading", {name: "Next decision"})).toBeInTheDocument();
});
test("print uses escaped markup and never reveals protected metrics", () => {
  const protectedReport = {...report, programme: {name: '<script>alert("unsafe")</script>'}, partitions: [{...report.partitions[0], metrics: [{key: "taskEngagement", state: "suppressed", count: null, rate: null}]}]};
  const output = printableSponsorReport(protectedReport, definitions, true);
  expect(output).toContain("Protected");
  expect(output).not.toContain("null%");
  expect(output).not.toContain('<script>alert("unsafe")</script>');
  expect(output).not.toContain("responded to a task (50%)");
  expect(output).toContain("partner-evidence-v1");
});

const insurerReport = {
  ...report,
  partitions: [{...report.partitions[0], metrics: [
    {key: "propertySetup", state: "measured", count: 10, rate: 100},
    ...report.partitions[0].metrics,
  ]}],
};
const decision = "Hold broad rollout. Authorise a small usability test.";
const printBody = (data, insurer = true) => new DOMParser().parseFromString(
  printableSponsorReport(data, definitions, insurer), "text/html",
).body;

test("insurer proposal precedes measured evidence and specifies a test before any scale decision", () => {
  const {container} = render(<SponsorReviewReport report={insurerReport} definitions={definitions} syntheticInsurer />);
  expect(screen.getByRole("heading", {name: "What should the sponsor do next?"})).toBeInTheDocument();
  const proposal = container.querySelector('[aria-label="Proposed sponsor decision"]');
  expect(proposal).toHaveTextContent(decision);
  expect(proposal).toHaveTextContent("find a reminder’s source and date, then choose an appropriate next step");
  expect(proposal).toHaveTextContent("Before starting, agree a success target");
  expect(proposal).toHaveTextContent("delivery cost per additional successful household");
  expect(proposal).toHaveTextContent("comparison with the current journey");
  expect(proposal).toHaveTextContent("not a funding approval");
  expect(proposal).toHaveTextContent("Insurer evidence to collect · unmeasured:");
  expect(proposal).toHaveTextContent("households able to locate their stop tap / households tested");
  expect(proposal).toHaveTextContent("distinguishing homeowner-reported from evidenced action");
  expect(proposal).toHaveTextContent("Later, the insurer would evaluate claim frequency and severity against comparable insured exposure");
  expect(proposal).toHaveTextContent("Service reminders are not evidence of water prevention");
  const setup = screen.getByText("10 of 10 reporting-eligible participants recorded property setup (100%).");
  const task = screen.getByText("5 of 10 eligible participants responded to a task (50%).");
  expect(proposal.compareDocumentPosition(setup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(setup.compareDocumentPosition(task) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByText(/These are separate aggregate measures, not a funnel/)).toHaveTextContent("invited population and overlap between measures are unknown");
  expect(screen.getByText(/Synthetic fixture activity does not establish/)).toHaveTextContent("delivery cost and comparison with the current journey are not measured here");
});

test.each([
  ["suppressed task", [{key: "propertySetup", state: "measured", count: 10, rate: 100}, {key: "taskEngagement", state: "suppressed", count: 93751, rate: 93751}]],
  ["suppressed setup", [{key: "propertySetup", state: "suppressed", count: 93751, rate: 93751}, {key: "taskEngagement", state: "measured", count: 5, rate: 50}]],
  ["missing setup", [{key: "taskEngagement", state: "measured", count: 5, rate: 50}]],
  ["unknown task rate", [{key: "propertySetup", state: "measured", count: 10, rate: 100}, {key: "taskEngagement", state: "measured", count: 5, rate: null}]],
])("does not infer an insurer decision from %s on screen or in print", (_, metrics) => {
  const data = {...insurerReport, partitions: [{...insurerReport.partitions[0], metrics}]};
  const {container} = render(<SponsorReviewReport report={data} definitions={definitions} syntheticInsurer />);
  expect(container.querySelector('[aria-label="Proposed sponsor decision"]')).toBeNull();
  expect(screen.getByRole("heading", {name: "Next decision"})).toBeInTheDocument();
  expect(container).not.toHaveTextContent("93751");
  expect(printBody(data).textContent).not.toContain(decision);
  expect(printBody(data).textContent).not.toContain("93751");
  expect(printBody(data).textContent).not.toContain("null%");
});

test.each(["suppressed", "no_data"])("hides all counts and proposal for a %s campaign", state => {
  const data = {...insurerReport, partitions: [{...insurerReport.partitions[0], state, eligibleParticipants: 93751}]};
  const {container} = render(<SponsorReviewReport report={data} definitions={definitions} syntheticInsurer />);
  expect(container).not.toHaveTextContent("93751");
  expect(container).not.toHaveTextContent(decision);
  expect(container.querySelector("table")).toBeNull();
  const printed = printBody(data);
  expect(printed.textContent).not.toContain("93751");
  expect(printed.textContent).not.toContain(decision);
  expect(printed.querySelector("table")).toBeNull();
});

test("generic programmes keep their existing decision without insurer-specific interpretation", () => {
  render(<SponsorReviewReport report={insurerReport} definitions={definitions} />);
  expect(screen.getByRole("heading", {name: "What participation did this programme record?"})).toBeInTheDocument();
  expect(screen.getByRole("heading", {name: "Next decision"})).toBeInTheDocument();
  expect(screen.queryByText(decision)).not.toBeInTheDocument();
  expect(screen.queryByText(/reporting-eligible participants recorded property setup/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Synthetic fixture activity does not establish/)).not.toBeInTheDocument();
  expect(printBody(insurerReport, false).textContent).not.toContain(decision);
  expect(screen.queryByText(/Insurer evidence to collect/)).not.toBeInTheDocument();
});

test("print preserves the complete insurer decision, measured context and privacy limits", () => {
  const {container} = render(<SponsorReviewReport report={insurerReport} definitions={definitions} syntheticInsurer />);
  const printed = printBody(insurerReport);
  // Compare all report prose and cells, rather than just a duplicated headline.
  const normalize = element => element.textContent.replace(/\s+/g, " ").trim();
  expect(normalize(printed.querySelector("article"))).toBe(normalize(container.querySelector("article")));
  expect(printed.querySelector('[aria-label="Proposed sponsor decision"]').textContent).toContain(decision);
  expect(printed.textContent).toContain("Protected values are withheld, not zero");
  expect(printed.textContent).toContain("Insurer evidence to collect · unmeasured:");
  expect(printed.textContent).toContain("Service reminders are not evidence of water prevention");
  expect(printed.textContent).toContain("does not establish prevention, claims, underwriting, credit or financial outcomes");
});
