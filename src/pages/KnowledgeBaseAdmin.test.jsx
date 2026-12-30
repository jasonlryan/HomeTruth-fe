import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import KnowledgeBaseAdmin from "./KnowledgeBaseAdmin";
import { getKnowledgeBaseDocuments as list, deleteKnowledgeBaseDocument as remove,
  downloadKnowledgeBaseDocument as download, addKnowledgeBaseEntry as add } from "../api/api";

jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { role: "admin" } }) }));
jest.mock("./IndexedRecords", () => () => null);
jest.mock("../api/api", () => ({
  getKnowledgeBaseDocuments: jest.fn(), deleteKnowledgeBaseDocument: jest.fn(),
  downloadKnowledgeBaseDocument: jest.fn(), addKnowledgeBaseEntry: jest.fn(),
}));

const response = (title, total = 1) => ({
  data: { documents: title ? [{ title, id: 25, tags: [] }] : [], total_count: total },
});
const click = name => fireEvent.click(screen.getByRole("button", { name }));
const input = () => screen.getByLabelText("Search documents");
function submit(value) {
  fireEvent.change(input(), { target: { value } });
  fireEvent.keyDown(input(), { key: "Enter" });
}
function open() {
  render(<MemoryRouter><KnowledgeBaseAdmin /></MemoryRouter>);
  click(/^Source documents/);
}
beforeEach(() => {
  jest.resetAllMocks();
  list.mockResolvedValue(response("Library", 25));
});

test("a submitted search wins over delayed initial and previous requests", async () => {
  let finishInitial, finishOld;
  list.mockImplementationOnce(() => new Promise(resolve => { finishInitial = resolve; }))
    .mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
    .mockResolvedValueOnce(response("Winter guide"));
  open();
  expect(screen.getByText("Loading documents...")).toBeVisible();
  submit("old");
  submit("  winter  ");
  expect(await screen.findByText("Winter guide")).toBeVisible();
  expect(list).toHaveBeenLastCalledWith({ page: 1, limit: 10, search: "winter" });
  await act(async () => { finishOld(response("Old")); finishInitial(response("All")); });
  expect(screen.getByText("Winter guide")).toBeVisible();
  expect(screen.queryByText("Old")).toBeNull();
});

test("paging, refresh, retry, new search and clear use the submitted query", async () => {
  open();
  await screen.findByText("Library");
  list.mockResolvedValueOnce(response("First match", 12))
    .mockResolvedValueOnce(response("Last match", 12))
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(response("Retry match", 12))
    .mockResolvedValueOnce(response(null, 0))
    .mockResolvedValueOnce(response(null, 0));
  submit("roof");
  expect(await screen.findByText(/Found 12 documents matching "roof"/)).toBeVisible();
  fireEvent.change(input(), { target: { value: "other" } });
  click("Next");
  await screen.findByText("Page 2 of 2");
  click("Refresh");
  await screen.findByText("Failed to load documents.");
  click("Try again");
  await screen.findByText("Retry match");
  for (const [params] of list.mock.calls.slice(-3)) {
    expect(params).toEqual({ page: 2, limit: 10, search: "roof" });
  }
  click("Search");
  await screen.findByText(/No documents match your search query "other"/);
  expect(list).toHaveBeenLastCalledWith({ page: 1, limit: 10, search: "other" });
  click("Clear search");
  await screen.findByText(/Documents uploaded to the knowledge base/);
  expect(list).toHaveBeenLastCalledWith({ page: 1, limit: 10, search: "" });
});

test("deleting the last match on page two reloads page one", async () => {
  open();
  await screen.findByText("Library");
  list.mockResolvedValueOnce(response("First", 11)).mockResolvedValueOnce(response("Final", 11))
    .mockResolvedValueOnce(response(null, 10)).mockResolvedValueOnce(response("Earlier", 10));
  submit("guide");
  await screen.findByText("First");
  click("Next");
  await screen.findByText("Final");
  click("Delete");
  fireEvent.click(screen.getAllByRole("button", { name: "Delete" }).at(-1));
  await screen.findByText("Earlier");
  expect(remove).toHaveBeenCalledWith(25);
  expect(list).toHaveBeenLastCalledWith({ page: 1, limit: 10, search: "guide" });
  expect(screen.queryByText("Next")).toBeNull();
});

