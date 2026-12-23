// Parses the JSON the AI grader returns. Returns null when the output is not usable.
export function parseGrades(text, expectedCount) {
  if (!text) return null;
  let data;
  try {
    data = JSON.parse(text.replace(/```json|```/g, '').trim());
  } catch {
    return null;
  }
  if (!Array.isArray(data?.items) || data.items.length !== expectedCount) return null;
  return data.items.map(it => ({
    score: Math.min(100, Math.max(0, Math.round(Number(it.score) || 0))),
    feedback: String(it.feedback || '').slice(0, 300)
  }));
}
