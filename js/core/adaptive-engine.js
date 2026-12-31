const MIN_WEAKNESS = 10;
const MAX_WEAKNESS = 100;
const DEFAULT_WEAKNESS = 50;

export function clampWeakness(score) {
  const num = Number.isFinite(score) ? score : DEFAULT_WEAKNESS;
  return Math.max(MIN_WEAKNESS, Math.min(MAX_WEAKNESS, Math.round(num)));
}

export function computeNextWeakness(currentScore, isCorrect, timeTakenSec = 0, targetSec = 60) {
  const base = currentScore == null ? DEFAULT_WEAKNESS : clampWeakness(currentScore);
  if (!isCorrect) {
    return clampWeakness(base + 10);
  }
  const slowPenalty = timeTakenSec > targetSec * 1.6 ? 2 : 0;
  return clampWeakness(base - 5 + slowPenalty);
}

/**
 * Flattens a pack (single questions OR passage/DI/MIMO sets with items[])
 * into playable entries while preserving shared context for the left book page.
 */
export function flattenPackQuestions(packJson) {
  if (!packJson || typeof packJson !== "object") return [];
  const packId = packJson.pack_id || "unknown-pack";
  const section = packJson.section || "general";
  const exams = Array.isArray(packJson.exams) ? packJson.exams : [];

  if (Array.isArray(packJson.items) && packJson.items.length > 0) {
    return packJson.items.map((item, idx) => ({
      id: item.id || `${packId}-q${idx + 1}`,
      pack_id: packId,
      section,
      exams,
      topic: item.topic || packJson.topic || "General",
      format: packJson.format || "set",
      passage: item.passage || packJson.passage || "",
      question: item.question || "",
      options: Array.isArray(item.options) ? item.options : [],
      answer: Number.isInteger(item.answer) ? item.answer : 0,
      explanation: item.explanation || "",
      target_sec: Number(item.target_sec || packJson.target_sec || 75)
    }));
  }

  if (Array.isArray(packJson.questions)) {
    return packJson.questions.map((q, idx) => ({
      id: q.id || `${packId}-q${idx + 1}`,
      pack_id: packId,
      section: q.section || section,
      exams: Array.isArray(q.exams) ? q.exams : exams,
      topic: q.topic || "General",
      format: q.format || "single",
      passage: q.passage || "",
      question: q.question || "",
      options: Array.isArray(q.options) ? q.options : [],
      answer: Number.isInteger(q.answer) ? q.answer : 0,
      explanation: q.explanation || "",
      target_sec: Number(q.target_sec || 60)
    }));
  }

  return [];
}

/**
 * Orders questions so weak topics surface more often, with slight jitter
 * so repeated sessions do not feel hardcoded.
 */
export function buildAdaptiveQueue(questions, topicStatsMap = new Map(), limit = 40) {
  const now = Date.now();
  const scored = questions.map((q, i) => {
    const stat = topicStatsMap.get(q.topic);
    const weakness = stat ? clampWeakness(stat.weakness) : DEFAULT_WEAKNESS;
    const attempts = stat?.attempts || 0;
    const daysSince = stat?.last_seen ? (now - stat.last_seen) / 86400000 : 7;
    const freshnessBonus = Math.min(20, daysSince * 2.5);
    const unseenBonus = attempts === 0 ? 12 : 0;
    const jitter = ((i * 37 + weakness * 13) % 19) - 9;

    return {
      q,
      priority: weakness + freshnessBonus + unseenBonus + jitter
    };
  });

  scored.sort((a, b) => b.priority - a.priority);
  return scored.slice(0, Math.max(1, limit)).map((entry) => entry.q);
}
