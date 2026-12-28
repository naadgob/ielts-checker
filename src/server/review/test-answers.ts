// Made-up answers of the models, for tests only.
export function rawBands(task = 6, coherence = 6, vocabulary = 7, grammar = 6) {
  const band = (value: number) => ({ evidence: "e", limit: "l", band: value });
  return { criteria: { task: band(task), coherence: band(coherence), vocabulary: band(vocabulary), grammar: band(grammar) } };
}

export function rawAnalysis() {
  const criterion = () => ({ why: "Why.", strengths: [], weaknesses: [], next: "Next." });
  return {
    summary: "Summary.", priorities: [{ title: "T", what: "W", how: "H", criterion: "task" }], question: [],
    criteria: { task: criterion(), coherence: criterion(), vocabulary: criterion(), grammar: criterion() },
    paragraphs: [], corrections: [], patterns: [], vocabulary: [], practice: [],
  };
}
