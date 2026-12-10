import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Documents from "./Documents";
import { getUserDocuments, getUserDocumentRecord, getFollowUpPassage, uploadDocument, updatePropertyPurchase } from "../api/api";
let mockUser = { id: 7 };
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: mockUser }) }));
let mockParams;
let mockLocation;
const mockSetParams = jest.fn();
jest.mock(
  "react-router-dom",
  () => ({
    useSearchParams: () => [mockParams, mockSetParams],
    useLocation: () => mockLocation,
    Link: ({ to, children }) => <a href={to}>{children}</a>,
  }),
  { virtual: true },
);
jest.mock("../api/api", () => ({
  getUserDocuments: jest.fn(),
  getFollowUpPassage: jest.fn(),
  getUserDocumentRecord: jest.fn(),
  deleteDocument: jest.fn(),
  uploadDocument: jest.fn(),
  updatePropertyPurchase: jest.fn(),
}));
jest.mock(
  "../components/DocumentWorkspace",
  () =>
    ({ document: doc, onClose }) => (
      <div role="dialog" aria-label={doc.name}>
        <button onClick={onClose}>Close</button>
      </div>
    ),
);
beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { id: 7 };
  process.env.REACT_APP_CONTROL_CENTRE_ENABLED = "true";
  mockParams = new URLSearchParams("preview=99");
  mockLocation = { state: null };
  getUserDocuments.mockResolvedValue({
    data: { documents: [{ id: 21, name: "first-page.pdf" }] },
  });
});

test("keeps the return to next actions after closing a source document", async () => {
  mockLocation = { state: { sourcePropertyId: 42, sourceUserId: 7 } };
  getUserDocumentRecord.mockResolvedValue({ success: true, data: { id: 99, name: "survey.pdf" } });
  render(<Documents />);
  await screen.findByRole("dialog", { name: "survey.pdf" });
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(mockSetParams).toHaveBeenCalledWith(new URLSearchParams(), {
    replace: true,
    state: { sourcePropertyId: 42, sourceUserId: 7 },
  });
  expect(screen.getByRole("link", { name: "Back to home record" })).toHaveAttribute(
    "href", "/property-profile?propertyId=42#property-next-actions",
  );
});
test("deep link resolves an authorised document outside the current list page", async () => {
  getUserDocumentRecord.mockResolvedValue({
    success: true,
    data: { id: 99, name: "other-page.pdf" },
  });
  render(<Documents />);
  expect(
    await screen.findByRole("dialog", { name: "other-page.pdf" }),
  ).toBeInTheDocument();
  expect(getUserDocumentRecord).toHaveBeenCalledWith(
    "99",
    expect.any(AbortSignal),
  );
});
test("failed lookup never displays a document from a previous or unrelated record", async () => {
  getUserDocumentRecord.mockRejectedValue(new Error("Forbidden"));
  render(<Documents />);
  expect(
    await screen.findByText(/This document could not be opened/),
  ).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

const file = (name = "roof.pdf", type = "application/pdf") => new File(["survey"], name, { type });
const uploaded = (name, propertyId) => ({ success: true, data: {
  results: [{ filename: name, status: "success" }],
  documents: [{ id: 55, name, ...(propertyId ? { property_link: { propertyId } } : {}) }],
} });
const choose = (container, files) => fireEvent.change(container.querySelector('input[type="file"]'), { target: { files } });

test.each([
  ["property profile", { sourcePropertyId: 42, sourceUserId: 7 }],
  ["Control centre preview", { sourcePropertyId: 42, sourceUserId: 7, fromControlCentre: true }],
])("uploads against the explicit home from %s", async (_, state) => {
  mockParams = new URLSearchParams();
  mockLocation = { state };
  uploadDocument.mockResolvedValue(uploaded("roof.pdf", 42));
  const { container } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file()]);
  await screen.findByText(/Successfully uploaded 1 file/);
  expect(uploadDocument.mock.calls[0][0].get("propertyId")).toBe("42");
});

test("uses the authorised follow-up URL home rather than conflicting navigation state", async () => {
  mockParams = new URLSearchParams("followUp=21&propertyId=42");
  mockLocation = { state: { sourcePropertyId: 99, sourceUserId: 7 } };
  getFollowUpPassage.mockResolvedValue({ documentId: 55 });
  getUserDocumentRecord.mockResolvedValue({ success: true, data: { id: 55, name: "survey.pdf" } });
  uploadDocument.mockResolvedValue(uploaded("roof.pdf", 42));
  const { container } = render(<Documents />);
  await screen.findByRole("dialog");
  choose(container, [file()]);
  await screen.findByText(/Successfully uploaded 1 file/);
  expect(uploadDocument.mock.calls[0][0].get("propertyId")).toBe("42");
});

