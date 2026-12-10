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
