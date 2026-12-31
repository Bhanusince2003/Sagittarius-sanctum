import { dbStore } from "../core/storage.js";
import { buildAdaptiveQueue, computeNextWeakness, flattenPackQuestions } from "../core/adaptive-engine.js";

const LOCAL_STATS_KEY = "sanctum_topic_stats_v1";
const LOCAL_ATTEMPTS_KEY = "sanctum_attempts_v1";

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(s / 60)).padStart(2, "0");
  const r = String(s % 60).padStart(2, "0");
  return `${m}:${r}`;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

async function callFirstAvailable(candidates, ...args) {
  for (const name of candidates) {
    const fn = dbStore?.[name];
    if (typeof fn === "function") {
      return await fn.apply(dbStore, args);
    }
  }
  return null;
}

async function loadSectionQuestions(section) {
  const direct = await callFirstAvailable(
    ["getQuestionsBySection", "queryQuestionsBySection", "findQuestionsBySection"],
    section
  );
  if (Array.isArray(direct) && direct.length) return direct;

  const all = await callFirstAvailable(
    ["getAllQuestions", "listQuestions", "readAllQuestions", "getQuestions"],
    section
  );
  if (Array.isArray(all) && all.length) {
    return section ? all.filter((q) => !q.section || q.section === section) : all;
  }
  return [];
}

async function loadAllTopicStats() {
  const fromDb = await callFirstAvailable(["getAllTopicStats", "listTopicStats", "getTopicStats"]);
  if (Array.isArray(fromDb)) return fromDb;
  return readJson(LOCAL_STATS_KEY, []);
}

async function persistTopicStat(stat) {
  const saved = await callFirstAvailable(["saveTopicStat", "upsertTopicStat", "putTopicStat"], stat);
  if (saved !== null) return;

  const list = readJson(LOCAL_STATS_KEY, []);
  const idx = list.findIndex((s) => s.topic === stat.topic);
  if (idx >= 0) list[idx] = stat;
  else list.push(stat);
  writeJson(LOCAL_STATS_KEY, list);
}

async function persistAttempt(attempt) {
  const saved = await callFirstAvailable(["logAttempt", "addAttempt", "saveAttempt"], attempt);
  if (saved !== null) return;

  const list = readJson(LOCAL_ATTEMPTS_KEY, []);
  list.push(attempt);
  writeJson(LOCAL_ATTEMPTS_KEY, list.slice(-500));
}

async function persistQuestions(items) {
  if (!Array.isArray(items) || !items.length) return;
  await callFirstAvailable(["upsertQuestions", "putQuestions", "saveQuestions", "addQuestions"], items);
}