test.each(["", "propertyId=42", "propertyId=42junk"])("direct global Vault stays global for query %s", async query => {
  mockParams = new URLSearchParams(query);
  uploadDocument.mockResolvedValue(uploaded("roof.pdf"));
  const { container } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file()]);
  await screen.findByText(/Successfully uploaded 1 file/);
  expect(uploadDocument.mock.calls[0][0].has("propertyId")).toBe(false);
});

test.each([
  [{ sourcePropertyId: "42junk", sourceUserId: 7 }, ""],
  [{ sourcePropertyId: 42, sourceUserId: 8 }, ""],
  [{ sourcePropertyId: 42 }, ""],
  [null, "followUp=21&propertyId=42junk"],
  [null, "followUp=21&propertyId=42"],
])("does not silently downgrade invalid, stale or unauthorised property context", async (state, query) => {
  mockLocation = { state };
  mockParams = new URLSearchParams(query);
  getFollowUpPassage.mockRejectedValue(new Error("Forbidden"));
  const { container } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file()]);
  await screen.findByText(/upload home could not be verified/);
  expect(uploadDocument).not.toHaveBeenCalled();
});

test("reports each successful and failed file rather than trusting a successful HTTP response", async () => {
  mockParams = new URLSearchParams();
  uploadDocument.mockResolvedValueOnce(uploaded("good.pdf"))
    .mockResolvedValueOnce({ success: true, data: { documents: [], results: [{ filename: "bad.pdf", status: "error" }] } })
    .mockRejectedValueOnce({ response: { status: 403 } });
  const { container } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file("good.pdf"), file("bad.pdf"), file("denied.pdf"), file("invalid.txt", "text/plain")]);
  await screen.findByText("Successfully uploaded 1 file(s): good.pdf");
  expect(screen.getByText(/Could not upload: invalid.txt, bad.pdf, denied.pdf/)).toBeInTheDocument();
  expect(uploadDocument).toHaveBeenCalledTimes(3);
});

test("does not report a scoped upload as successful without its persisted property link", async () => {
  mockParams = new URLSearchParams();
  mockLocation = { state: { sourcePropertyId: 42, sourceUserId: 7 } };
  uploadDocument.mockResolvedValue(uploaded("roof.pdf"));
  const { container } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file()]);
  await screen.findByText(/Could not upload: roof.pdf/);
  expect(screen.queryByText(/Successfully uploaded/)).not.toBeInTheDocument();
});

test("stops a batch and drops its result when the account changes", async () => {
  mockParams = new URLSearchParams();
  mockLocation = { state: { sourcePropertyId: 42, sourceUserId: 7 } };
  let resolveUpload;
  uploadDocument.mockImplementationOnce(() => new Promise(resolve => { resolveUpload = resolve; }));
  const { container, rerender } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file("first.pdf"), file("second.pdf")]);
  mockUser = { id: 8 };
  rerender(<Documents />);
  resolveUpload(uploaded("first.pdf", 42));
  await waitFor(() => expect(screen.queryByText(/Reviewing your document/)).not.toBeInTheDocument());
  expect(uploadDocument).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/Successfully uploaded/)).not.toBeInTheDocument();
  choose(container, [file()]);
  await screen.findByText(/upload home could not be verified/);
  expect(uploadDocument).toHaveBeenCalledTimes(1);
});

test("all-failed responses stay failures and allow the same file to be retried", async () => {
  mockParams = new URLSearchParams();
  uploadDocument.mockRejectedValueOnce({ response: { status: 422, data: { success: false } } })
    .mockResolvedValueOnce(uploaded("roof.pdf"));
  const { container } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file()]);
  await screen.findByText(/Could not upload: roof.pdf/);
  expect(screen.queryByText(/Successfully uploaded/)).not.toBeInTheDocument();
  choose(container, [file()]);
  await screen.findByText(/Successfully uploaded 1 file/);
  expect(screen.queryByText(/Could not upload/)).not.toBeInTheDocument();
});

test("stops a pending batch when the selected home changes", async () => {
  mockParams = new URLSearchParams();
  mockLocation = { state: { sourcePropertyId: 42, sourceUserId: 7 } };
  let resolveUpload;
  uploadDocument.mockImplementationOnce(() => new Promise(resolve => { resolveUpload = resolve; }));
  const { container, rerender } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file("first.pdf"), file("second.pdf")]);
  mockLocation = { state: { sourcePropertyId: 43, sourceUserId: 7 } };
  rerender(<Documents />);
  resolveUpload(uploaded("first.pdf", 42));
  await waitFor(() => expect(screen.queryByText(/Reviewing your document/)).not.toBeInTheDocument());
  expect(uploadDocument).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/Successfully uploaded/)).not.toBeInTheDocument();
});

