export function readQuestionHandoff(state, userId) {
  if (userId == null || state?.questionOwnerId == null ||
      String(state.questionOwnerId) !== String(userId) || typeof state.question !== "string") return "";
  return state.question.slice(0, 4000);
}
