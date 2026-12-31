export async function evaluateInterviewRound({
  endpoint = "",
  examCode,
  topic,
  question,
  answerText,
  cueMetrics
}) {
  if (endpoint) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examCode, topic, question, answerText, cueMetrics })
      });
      if (res.ok) return await res.json();
    } catch {}
  }

  const words = (answerText || "").trim().split(/\s+/).filter(Boolean).length;
  const hasStatic = /act|article|repo|policy|committee|msme|gdp|inflation/i.test(answerText || "");
  const score = Math.min(
    10,
    Math.max(3, Math.round((words >= 25 ? 4 : 2) + (hasStatic ? 3 : 1) + (cueMetrics?.gazePct >= 65 ? 2 : 1)))
  );

  return {
    score,
    openerFeedback: cueMetrics?.smileDetected
      ? "Warm greeting & composed opener."
      : "Start with a calm 1-second pause and soft smile/nod before answering.",
    contentFeedback: hasStatic
      ? "Good static anchor; close with a 1-line policy impact."
      : "Add 1 concrete act, committee, or metric to back your stance.",
    nextFollowUp: `Cross-question for ${examCode.replaceAll("_", " ")}: What is the biggest implementation risk in "${topic}"?`
  };
}
