import { getErrorMessage } from "./knowledgeError";

test("knowledge errors preserve public messages and fall back for network failures", () => {
  expect(getErrorMessage({ response: { data: { message: "Invalid URL" } } })).toBe("Invalid URL");
  expect(getErrorMessage(new Error("Network Error"), "Retry")).toBe("Retry");
});
