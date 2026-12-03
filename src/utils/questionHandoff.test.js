import { readQuestionHandoff } from './questionHandoff';
test('a question handoff belongs only to its signed-in account', () => {
 const state={question:'Private question for my home',questionOwnerId:7};
 expect(readQuestionHandoff(state,7)).toBe(state.question);
 expect(readQuestionHandoff(state,8)).toBe('');
 expect(readQuestionHandoff(state,null)).toBe('');
 expect(readQuestionHandoff({question:state.question},7)).toBe('');
});
