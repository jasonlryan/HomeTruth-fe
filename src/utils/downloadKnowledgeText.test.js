import { downloadKnowledgeText } from "./downloadKnowledgeText";

test("rejects empty files and non-text responses before starting a download", () => {
  for (const blob of [new Blob([], { type: "text/plain" }), new Blob(["error"], { type: "text/html" })]) {
    expect(() => downloadKnowledgeText(blob, "Report")).toThrow("Document text unavailable");
  }
});
