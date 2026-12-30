import { fireEvent, render, screen } from "@testing-library/react";
import QuizSummary from "./QuizSummary";
import { getQuizAnswers, updateAllQuizAnswers } from "../api/api";

jest.mock("../api/api", () => ({ getQuizAnswers: jest.fn(), updateAllQuizAnswers: jest.fn() }));

test("partial profile saves keep the draft available for retry", async () => {
  const question = { id: 3, type: "text", question_text: "What matters to you?", user_answer: [] };
  getQuizAnswers.mockResolvedValue({ success: true, data: [question] });
  updateAllQuizAnswers.mockResolvedValueOnce({ data: { success: true, results: [{ success: false }] } })
    .mockResolvedValueOnce({ data: { success: true, results: [{ question_id: 3, success: true, data: { answer: ["Space"] } }] } });
  render(<QuizSummary />);
  await screen.findByText(question.question_text);
  fireEvent.click(screen.getByText("Edit"));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Space" } });
  fireEvent.click(screen.getByText("Save profile"));
  await screen.findByText(/could not be saved/);
  expect(screen.getByRole("textbox").value).toBe("Space");
  fireEvent.click(screen.getByText("Save profile"));
  await screen.findByText("Profile saved!");
  expect(screen.getByText("Space")).toBeTruthy();
});

test("omitting a previously saved answer cannot report a successful deletion", async () => {
  getQuizAnswers.mockResolvedValue({ success: true, data: [
    { id: 3, type: "text", question_text: "Priority", user_answer: [{ is_answered: true, answer: ["Space"] }] },
    { id: 4, type: "text", question_text: "Area", user_answer: [{ is_answered: true, answer: ["Brighton"] }] },
  ] });
  updateAllQuizAnswers.mockClear();
  render(<QuizSummary />);
  await screen.findByText("Priority");
  fireEvent.click(screen.getByText("Edit"));
  fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "" } });
  fireEvent.click(screen.getByText("Save profile"));
  expect(screen.getByText(/can't be left blank/)).toBeTruthy();
  expect(updateAllQuizAnswers).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Cancel"));
  expect(screen.getByText("Space")).toBeTruthy();
});

test("cancel after a mixed batch shows only confirmed changes", async () => {
  getQuizAnswers.mockResolvedValue({ success: true, data: [
    { id: 3, type: "text", question_text: "Priority", user_answer: [] },
    { id: 4, type: "text", question_text: "Area", user_answer: [] },
  ] });
  updateAllQuizAnswers.mockResolvedValue({ data: { success: true, results: [
    { question_id: 3, success: true, data: { answer: ["Space"] } },
    { question_id: 4, success: false },
  ] } });
  render(<QuizSummary />);
  await screen.findByText("Priority");
  fireEvent.click(screen.getByText("Edit"));
  const [priority, area] = screen.getAllByRole("textbox");
  fireEvent.change(priority, { target: { value: "Space" } });
  fireEvent.change(area, { target: { value: "Brighton" } });
  fireEvent.click(screen.getByText("Save profile"));
  await screen.findByText(/could not be saved/);
  expect(area.value).toBe("Brighton");
  fireEvent.click(screen.getByText("Cancel"));
  expect(screen.getByText("Space")).toBeTruthy();
  expect(screen.queryByText("Brighton")).toBeNull();
});