test("distinguishes saved files from unavailable or incomplete search indexing", async () => {
  mockParams = new URLSearchParams();
  const unavailable = uploaded("unindexed.pdf");
  unavailable.data.documents[0].search_index_available = false;
  const partial = uploaded("partial.pdf");
  partial.data.documents[0].search_index_available = true;
  partial.data.documents[0].search_index_complete = false;
  uploadDocument.mockResolvedValueOnce(unavailable).mockResolvedValueOnce(partial);
  const { container } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file("unindexed.pdf"), file("partial.pdf")]);
  await screen.findByText(/Successfully uploaded 2 file/);
  expect(screen.getByText(/Search is currently unavailable for: unindexed.pdf/)).toBeInTheDocument();
  expect(screen.getByText(/Search is available for only part of: partial.pdf/)).toBeInTheDocument();
});

test("preserves an uncertain server outcome instead of suggesting another upload", async () => {
  mockParams = new URLSearchParams();
  uploadDocument.mockRejectedValue({ response: { status: 422, data: { success: false, data: {
    results: [{ filename: "roof.pdf", status: "error", error: "Upload outcome could not be confirmed. Refresh your documents before retrying." }],
  } } } });
  const { container } = render(<Documents />);
  await screen.findByText("first-page.pdf");
  choose(container, [file()]);
  await screen.findByText(/Refresh your documents before retrying/);
  expect(uploadDocument).toHaveBeenCalledTimes(1);
});


test("purchase paperwork upload links the real saved Vault document without asking for purchase selection again", async () => {
  mockParams = new URLSearchParams();
  mockLocation = {state:{sourcePropertyId:42,sourceUserId:7,purchaseId:4,purchaseVersion:1,purchaseLabel:'Garage behind the flat'}};
  uploadDocument.mockResolvedValue(uploaded('garage.pdf',42));
  updatePropertyPurchase.mockResolvedValue({id:4,version:2});
  const {container}=render(<Documents/>);
  choose(container,[file('garage.pdf')]);
  await screen.findByText(/Purchase paperwork linked/);
  expect(uploadDocument.mock.calls[0][0].get('propertyId')).toBe('42');
  expect(updatePropertyPurchase).toHaveBeenCalledWith(42,4,{version:1,documentId:55});
  expect(screen.getByRole('link',{name:'Back to garage purchase'})).toHaveAttribute('href','/property-profile?propertyId=42#purchase-4');
});
test("purchase upload reports a failed association truthfully while retaining the saved Vault file", async () => {
  mockParams = new URLSearchParams();
  mockLocation = {state:{sourcePropertyId:42,sourceUserId:7,purchaseId:4,purchaseVersion:1}};
  uploadDocument.mockResolvedValue(uploaded('garage.pdf',42));
  updatePropertyPurchase.mockRejectedValue(new Error('stale purchase'));
  const {container}=render(<Documents/>); choose(container,[file('garage.pdf')]);
  expect(await screen.findByText(/Uploaded to Vault, but not linked to the purchase/)).toBeVisible();
  expect(screen.getByText(/Successfully uploaded 1 file/)).toBeVisible();
});
test("purchase upload refuses multiple files and stale-account purchase handoffs before any write", async () => {
  mockParams = new URLSearchParams();
  mockLocation = {state:{sourcePropertyId:42,sourceUserId:7,purchaseId:4,purchaseVersion:1}};
  const {container,rerender}=render(<Documents/>);
  choose(container,[file('one.pdf'),file('two.pdf')]);
  expect(await screen.findByText(/Choose one purchase document/)).toBeVisible();
  mockUser={id:9}; rerender(<Documents/>); choose(container,[file('garage.pdf')]);
  await screen.findByText(/The upload home could not be verified/);
  expect(uploadDocument).not.toHaveBeenCalled(); expect(updatePropertyPurchase).not.toHaveBeenCalled();
});

test("changing purchase context discards an in-flight upload result before attaching it", async () => {
  mockParams = new URLSearchParams();
  mockLocation = {state:{sourcePropertyId:42,sourceUserId:7,purchaseId:4,purchaseVersion:1}};
  let finish;
  uploadDocument.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  const {container,rerender}=render(<Documents/>); choose(container,[file('garage.pdf')]);
  await waitFor(()=>expect(uploadDocument).toHaveBeenCalledTimes(1));
  mockLocation={state:{sourcePropertyId:42,sourceUserId:7,purchaseId:5,purchaseVersion:1}};
  rerender(<Documents/>);
  finish(uploaded('garage.pdf',42));
  await waitFor(()=>expect(screen.queryByText(/Reviewing your document/)).toBeNull());
  expect(updatePropertyPurchase).not.toHaveBeenCalled();
});
