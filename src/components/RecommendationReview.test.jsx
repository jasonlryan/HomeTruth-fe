import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import RecommendationReview from "./RecommendationReview";
import { listRecommendations, reviewRecommendation } from "../api/api";
jest.mock("../api/api", () => ({
  listRecommendations: jest.fn(),
  reviewRecommendation: jest.fn(),
}));
const row = {
  id: 11,
  revision: 2,
  status: "pending",
  source: "Condition survey",
  page: 1,
  title: "Request an inspection",
  verb: "Investigate",
  excerpt: "Author wording",
};
beforeEach(() => {
  jest.resetAllMocks();
  listRecommendations.mockResolvedValue([row]);
  reviewRecommendation.mockResolvedValue({});
});
test("reviewing a source does not create work and approval passes the exact version", async () => {
  const approved = jest.fn();
  render(<RecommendationReview home={42} onApproved={approved} />);
  fireEvent.click(await screen.findByText("Read the source passage"));
  expect(screen.getByText("Author wording")).toBeVisible();
  expect(reviewRecommendation).not.toHaveBeenCalled();
  listRecommendations.mockResolvedValue([]);
  fireEvent.click(screen.getByText("Approve follow-up"));
  await waitFor(() => expect(approved).toHaveBeenCalledTimes(1));
  expect(reviewRecommendation).toHaveBeenCalledWith(42, 11, {
    revision: 2,
    decision: "approve",
  });
  await waitFor(() => expect(screen.queryByText(row.title)).toBeNull());
});
test("retry after revoked evidence removes stale content", async () => {
  render(<RecommendationReview home={42} />);
  const button = await screen.findByText("Approve follow-up");
  listRecommendations.mockResolvedValue([]);
  reviewRecommendation.mockRejectedValue(new Error("Denied"));
  fireEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Review unavailable",
  );
  expect(screen.queryByText(row.title)).toBeNull();
});
test("a blocked action cannot be approved or reconsidered", async () => {
  listRecommendations.mockResolvedValue([{ ...row, status: "blocked" }]);
  render(<RecommendationReview home={42} />);
  expect(await screen.findByRole("status")).toHaveTextContent(row.title);
  expect(screen.queryByRole("button")).toBeNull();
});
