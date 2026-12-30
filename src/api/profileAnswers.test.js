import api from "./client";
import { submitQuizAnswer, updateAllQuizAnswers } from "./api";
jest.mock("./client", () => ({ post: jest.fn(), put: jest.fn() }));

test.each([
  ["single_choice", 2, "option_id"], ["multiple_choice", [3,4], "option_id"],
  ["rating", 50000, "answer"], ["text", "home", "answer"],
])("both profile endpoints encode %s", async (type, value, field) => {
  const question = { id: 3, type };
  const expected = { question_id: 3, [field]: value };
  await submitQuizAnswer(question, value);
  await updateAllQuizAnswers([{ question, value }]);
  expect(api.post).toHaveBeenCalledWith("/api/quiz-answers/", expected);
  expect(api.put).toHaveBeenCalledWith("/api/quiz-answers/update-All", { answers: [expected] });
});

test("only batch forwards unknown types for per-item errors", async () => {
  const question = { id: 8, type: "unknown" };
  await expect(submitQuizAnswer(question, 1)).rejects.toThrow(/Unsupported/);
  await updateAllQuizAnswers([{ question, value: 1 }]);
  expect(api.put).toHaveBeenCalledWith("/api/quiz-answers/update-All", { answers: [{ question_id: 8 }] });
});
