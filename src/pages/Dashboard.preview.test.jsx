import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "./Dashboard";
import * as api from "../api/api";

jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { id: 7 } }) }));
jest.mock("react-markdown", () => () => null);
jest.mock("remark-gfm", () => ({}));
jest.mock("../components/PropertyCard", () => () => null);
jest.mock("../components/PropertyDetailModal", () => () => null);
jest.mock("../api/api", () => ({
  getUserDocuments: jest.fn(), getAllSavedItems: jest.fn(),
  getDocumentPreview: jest.fn(), getDocumentPreviewFile: jest.fn(),
}));

function openDashboard() {
  api.getUserDocuments.mockResolvedValue({ data: { documents: [{ id: 1, name: "Survey" }, { id: 2, name: "Receipt" }] } });
  api.getAllSavedItems.mockResolvedValue({ data: { items: [] } });
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
}

test("Dashboard reads private JSON inside the response envelope", async () => {
  const response = { success: true, data: { preview_content: "Survey text" } };
  api.getDocumentPreview.mockResolvedValue(response);
  api.getDocumentPreviewFile.mockResolvedValue(response);
  openDashboard();
  fireEvent.click((await screen.findAllByTitle("Preview document"))[0]);
  expect(await screen.findByText("Survey text")).toBeVisible();
});