export function createBookFlipController({ onSessionUpdated, toast } = {}) {
  let overlay = null;
  let questions = [];
  let index = 0;
  let answers = new Map();
  let questionStartMs = Date.now();
  let elapsedSec = 0;
  let timerId = null;
  let metaContext = { examCode: "RRB_PO", section: "reasoning", title: "Practice Book" };

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "book-stage-backdrop";
    overlay.className = "book-stage-backdrop is-hidden";
    overlay.innerHTML = `
      <div class="book-modal" role="dialog" aria-modal="true">
        <div class="book-topbar">
          <div class="book-title-group">
            <h3 id="book-modal-title">Open-Book Test</h3>
            <small id="book-modal-sub">Adaptive Queue</small>
          </div>
          <div class="book-controls">
            <span class="book-hud-pill" id="book-progress-pill">1 / 1</span>
            <span class="book-hud-pill" id="book-timer-pill">00:00</span>
            <button type="button" class="btn btn-secondary" id="book-close-btn">Close</button>
          </div>
        </div>

        <div class="book-perspective">
          <div class="book-spread" id="book-spread">
            <article class="book-page book-page-left" id="book-page-left"></article>
            <article class="book-page book-page-right" id="book-page-right"></article>
          </div>
        </div>

        <div class="book-footer">
          <button type="button" class="btn btn-secondary" id="book-prev-btn">← Prev Page</button>
          <span class="book-hud-pill" id="book-score-pill">Weakness updates live</span>
          <button type="button" class="btn btn-primary" id="book-next-btn">Next Page →</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.querySelector("#book-close-btn").addEventListener("click", close);
    overlay.querySelector("#book-prev-btn").addEventListener("click", () => turnPage(-1));
    overlay.querySelector("#book-next-btn").addEventListener("click", () => turnPage(1));
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });

    return overlay;
  }

  function startTimer() {
    stopTimer();
    timerId = setInterval(() => {
      elapsedSec += 1;
      const el = overlay?.querySelector("#book-timer-pill");
      if (el) el.textContent = formatClock(elapsedSec);
    }, 1000);
  }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function triggerFlipAnim(direction) {
    const spread = overlay?.querySelector("#book-spread");
    if (!spread) return;
    spread.querySelectorAll(".book-flip-leaf").forEach((n) => n.remove());

    const leaf = document.createElement("div");
    leaf.className = `book-flip-leaf ${direction > 0 ? "is-next" : "is-prev"}`;
    leaf.innerHTML = `<div class="book-leaf-face"></div><div class="book-leaf-face is-back"></div>`;
    spread.appendChild(leaf);
    setTimeout(() => leaf.remove(), 600);
  }

  function renderSpread() {
    const q = questions[index];
    const left = overlay.querySelector("#book-page-left");
    const right = overlay.querySelector("#book-page-right");
    const prog = overlay.querySelector("#book-progress-pill");
    const prevBtn = overlay.querySelector("#book-prev-btn");
    const nextBtn = overlay.querySelector("#book-next-btn");

    prog.textContent = `${Math.min(index + 1, questions.length || 1)} / ${Math.max(questions.length, 1)}`;
    prevBtn.disabled = index === 0;
    nextBtn.textContent = index >= questions.length - 1 ? "Finish Book" : "Next Page →";

    if (!q) {
      left.innerHTML = `<span class="book-page-tag">Context</span><p class="book-passage">No questions found for this volume yet. Admin can import JSON in Studio.</p>`;
      right.innerHTML = `<p class="book-question">Empty Volume</p>`;
      return;
    }

    const passageText = q.passage
      ? q.passage
      : `Volume: ${metaContext.title}\nExam Target: ${metaContext.examCode.replaceAll("_", " ")}\nTopic: ${q.topic}\n\nTip: Solve mentally or on scratchpad, then flip pages with ← / →.`;

    left.innerHTML = `
      <span class="book-page-tag">${q.topic || "Reference Page"}</span>
      <div class="book-passage">${passageText}</div>
    `;

    const existing = answers.get(q.id);
    const optionsHtml = (q.options || [])
      .map((opt, i) => {
        let cls = "book-option";
        if (existing) {
          if (i === q.answer) cls += " is-correct";
          else if (i === existing.selected && !existing.isCorrect) cls += " is-wrong";
        }
        return `<button type="button" class="${cls}" data-opt="${i}" ${existing ? "disabled" : ""}>${String.fromCharCode(65 + i)}. ${opt}</button>`;
      })
      .join("");

    const expHtml = existing
      ? `<div class="book-explanation"><strong>${existing.isCorrect ? "Correct" : "Review"}</strong> (Weakness → ${existing.nextWeakness}): ${q.explanation || "Check concept notes."}</div>`
      : "";

    right.innerHTML = `
      <span class="book-page-tag">Question ${index + 1}</span>
      <h4 class="book-question">${q.question}</h4>
      <div class="book-options">${optionsHtml}</div>
      ${expHtml}
    `;

    questionStartMs = Date.now();

    right.querySelectorAll(".book-option").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const chosen = Number(btn.dataset.opt);
        const isCorrect = chosen === q.answer;
        const spentSec = Math.max(1, Math.round((Date.now() - questionStartMs) / 1000));

        const allStats = await loadAllTopicStats().catch(() => []);
        const prevStat = Array.isArray(allStats) ? allStats.find((s) => s.topic === q.topic) : null;
        const nextWeakness = computeNextWeakness(prevStat?.weakness, isCorrect, spentSec, q.target_sec || 60);

        await persistTopicStat({
          topic: q.topic || "General",
          weakness: nextWeakness,
          attempts: (prevStat?.attempts || 0) + 1,
          correct: (prevStat?.correct || 0) + (isCorrect ? 1 : 0),
          last_seen: Date.now()
        });

        await persistAttempt({
          question_id: q.id,
          pack_id: q.pack_id,
          section: q.section,
          topic: q.topic,
          selected: chosen,
          is_correct: isCorrect,
          time_sec: spentSec,
          ts: Date.now()
        });

        answers.set(q.id, { selected: chosen, isCorrect, nextWeakness });
        overlay.querySelector("#book-score-pill").textContent = `${q.topic}: weakness ${nextWeakness}`;
        renderSpread();
        if (typeof onSessionUpdated === "function") onSessionUpdated();
      });
    });
  }

  function turnPage(delta) {
    if (delta > 0 && index >= questions.length - 1) {
      close();
      toast?.("Book session complete — adaptive queue updated");
      return;
    }
    const nextIdx = Math.max(0, Math.min(questions.length - 1, index + delta));
    if (nextIdx === index) return;
    triggerFlipAnim(delta);
    index = nextIdx;
    renderSpread();
  }

  async function open({ examCode, section, packId, book, manifest }) {
    try {
      ensureOverlay();
      metaContext = {
        examCode: examCode || "RRB_PO",
        section: section || "reasoning",
        title: book?.label || "Practice Volume"
      };

      let pool = await loadSectionQuestions(section).catch(() => []);

      if (!pool.length && manifest?.question_packs?.length) {
        const matched =
          manifest.question_packs.find((p) => p.id === packId) ||
          manifest.question_packs.find((p) => p.section === section) ||
          manifest.question_packs[0];
        if (matched?.path) {
          try {
            const res = await fetch(matched.path);
            if (res.ok) {
              pool = flattenPackQuestions(await res.json());
              await persistQuestions(pool);
            }
          } catch (_) {}
        }
      }

      const stats = await loadAllTopicStats().catch(() => []);
      const statsMap = new Map(Array.isArray(stats) ? stats.map((s) => [s.topic, s]) : []);
      questions = buildAdaptiveQueue(pool, statsMap, book?.targetCount || 25);
      index = 0;
      answers = new Map();
      elapsedSec = 0;

      overlay.querySelector("#book-modal-title").textContent = `${metaContext.title} — ${metaContext.examCode.replaceAll("_", " ")}`;
      overlay.querySelector("#book-modal-sub").textContent = `Section: ${metaContext.section} • Adaptive ordering active`;
      overlay.querySelector("#book-timer-pill").textContent = "00:00";
      overlay.querySelector("#book-score-pill").textContent = "Select an option on the right page";

      renderSpread();
      overlay.classList.remove("is-hidden");
      startTimer();
    } catch (err) {
      console.error("Book flip open failed:", err);
      toast?.("Could not open book — check Console for details");
    }
  }

  function close() {
    stopTimer();
    overlay?.classList.add("is-hidden");
  }

  return { open, close };
}
