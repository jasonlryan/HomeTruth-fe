import { surveyTopic } from './surveyTopic';
test.each(['What did my survey say about the roof?', 'What about the roofs?', 'Was the roofing inspected?'])('keeps roof topic on reopen: %s', question => {
  expect(surveyTopic(question)).toBe('roof');
});
test.each(['What did my survey flag?', 'Show my survey', undefined])('preserves generic survey reads: %s', question => {
  expect(surveyTopic(question)).toBeUndefined();
});
test.each(['What about damp?', 'Did the survey mention asbestos?'])('does not pretend an unsupported topic is roof evidence: %s', question => {
  expect(surveyTopic(question)).toBe('unsupported');
});
