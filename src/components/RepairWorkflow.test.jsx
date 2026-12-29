import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import RepairWorkflow from "./RepairWorkflow";
import { repairRecord } from "../api/api";
jest.mock(
  "react-router-dom",
  () => ({ Link: ({ to, children }) => <a href={to}>{children}</a> }),
  { virtual: true },
);
jest.mock("../api/api", () => ({ repairRecord: jest.fn() }));
const s = {
  version: 0,
  choices: [
    { id: "a", assertion: "Staining under gutter", concernId: "joint-1" },
    { id: "b", assertion: "Second joint", concernId: "joint-2" },
  ],
  records: [],
  text: "Private observations",
};
beforeAll(() =>
  Object.defineProperty(window, "crypto", {
    value: { randomUUID: () => "6101aa45-4ee1-4323-9303-54eb50d22c61" },
    configurable: true,
  }),
);
beforeEach(() => jest.resetAllMocks());
test("the selected concern and opt-in alone are posted, with no copied survey data", async () => {
  repairRecord.mockResolvedValue(s);
  render(<RepairWorkflow propertyId="8" taskId="9" home="Alder Walk" />);
  expect(await screen.findByLabelText("Reviewed observation")).toHaveValue("");
  for (const [name, value] of [
    ["Reviewed observation", "b"],
    ["Provider", "Alder"],
    ["Contact email", "alder@example.invalid"],
    ["What would you like quoted?", "Inspect gutter"],
  ])
    fireEvent.change(screen.getByLabelText(name), { target: { value } });
  fireEvent.click(screen.getByText("Preview request"));
  await screen.findByText("Saved to this repair.");
  expect(repairRecord.mock.calls[1][2]).toEqual({
    version: 0,
    key: expect.any(String),
    action: "draft",
    selection: "b",
    name: "Alder",
    email: "alder@example.invalid",
    message: "Inspect gutter",
    include: false,
  });
});
test("a rejected revision clears the private preview", async () => {
  repairRecord
    .mockResolvedValueOnce({
      ...s,
      selected: "a",
      status: "draft",
      requests: [
        {
          id: 1,
          revision: 1,
          recipient_snapshot: { name: "Alder" },
          outbound_payload: {
            recipient: { name: "Alder" },
            message: "Inspect gutter",
          },
        },
      ],
      deliveries: [],
    })
    .mockRejectedValueOnce({
      response: { status: 409, data: { message: "Review again" } },
    });
  render(<RepairWorkflow propertyId="8" taskId="9" home="Alder Walk" />);
  fireEvent.click(await screen.findByText("Approve this preview"));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Review again"),
  );
  expect(screen.queryByText("Private observations")).toBeNull();
  expect(screen.queryByText("Inspect gutter")).toBeNull();
});
