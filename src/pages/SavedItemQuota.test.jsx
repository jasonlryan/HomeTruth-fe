import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AskAI from "./AskAI";
import BudgetChat from "./budget/BudgetChat";
import BudgetChatViewer from "./budget/BudgetChatViewer";
import * as api from "../api/api";

const mockLocation = { pathname: "/ask-ai", search: "", state: null };
const mockUser = { id: 7 };
jest.mock("react-router-dom", () => ({
  useLocation: () => mockLocation, useParams: () => ({ id: "8" }),
  useNavigate: () => jest.fn(), Link: ({ children }) => <span>{children}</span>,
}));
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("react-markdown", () => ({ __esModule: true, default: ({ children }) => <span>{children}</span> }));
jest.mock("remark-gfm", () => ({ __esModule: true, default: () => {} }));
jest.mock("../api/api", () => ({
  askAIChat: jest.fn(), getAIChatConversations: jest.fn(), getSavedNotes: jest.fn(),
  getAllSavedItems: jest.fn(), saveNote: jest.fn(), getEstimate: jest.fn(),
  getBudgetConversationStatus: jest.fn(), markBudgetCalculationAsSaved: jest.fn(),
  updateBudgetCalculationAll: jest.fn(),
}));

const page = totalSavedItems => ({ data: {
  items: [{}], pagination: { totalItems: 1, totalSavedItems, savedItemLimit: 5 },
} });
const rejection = { response: { data: { code: "SAVED_ITEM_LIMIT", used: 5, limit: 5 } } };

beforeEach(() => {
  jest.clearAllMocks();
  global.ResizeObserver = class { observe() {} disconnect() {} };
  window.requestAnimationFrame = () => 1;
  window.cancelAnimationFrame = jest.fn();
  window.matchMedia = () => ({ matches: true });
  api.getAIChatConversations.mockResolvedValue({ conversations: [] });
  api.getSavedNotes.mockResolvedValue([]);
  api.getAllSavedItems.mockResolvedValue(page(4));
  api.getBudgetConversationStatus.mockResolvedValue({
    budgetCalculation: { estimated_monthly_payment_range: "Example" },
    fieldsWithAnswers: [{ fieldName: "hoa_fees", question: "Fees", answer: 0 }],
  });
});

test("Ask rolls back the saved icon when another save takes the last slot", async () => {
  mockLocation.state = null;
  api.askAIChat.mockResolvedValue({ conversation_id: "one", reply: "Example",
    chatHistory: [{ id: 44, userMessage: "Question", assistantReply: "Example" }] });
  api.saveNote.mockRejectedValue(rejection);
  render(<AskAI />);
  fireEvent.change(screen.getByPlaceholderText("Ask a property question..."), { target: { value: "Question" } });
  fireEvent.click(screen.getByRole("button", { name: "Send question" }));
  fireEvent.click(await screen.findByLabelText("Save response"));
  expect(await screen.findByRole("dialog")).toHaveTextContent("5 of 5");
  expect(screen.getByLabelText("Save response")).toBeEnabled();
  expect(api.saveNote).toHaveBeenCalledTimes(1);
});

test("viewer checks combined usage each time and distinguishes unavailable and unrelated errors", async () => {
  api.getAllSavedItems.mockResolvedValueOnce(page(5)).mockResolvedValueOnce(page(null));
  api.markBudgetCalculationAsSaved.mockRejectedValue({ response: { data: { message: "Title limit exceeded" } } });
  render(<BudgetChatViewer />);
  const save = await screen.findByText("Save");
  fireEvent.click(save);
  expect(await screen.findByRole("dialog")).toHaveTextContent("5 of 5");
  fireEvent.click(screen.getByText("Close"));
  fireEvent.click(save);
  expect(await screen.findByText(/Couldn't check/)).toBeVisible();
  expect(api.markBudgetCalculationAsSaved).not.toHaveBeenCalled();
  fireEvent.click(save);
  expect(await screen.findByText("Title limit exceeded")).toBeVisible();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.getAllSavedItems).toHaveBeenCalledWith({ page: 1, limit: 1 });
});

test("viewer renders and resubmits zero", async () => {
  api.updateBudgetCalculationAll.mockResolvedValue({ data: { completionPercentage: 8 } });
  render(<BudgetChatViewer />);
  fireEvent.click(await screen.findByText("Edit My Answers"));
  expect(screen.getByText("0")).toBeVisible();
  fireEvent.click(screen.getByText(/Edit ✎/));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "12" } });
  fireEvent.click(screen.getByText("Close"));
  fireEvent.click(screen.getByText("Edit My Answers"));
  expect(screen.getByText("0")).toBeVisible();
  fireEvent.click(screen.getByText("Update Estimate"));
  await waitFor(() => expect(screen.queryByText("Update Estimate")).toBeNull());
  expect(screen.getByText("8% complete")).toBeVisible();
  expect(api.updateBudgetCalculationAll).toHaveBeenCalledWith("8", { hoa_fees: 0 });
});

test("budget chat closes the naming form on a stale quota rejection", async () => {
  mockLocation.state = { budgetCalculationId: 8, initialReply: "Hello" };
  api.getEstimate.mockResolvedValue({ estimate: { displayRange: "Example" } });
  api.markBudgetCalculationAsSaved.mockRejectedValue(rejection);
  render(<BudgetChat />);
  fireEvent.click(screen.getByText("Get my estimate"));
  const save = await screen.findByText("Save");
  await waitFor(() => expect(save).toBeEnabled(), { timeout: 3000 });
  fireEvent.click(save);
  fireEvent.change(await screen.findByPlaceholderText("Enter Title"), { target: { value: "Budget" } });
  fireEvent.click(screen.getByText("Done"));
  expect(await screen.findByRole("dialog")).toHaveTextContent("5 of 5");
  expect(screen.queryByText("Done")).toBeNull();
});
