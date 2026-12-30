import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "./Dashboard";
import * as api from "../api/api";

jest.mock("../context/AuthContext", () => {
  const user = { id: 7 };
  return { useAuth: () => ({ user }) };
});
jest.mock("react-markdown", () => () => null);
jest.mock("remark-gfm", () => ({}));
jest.mock("../components/PropertyCard", () => () => null);
jest.mock("../components/PropertyDetailModal", () => () => null);
jest.mock("../api/api", () => ({
  getUserDocuments: jest.fn(), getAllSavedItems: jest.fn(),
  getDocumentPreviewFile: jest.fn(),
}));

function openDashboard() {
  api.getUserDocuments.mockResolvedValue({ data: { documents: [{ id: 1, name: "Survey" }, { id: 2, name: "Receipt" }] } });
  api.getAllSavedItems.mockResolvedValue({ data: { items: [] } });
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
}

test("Dashboard reads private JSON inside the response envelope", async () => {
  const response = { success: true, data: { preview_content: "Survey text" } };
  api.getDocumentPreviewFile.mockResolvedValue(response);
  openDashboard();
  fireEvent.click((await screen.findAllByTitle("Preview document"))[0]);
  expect(await screen.findByText("Survey text")).toBeVisible();
});

test("closing aborts a stale request and a late result cannot replace the next document", async () => {
  let finish;
  api.getDocumentPreviewFile.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ success: true, data: { preview_image: "data:image/png;base64,YQ==" } });
  openDashboard();
  const buttons = await screen.findAllByTitle("Preview document");
  fireEvent.click(buttons[0]);
  const signal = api.getDocumentPreviewFile.mock.calls.at(-1)[1];
  fireEvent.click(screen.getByLabelText("Close document"));
  expect(signal.aborted).toBe(true);
  fireEvent.click(buttons[1]);
  await screen.findByAltText("Receipt");
  finish({ success: true, data: { preview_content: "Stale content" } });
  expect(await screen.findByAltText("Receipt")).toBeVisible();
  expect(screen.queryByText("Stale content")).toBeNull();
});

test("does not display another document's preview under the selected name", async () => {
  api.getDocumentPreviewFile.mockResolvedValue({ success: true, data: { id: 2, preview_content: "Wrong receipt" } });
  openDashboard();
  fireEvent.click((await screen.findAllByTitle("Preview document"))[0]);
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be loaded");
  expect(screen.queryByText("Wrong receipt")).toBeNull();
});
