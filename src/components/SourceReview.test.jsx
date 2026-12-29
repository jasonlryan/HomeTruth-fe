import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SourceReview from "./SourceReview";
import api from "../api/api";
jest.mock("../api/api", () => ({ post: jest.fn() }));
const card = {
  key: "sample",
  id: 8,
  revision: 2,
  status: "pending",
  scope: "Personal",
  origin: "preference",
  title: "Choose settings",
  why: "Select only what you want",
  values: {
    prefs: {
      communication_style: "bullet_points",
      communication_tone: "friendly",
    },
  },
};
const response = (c) => ({ data: { data: { cards: [c], notes: [] } } });
beforeEach(() => {
  jest.resetAllMocks();
  api.post.mockResolvedValue(response(card));
});
test("selective carry-forward starts unchecked and sends only the chosen setting and target", async () => {
  render(<SourceReview context={{ area: "home", home: 12 }} />);
  fireEvent.click(await screen.findByText("Review home suggestions"));
  fireEvent.click(await screen.findByText("Apply selected settings"));
  expect(screen.getAllByRole("checkbox").every((c) => !c.checked)).toBe(true);
  fireEvent.click(screen.getByLabelText(/Tone/));
  fireEvent.click(screen.getByLabelText(/Use my selection/));
  fireEvent.click(screen.getByText("Apply selected settings"));
  await waitFor(() =>
    expect(api.post).toHaveBeenLastCalledWith("/api/action-review", {
      area: "home",
      home: 12,
      key: "sample",
      id: 8,
      revision: 2,
      decision: "approve",
      details: { communication_tone: true, confirm: true },
    }),
  );
});
test("simulated sharing requires the exact preview and explicit confirmation", async () => {
  api.post.mockResolvedValue(
    response({
      ...card,
      origin: "plan",
      progress: "planned",
      status: "approved",
      value: {
        scope: "Loft",
        priorities: "Heat",
        budget: "200",
        constraints: "private",
        disclosures: [],
        preview: { scope: "Loft", priorities: "Heat", recipient: "Builder" },
      },
      token: "sealed",
    }),
  );
  render(<SourceReview context={{ area: "home", home: 4 }} />);
  fireEvent.click(await screen.findByText("Review home suggestions"));
  fireEvent.click(await screen.findByText("Review disclosure"));
  const check = screen.getByRole("checkbox");
  expect(check).toBeRequired();
  expect(check).not.toBeChecked();
  expect(check.closest("form")).not.toHaveTextContent("200");
  fireEvent.click(check);
  fireEvent.click(screen.getByText("Confirm simulated disclosure"));
  await waitFor(() =>
    expect(api.post.mock.calls.at(-1)[1].details).toEqual({
      confirm: true,
      token: "sealed",
    }),
  );
});
test("simulated urgent information appears before opening the panel", async () => {
  api.post.mockResolvedValue(
    response({
      ...card,
      origin: "event",
      status: "available",
      why: "Simulated alert",
    }),
  );
  render(<SourceReview context={{ area: "home", home: 4 }} />);
  expect(await screen.findByText("Simulated alert")).toBeVisible();
  expect(screen.queryByText("Review")).toBeNull();
});
