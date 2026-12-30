import api from "../api/api";
import { installVisualReviewApiMock } from "./VisualReviewHarness";

jest.mock("../api/api", () => ({ defaults: {} }));
jest.mock("../context/AuthContext", () => ({}));

test("shared visual preview uses preview and downloads use the entire stored text", async () => {
  installVisualReviewApiMock();
  const request = suffix => api.defaults.adapter({ url: "/api/documents/documents/kb-1/" + suffix });
  const { data: { data } } = await request("preview");
  expect(data.preview).toBeTruthy();
  expect(data.preview_content).toBeUndefined();
  expect(data.has_more_content).toBe(true);
  const file = await request("download");
  expect(file.data.type).toMatch(/^text\/plain/);
  expect(file.data.size).toBeGreaterThan(500);
});
