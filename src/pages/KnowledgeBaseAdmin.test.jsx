import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import KnowledgeBaseAdmin from "./KnowledgeBaseAdmin";
import { getKnowledgeBaseDocuments as list, deleteKnowledgeBaseDocument as remove,
  addKnowledgeBaseEntry as add } from "../api/api";

jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { role: "admin" } }) }));
jest.mock("./IndexedRecords", () => () => null);
jest.mock("jspdf", () => jest.fn());
jest.mock("../api/api", () => ({
  getKnowledgeBaseDocuments: jest.fn(), deleteKnowledgeBaseDocument: jest.fn(),
  addKnowledgeBaseEntry: jest.fn(),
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
