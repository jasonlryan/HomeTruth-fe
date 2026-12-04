import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { HandoverPicker, HandoverReceipt, HomeHandover } from "./Handover";
import {
  previewHandover,
  createHandoverOffer,
  readHandoverOffer,
  acceptHandoverOffer,
  getHandoverWorkspace,
  withdrawHandoverOffer,
  authoriseOwnHandover,
  approveHandoverField,
  releaseHandoverDocument,
} from "../api/api";
jest.mock("../api/api", () => ({
  getPropertyRecords: jest.fn(),
  getHandoverWorkspace: jest.fn(),
  previewHandover: jest.fn(),
  createHandoverOffer: jest.fn(),
  readHandoverOffer: jest.fn(),
  acceptHandoverOffer: jest.fn(),
  withdrawHandoverOffer: jest.fn(),
  downloadHandoverDocument: jest.fn(),
  authoriseOwnHandover: jest.fn(),
  releaseHandoverDocument: jest.fn(),
  approveHandoverField: jest.fn(),
}));
const work = {
  id: "work-1",
  kind: "work",
  value: "Gutter repaired",
  eligible: true,
  defaultSelected: true,
  attributions: ["Maya"],
};
const care = {
  id: "care-1",
  kind: "care",
  value: "Clear leaves each autumn",
  eligible: true,
  defaultSelected: true,
};
const cost = {
  id: "cost-1",
  kind: "cost",
  value: "GBP 360",
  eligible: true,
  defaultSelected: true,
};
const doc = {
  id: "doc-1",
  kind: "document",
  value: "Private invoice",
  eligible: true,
  defaultSelected: true,
};
const workspace = {
  recipients: [
    { id: 2, label: "Incoming owner" },
    { id: 3, label: "Second incoming owner" },
  ],
  statements: [{ fields: [work, care, cost, doc] }],
};
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
beforeEach(() => {
  jest.clearAllMocks();
  previewHandover.mockResolvedValue({
    fields: [work, care],
    omitted: [],
    previewToken: "exact-preview",
  });
  createHandoverOffer.mockResolvedValue({ id: 7, status: "pending" });
});
function picker() {
  return render(<HandoverPicker propertyId={1} workspace={workspace} />);
}
async function review() {
  fireEvent.change(screen.getByLabelText("Incoming owner"), {
    target: { value: "2" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Review recipient preview" }),
  );
  return screen.findByRole("button", { name: "Share this selection once" });
}
test("preselects only eligible work and care even if cost or document defaults are incorrectly flagged", async () => {
  picker();
  const boxes = screen.getAllByRole("checkbox");
  expect(boxes.map((box) => box.checked)).toEqual([true, true, false, false]);
  await review();
  expect(previewHandover).toHaveBeenCalledWith(
    1,
    {
      recipientUserId: 2,
      purpose: "home_handover",
      fieldRevisionIds: ["work-1", "care-1"],
    },
    expect.any(AbortSignal),
  );
  expect(
    screen.getByLabelText("Exact recipient preview"),
  ).not.toHaveTextContent("GBP 360");
  expect(
    screen.getByLabelText("Exact recipient preview"),
  ).not.toHaveTextContent("Private invoice");
});
test("changing fields or recipient invalidates the old preview and cannot send it", async () => {
  picker();
  await review();
  fireEvent.click(screen.getAllByRole("checkbox")[0]);
  expect(
    screen.queryByRole("button", { name: "Share this selection once" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Review recipient preview" }),
  );
  await screen.findByRole("button", { name: "Share this selection once" });
  fireEvent.change(screen.getByLabelText("Incoming owner"), {
    target: { value: "3" },
  });
  expect(
    screen.queryByRole("button", { name: "Share this selection once" }),
  ).toBeNull();
  expect(createHandoverOffer).not.toHaveBeenCalled();
});
test("late previews are ignored after scope changes and omissions block disclosure", async () => {
  const late = deferred();
  previewHandover.mockReturnValueOnce(late.promise);
  picker();
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Incoming owner"), {
      target: { value: "2" },
    });
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Review recipient preview" }),
  );
  fireEvent.change(screen.getByLabelText("Incoming owner"), {
    target: { value: "3" },
  });
  await act(async () =>
    late.resolve({
      fields: [{ ...work, value: "Late private preview" }],
      omitted: [],
    }),
  );
  expect(screen.queryByText("Late private preview")).toBeNull();
  previewHandover.mockResolvedValue({
    fields: [work],
    omitted: [{ fieldRevisionId: "care-1", reason: "authority_changed" }],
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Review recipient preview" }),
  );
  expect(
    await screen.findByRole("button", { name: "Share this selection once" }),
  ).toBeDisabled();
});
test("failed offer retry keeps a single idempotency key", async () => {
  createHandoverOffer
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce({ id: 7 });
  picker();
  fireEvent.click(await review());
  await screen.findByRole("alert");
  fireEvent.click(
    screen.getByRole("button", { name: "Share this selection once" }),
  );
  await waitFor(() => expect(createHandoverOffer).toHaveBeenCalledTimes(2));
  expect(createHandoverOffer.mock.calls[0][1].previewToken).toBe(
    "exact-preview",
  );
  expect(createHandoverOffer.mock.calls[1][1].idempotencyKey).toBe(
    createHandoverOffer.mock.calls[0][1].idempotencyKey,
  );
});
test("pending recipient sees no offer content and acceptance reads from the server", async () => {
  readHandoverOffer
    .mockRejectedValueOnce({ response: { status: 404 } })
    .mockResolvedValue({ id: 7, status: "accepted", fields: [work] });
  acceptHandoverOffer.mockResolvedValue({
    id: 7,
    status: "accepted",
    fields: [{ value: "Untrusted mutation payload" }],
  });
  render(
    <HandoverReceipt
      propertyId={1}
      userId={2}
      offer={{ id: 7, status: "pending", fields: [cost] }}
    />,
  );
  expect(screen.queryByText("GBP 360")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Accept handover" }));
  expect(await screen.findByText("Gutter repaired")).toBeVisible();
  expect(screen.queryByText("Untrusted mutation payload")).toBeNull();
  expect(acceptHandoverOffer).toHaveBeenCalledWith(1, 7, expect.any(String));
});
test("focus immediately clears previously read content while access rechecks and stays cleared on revocation", async () => {
  const check = deferred();
  readHandoverOffer
    .mockResolvedValueOnce({ id: 7, status: "accepted", fields: [work] })
    .mockReturnValueOnce(check.promise);
  render(
    <HandoverReceipt
      propertyId={1}
      userId={2}
      offer={{ id: 7, status: "accepted" }}
    />,
  );
  await screen.findByText("Gutter repaired");
  fireEvent(window, new Event("focus"));
  expect(screen.queryByText("Gutter repaired")).toBeNull();
  await act(async () =>
    check.resolve({ id: 7, status: "withdrawn", fields: [] }),
  );
  expect(
    screen.getByText(/Its contents are no longer available/),
  ).toBeVisible();
  expect(screen.queryByText("Gutter repaired")).toBeNull();
});
test("account changes cancel old reads and never display their late response", async () => {
  const old = deferred();
  readHandoverOffer
    .mockReturnValueOnce(old.promise)
    .mockRejectedValue({ response: { status: 404 } });
  const { rerender } = render(
    <HandoverReceipt
      propertyId={1}
      userId={2}
      offer={{ id: 7, status: "accepted" }}
    />,
  );
  rerender(
    <HandoverReceipt
      propertyId={1}
      userId={3}
      offer={{ id: 7, status: "accepted" }}
    />,
  );
  await screen.findByRole("alert");
  await act(async () =>
    old.resolve({ id: 7, status: "accepted", fields: [work] }),
  );
  expect(screen.queryByText("Gutter repaired")).toBeNull();
});

test("Ask statement scope excludes unrelated garden fields and keeps the known eligible buyer", async () => {
  render(
    <HandoverPicker
      propertyId={1}
      statementId="repair"
      recipientUserId={2}
      workspace={{
        recipients: workspace.recipients,
        statements: [
          { id: "repair", fields: [work, care, cost] },
          {
            id: "garden",
            fields: [
              { ...work, id: "garden-work", value: "Private garden project" },
            ],
          },
        ],
      }}
    />,
  );
  expect(screen.getByLabelText("Incoming owner")).toHaveValue("2");
  expect(screen.queryByText(/Private garden project/)).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Review recipient preview" }),
  );
  await screen.findByRole("button", { name: "Share this selection once" });
  expect(previewHandover.mock.calls[0][1].fieldRevisionIds).toEqual([
    "work-1",
    "care-1",
  ]);
});

test("withdrawal retries keep the same required operation key", async () => {
  getHandoverWorkspace.mockResolvedValue({
    property: { label: "Home" },
    canManage: false,
    offers: [{ id: 7, senderId: 1, recipientId: 2, status: "accepted" }],
  });
  withdrawHandoverOffer
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce({ status: "withdrawn" });
  render(<HomeHandover propertyId={1} userId={1} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Withdraw offer" }),
  );
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Withdraw offer" }));
  await waitFor(() => expect(withdrawHandoverOffer).toHaveBeenCalledTimes(2));
  expect(withdrawHandoverOffer.mock.calls[0][2]).toEqual(expect.any(String));
  expect(withdrawHandoverOffer.mock.calls[1][2]).toBe(
    withdrawHandoverOffer.mock.calls[0][2],
  );
});

test("document release is deliberate and recipient-specific while work remains independently usable", async () => {
  releaseHandoverDocument.mockResolvedValue({ released: true });
  picker();
  fireEvent.change(screen.getByLabelText("Incoming owner"), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getAllByRole("checkbox")[3]);
  expect(
    screen.getByRole("button", { name: "Review recipient preview" }),
  ).toBeDisabled();
  expect(releaseHandoverDocument).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText(/I control this document version/));
  fireEvent.click(
    screen.getByRole("button", { name: "Authorise this document version" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Review recipient preview" }),
    ).toBeEnabled(),
  );
  expect(releaseHandoverDocument).toHaveBeenCalledWith(
    1,
    "doc-1",
    2,
    expect.any(String),
  );
  fireEvent.change(screen.getByLabelText("Incoming owner"), {
    target: { value: "3" },
  });
  expect(
    screen.getByRole("button", { name: "Review recipient preview" }),
  ).toBeDisabled();
  fireEvent.click(screen.getAllByRole("checkbox")[3]);
  expect(
    screen.getByRole("button", { name: "Review recipient preview" }),
  ).toBeEnabled();
});

test("reuses a server-recorded release for the unchanged document revision and recipient", () => {
  render(
    <HandoverPicker
      propertyId={1}
      recipientUserId={2}
      workspace={{
        ...workspace,
        statements: [
          { fields: [work, { ...doc, releasedRecipientUserIds: [2] }] },
        ],
      }}
    />,
  );
  fireEvent.click(screen.getAllByRole("checkbox")[1]);
  expect(
    screen.queryByRole("button", { name: "Authorise this document version" }),
  ).toBeNull();
  expect(
    screen.getByRole("button", { name: "Review recipient preview" }),
  ).toBeEnabled();
});

test("an unseeded owner can deliberately record authority without automatic grants", async () => {
  getHandoverWorkspace.mockResolvedValue({
    canManage: true,
    hasHandoverAuthority: false,
    statements: [],
    offers: [],
    recipients: [],
  });
  authoriseOwnHandover.mockResolvedValue({ authorised: true });
  render(<HomeHandover propertyId={1} userId={1} />);
  const button = await screen.findByRole("button", {
    name: "Record my handover authority",
  });
  expect(button).toBeDisabled();
  expect(authoriseOwnHandover).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByLabelText(
      /I authorise handover of my own attributed statements/,
    ),
  );
  fireEvent.click(button);
  await waitFor(() =>
    expect(authoriseOwnHandover).toHaveBeenCalledWith(1, expect.any(String)),
  );
});

test("co-owner approval binds the exact revision to the chosen recipient", async () => {
  getHandoverWorkspace.mockResolvedValue({
    canManage: false,
    offers: [],
    recipients: workspace.recipients,
    approvalRequests: [
      { field: { ...work, id: 19 }, approvedRecipientUserIds: [] },
    ],
  });
  approveHandoverField.mockResolvedValue({ approved: true });
  render(<HomeHandover propertyId={1} userId={4} />);
  const button = await screen.findByRole("button", {
    name: "Approve this revision for this recipient",
  });
  expect(button).toBeDisabled();
  expect(approveHandoverField).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Joint statement recipient"), {
    target: { value: "2" },
  });
  fireEvent.click(button);
  await waitFor(() =>
    expect(approveHandoverField).toHaveBeenCalledWith(
      1,
      19,
      2,
      expect.any(String),
    ),
  );
});

test("current incoming offers appear before historical withdrawn receipts", async () => {
  getHandoverWorkspace.mockResolvedValue({
    canManage: false,
    offers: [
      { id: 1, recipientId: 2, status: "withdrawn" },
      { id: 7, recipientId: 2, status: "accepted" },
    ],
  });
  readHandoverOffer.mockImplementation((propertyId, id) =>
    Promise.resolve({
      id,
      status: id === 7 ? "accepted" : "withdrawn",
      fields: id === 7 ? [work] : [],
    }),
  );
  render(<HomeHandover propertyId={1} userId={2} />);
  await screen.findByText("Gutter repaired");
  const receipts = screen.getAllByLabelText("Incoming home handover");
  expect(receipts[0]).toHaveTextContent("Gutter repaired");
  expect(receipts[1]).toHaveTextContent("withdrawn");
});
