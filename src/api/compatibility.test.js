import api from "./client";
import {
  getDocumentChatHistory, saveConversation, getSavedBudgets, getSavedCalculationCount,
  getBudgetConversationStatus, getPrivacySettings, updatePrivacySettings,
} from "./api";

jest.mock("./client", () => ({ get: jest.fn(), put: jest.fn() }));

test("legacy helpers call the registered save and document history routes", async () => {
  const data = { success: true, data: { messages: [] } };
  api.put.mockResolvedValue({ data });
  api.get.mockResolvedValue({ data });
  await expect(saveConversation(5)).resolves.toEqual(data);
  expect(api.put).toHaveBeenCalledWith("/api/ai_chat/toggle-saved", { conversation_id: 5, is_saved: true });
  await expect(getDocumentChatHistory(6)).resolves.toEqual(data);
  expect(api.get).toHaveBeenCalledWith("/api/user-documents/6/chat-history");
});

test("saved list, count, viewer and privacy preserve their distinct response envelopes", async () => {
  const data = { success: true, data: [{ id: 7 }] };
  api.get.mockResolvedValue({ data });
  await expect(getSavedBudgets()).resolves.toEqual(data);
  await expect(getSavedCalculationCount()).resolves.toBe(1);
  const status = { budgetCalculation: { id: 7 }, chatHistory: [] };
  api.get.mockResolvedValueOnce({ data: { success: true, data: status } });
  await expect(getBudgetConversationStatus(7)).resolves.toEqual(status);
  const preferences = { documentRetentionPeriod: 90 };
  const response = { data: { success: true, data: preferences } };
  api.get.mockResolvedValueOnce(response);
  api.put.mockResolvedValueOnce(response);
  await expect(getPrivacySettings()).resolves.toEqual(preferences);
  await expect(updatePrivacySettings(preferences)).resolves.toEqual(response.data);
});
