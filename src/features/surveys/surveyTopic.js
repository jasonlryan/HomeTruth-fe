// Only this bounded topic is sent in the read URL. Private question text stays in chat.
export function surveyTopic(question) {
  if (/\b(roof|roofs|roofing)\b/i.test(question || "")) return "roof";
  if (/\b(about|regarding|concerning|damp|subsidence|cracks|electrics|asbestos)\b/i.test(question || "")) return "unsupported";
  return undefined;
}