test("adding a file refreshes the active filter", async () => {
  open();
  await screen.findByText("Library");
  list.mockResolvedValueOnce(response(null, 0)).mockResolvedValueOnce(response("Winter guide"));
  submit("winter");
  await screen.findByText(/No documents match/);
  click("Add Knowledge");
  for (const [placeholder, value] of [[/First-time Buyer/, "Winter guide"], [/Buying Process/, "Guide"],
    [/lease_agreement/, "winter-id"], [/Government Website/, "Test"]]) {
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
  }
  fireEvent.click(screen.getByText(/homebuying/));
  fireEvent.change(document.querySelector('input[type="file"]'), {
    target: { files: [new File(["guide"], "winter.pdf", { type: "application/pdf" })] },
  });
  click("Add to Knowledge Base");
  await waitFor(() => expect(add).toHaveBeenCalled());
  const form = add.mock.calls[0][0];
  expect(form.get("document").name).toBe("winter.pdf");
  expect(form.get("documentId")).toBe("winter-id");
  expect(JSON.parse(form.get("tags"))).toEqual(["homebuying"]);
  expect(await screen.findByText("Winter guide", {}, { timeout: 4000 })).toBeVisible();
  expect(list).toHaveBeenLastCalledWith({ page: 1, limit: 10, search: "winter" });
});

test("only available text can be downloaded and HTTP failures never produce a fallback file", async () => {
  list.mockResolvedValue({ data: { documents: [
    { id: 1, title: "Report/2026", text_available: true }, { id: 2, title: "Missing", text_available: false },
  ], total_count: 2 } });
  const blob = new Blob(["long text".repeat(150)], { type: "text/plain" });
  download.mockResolvedValueOnce({ data: blob }).mockRejectedValueOnce(new Error("offline"));
  URL.createObjectURL = jest.fn(() => "blob:report");
  URL.revokeObjectURL = jest.fn();
  const save = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    open();
    expect(await screen.findByRole("button", { name: "Text unavailable" })).toBeDisabled();
    click("Download text");
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:report"));
    expect(download).toHaveBeenCalledWith(1, expect.any(AbortSignal));
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(save.mock.instances[0].download).toBe("Report-2026.txt");
    click("Download text");
    expect(await screen.findByText(/could not be downloaded/)).toBeVisible();
    expect(save).toHaveBeenCalledTimes(1);
  } finally {
    save.mockRestore();
  }
});

function fillEntry() {
  click("Add Knowledge");
  for (const [ph, value] of [[/First-time Buyer/, "Guide"], [/Buying Process/, "Home"],
    [/lease_agreement/, "guide"], [/Government Website/, "Test"]]) {
    fireEvent.change(screen.getByPlaceholderText(ph), { target: { value } });
  }
  click("homebuying");
}

test("mixed results retain only failed URLs with stable IDs for retry", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    open();
    await screen.findByText("Library");
    fillEntry();
    click("Add URL");
    document.querySelectorAll('input[type="url"]').forEach((input, i) =>
      fireEvent.change(input, { target: { value: "https://example.invalid/" + i } }));
    add.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({});
    click("Add to Knowledge Base");
    expect(await screen.findByText(/Failed URLs/)).toHaveTextContent("example.invalid/1");
    expect(screen.queryByDisplayValue("https://example.invalid/0")).toBeNull();
    click("Add to Knowledge Base");
    await screen.findByText(/Successfully added 1 URL/);
    expect(add.mock.calls.map(([entry]) => entry.documentId)).toEqual(["guide_1", "guide_2", "guide_2"]);
  } finally {
    log.mockRestore();
  }
});

test("one manual submission cannot clear a new draft after closing and reopening", async () => {
  open();
  await screen.findByText("Library");
  jest.useFakeTimers();
  try {
    fillEntry();
    fireEvent.change(screen.getByPlaceholderText(/Enter the knowledge/), { target: { value: "Content" } });
    let finish;
    add.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    click("Add to Knowledge Base");
    expect(screen.getByRole("button", { name: /Adding/ })).toBeDisabled();
    await act(async () => finish({}));
    expect(add).toHaveBeenCalledTimes(1);
    fillEntry();
    click("Cancel");
    fillEntry();
    act(() => jest.advanceTimersByTime(3100));
    expect(screen.getByPlaceholderText(/First-time Buyer/)).toHaveValue("Guide");
  } finally {
    jest.useRealTimers();
  }
});

test("leaving the library aborts the download even if the old request resolves", async () => {
  list.mockResolvedValue({ data: { documents: [{ id: 3, title: "Report", text_available: true }], total_count: 1 } });
  let finish;
  download.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  URL.createObjectURL = jest.fn();
  open();
  await screen.findByText("Report");
  click("Download text");
  click("Add Knowledge");
  expect(download.mock.calls[0][1].aborted).toBe(true);
  await act(async () => finish({ data: new Blob(["late"], { type: "text/plain" }) }));
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});
