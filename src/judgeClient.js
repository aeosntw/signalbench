




(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory(require("./modelClient"));
  } else {
    root.JudgeClient = factory(root.ModelClient);
  }
})(typeof self !== "undefined" ? self : this, function (ModelClient) {
  const { streamChatCompletion } = ModelClient;

  function extractJson(text) {
    
    const cleaned = text.replace(/```json/gi, "").replace(/```/g, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1 || end < start) {
      throw new Error(`Judge did not return JSON: ${text.slice(0, 200)}`);
    }
    return JSON.parse(cleaned.slice(start, end + 1));
  }

  




  async function judgeAnswer({
    judgeConfig,
    question,
    expectedAnswer,
    graderNote,
    candidateAnswer,
    timeoutMs = 30000,
    rateLimitRetries = 3,
    rateLimitRetryDelayMs = 15000,
    onRetry = () => {},
  }) {
    const sys =
      "You are a strict, terse fact-checking grader for an LLM benchmark. " +
      "You will be given a question, a reference/expected answer (with optional grading notes), " +
      "and a candidate model's raw answer. Decide if the candidate answer is factually correct and " +
      "responsive to the question, being lenient about phrasing/formatting but strict about facts. " +
      'Respond with ONLY a JSON object, no prose, no markdown fences: ' +
      '{"correct": true|false, "confidence": 0-1, "explanation": "<one short sentence>"}';

    const user = [
      `Question: ${question}`,
      `Expected answer: ${expectedAnswer}`,
      graderNote ? `Grading notes: ${graderNote}` : null,
      `Candidate's raw answer: ${JSON.stringify(candidateAnswer)}`,
    ]
      .filter(Boolean)
      .join("\n");

    const result = await streamChatCompletion({
      baseUrl: judgeConfig.baseUrl,
      apiKey: judgeConfig.apiKey,
      model: judgeConfig.model,
      messages: [
        { role: "system", content: sys },
        { role: "user", content: user },
      ],
      maxTokens: 150,
      temperature: 0,
      timeoutMs,
      onToken: () => {},
      rateLimitRetries,
      rateLimitRetryDelayMs,
      onRetry,
    });

    try {
      const parsed = extractJson(result.text);
      return {
        correct: !!parsed.correct,
        confidence: typeof parsed.confidence === "number" ? parsed.confidence : null,
        explanation: parsed.explanation || "",
        raw: result.text,
      };
    } catch (e) {
      
      
      const lower = result.text.toLowerCase();
      return {
        correct: lower.includes("true") && !lower.includes("false"),
        confidence: 0,
        explanation: `Judge output unparseable, used fallback heuristic. Raw: ${result.text.slice(0, 150)}`,
        raw: result.text,
        judgeParseFailed: true,
      };
    }
  }

  return { judgeAnswer };
});
