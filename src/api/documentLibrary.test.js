import axios from "axios";
import { getKnowledgeBaseDocuments } from "./api";

jest.mock("axios", () => ({
  create: jest.fn(() => ({
    get: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  })),
}));

const client = axios.create.mock.results[0].value;
test("document search sends a single literal query with the selected page", async () => {
  client.get.mockResolvedValue({ data: { data: { total_count: 12 } } });
  const search = "50% + _ & title#2";
  const response = await getKnowledgeBaseDocuments({ page: 2, limit: 10, search });
  const [url] = client.get.mock.calls[0];
  const [path, query] = url.split("?");
  expect(path).toBe("/api/documents/documents");
  expect(Object.fromEntries(new URLSearchParams(query))).toEqual({ page: "2", limit: "10", search });
  expect(response.data.total_count).toBe(12);
});
