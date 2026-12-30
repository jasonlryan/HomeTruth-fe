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
