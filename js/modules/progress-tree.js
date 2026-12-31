import { dbStore } from "../core/storage.js";
import { getExamMeta } from "./exam-racks.js";

const LOCAL_ATTEMPTS_KEY = "sanctum_attempts_v1";

const STENCIL_LABELS = {
  RRB_PO: "RRB",
  RRB_CLERK: "RRB",
  IBPS_PO: "IBPS",
  SBI_PO: "SBI",
  RBI: "RBI",
  NABARD: "NABARD",
  SEBI: "SEBI",
  SIDBI: "SIDBI",
  EXIM: "EXIM",
  IRDAI: "IRDAI",
  LIC_AAO: "LIC",
  SSC_CGL: "CGL",
  SSC_CHSL: "CHSL",
  SSC_CPO: "CPO",
  SSC_AAO: "AAO",
  UPSC_PRELIMS: "UPSC"
};

const UPGRADE_TRACK = ["RRB_PO", "IBPS_PO", "SBI_PO", "NABARD", "SIDBI", "EXIM", "RBI", "SSC_CGL", "UPSC_PRELIMS"];

function readLocalAttempts() {
  try {
    const raw = localStorage.getItem(LOCAL_ATTEMPTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function loadAttemptsSafe() {
  for (const name of ["getAllAttempts", "listAttempts", "getAttempts"]) {
    const fn = dbStore?.[name];
    if (typeof fn === "function") {
      try {
        const rows = await fn.call(dbStore);
        if (Array.isArray(rows) && rows.length) return rows;
      } catch {}
    }
  }
  return readLocalAttempts();
}

function computeStreakDays(dayMap) {
  const oneDay = 86400000;
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  while (true) {
    const key = cursor.toISOString().slice(0, 10);
    if ((dayMap.get(key) || 0) > 0) {
      streak += 1;
      cursor.setTime(cursor.getTime() - oneDay);
    } else {
      break;
    }
  }
  return streak;
}

function computeMultiParamScore(attempts, dayCounts, streak, examCode) {
  const total = attempts.length;
  if (!total) {
    return {
      masteryPct: 6,
      marksScore: 0,
      dailyScore: 0,
      upgradeScore: 0,
      growthScore: 0,
      accuracy: 0,
      streak: 0,
      activeDays: 0,
      exploredCount: 0
    };
  }

  const correct = attempts.filter((a) => a.is_correct).length;
  const accuracy = Math.round((correct / total) * 100);

  // 1. Marks / Accuracy (35%)
  const marksScore = Math.round(accuracy * 0.35);

  // 2. Daily practice consistency (25%)
  const activeDays = dayCounts.size;
  const dailyRatio = Math.min(1, (activeDays / 14) * 0.65 + Math.min(streak, 14) / 40);
  const dailyScore = Math.round(dailyRatio * 25);

  // 3. Multi-exam / section upgrade breadth (20%)
  const distinctExams = new Set(attempts.map((a) => a.exam_code || examCode).filter(Boolean));
  const distinctSections = new Set(attempts.map((a) => a.section).filter(Boolean));
  const breadthRatio = Math.min(1, distinctExams.size / 4 * 0.6 + distinctSections.size / 5 * 0.4);
  const upgradeScore = Math.round(breadthRatio * 20);

  // 4. Learning improvement / velocity (20%)
  const half = Math.max(1, Math.floor(total / 2));
  const early = attempts.slice(0, half);
  const recent = attempts.slice(-half);
  const earlyAcc = early.filter((a) => a.is_correct).length / early.length;
  const recentAcc = recent.filter((a) => a.is_correct).length / recent.length;
  const delta = Math.max(-0.2, Math.min(0.4, recentAcc - earlyAcc));
  const growthScore = Math.round(Math.max(0, Math.min(1, 0.5 + delta * 1.4)) * 20);

  const masteryPct = Math.max(6, Math.min(100, marksScore + dailyScore + upgradeScore + growthScore));

  return {
    masteryPct,
    marksScore,
    dailyScore,
    upgradeScore,
    growthScore,
    accuracy,
    streak,
    activeDays,
    exploredCount: distinctExams.size
  };
}

export async function renderProgressTree({
  examCode = "RRB_PO",
  containers = ["slot-progress-preview", "route-progress"]
} = {}) {
  const meta = getExamMeta(examCode);
  const stencil = STENCIL_LABELS[examCode] || examCode.replaceAll("_", " ");
  const fontSize = stencil.length >= 6 ? 26 : stencil.length >= 4 ? 32 : 42;

  const attempts = await loadAttemptsSafe();
  const totalAttempts = attempts.length;

  const dayCounts = new Map();
  for (const a of attempts) {
    const ts = Number(a.ts || Date.now());
    const key = new Date(ts).toISOString().slice(0, 10);
    dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
  }

  const streak = computeStreakDays(dayCounts);
  const metrics = computeMultiParamScore(attempts, dayCounts, streak, examCode);

  // Liquid fill rises from bottom (y=118) to top (y=0)
  const fillRatio = metrics.masteryPct / 100;
  const rectY = Math.round(118 * (1 - fillRatio));
  const rectH = 118 - rectY;

  // 84-day consistency blocks
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const oneDay = 86400000;
  const blocks = [];

  for (let i = 83; i >= 0; i--) {
    const d = new Date(today.getTime() - i * oneDay);
    const key = d.toISOString().slice(0, 10);
    const count = dayCounts.get(key) || 0;
    let lvl = "";
    if (count >= 18) lvl = "lvl-4";
    else if (count >= 10) lvl = "lvl-3";
    else if (count >= 4) lvl = "lvl-2";
    else if (count >= 1) lvl = "lvl-1";
    blocks.push(`<span class="day-block ${lvl}" title="${key}: ${count} attempts"></span>`);
  }

  const upgradePills = UPGRADE_TRACK.map((code) => {
    const isCurrent = code === examCode;
    const label = STENCIL_LABELS[code] || code;
    return `<span class="upgrade-pill ${isCurrent ? "is-current" : ""}">${label}</span>`;
  }).join("");

  const html = `
    <div class="tree-card">
      <div class="tree-head">
        <h2>${stencil} Mastery Shape</h2>
        <span class="tree-meta">${meta.label} • Multi-Factor Bottom-to-Top Fill</span>
      </div>
      <div class="tree-grid">
        <div class="exam-shape-stage">
          <svg class="exam-shape-svg" viewBox="0 0 220 118" aria-label="${stencil} mastery fill">
            <defs>
              <clipPath id="examStencilClip-${examCode}">
                <text x="110" y="60" class="exam-shape-text" style="font-size:${fontSize}px;">${stencil}</text>
              </clipPath>
              <linearGradient id="examLiquidGrad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stop-color="#1b4d37" />
                <stop offset="60%" stop-color="#2f7a58" />
                <stop offset="100%" stop-color="#69b892" />
              </linearGradient>
            </defs>
            <text x="110" y="60" class="exam-shape-text is-bg" style="font-size:${fontSize}px;">${stencil}</text>
            <g clip-path="url(#examStencilClip-${examCode})">
              <rect x="0" y="${rectY}" width="220" height="${rectH}" fill="url(#examLiquidGrad)" />
            </g>
          </svg>
          <span class="role-pct-badge">${stencil}: ${metrics.masteryPct}%</span>
          <div class="shape-metrics">
            <div class="shape-metric"><span>Marks</span><span>${metrics.marksScore}/35</span></div>
            <div class="shape-metric"><span>Daily</span><span>${metrics.dailyScore}/25</span></div>
            <div class="shape-metric"><span>Upgrade</span><span>${metrics.upgradeScore}/20</span></div>
            <div class="shape-metric"><span>Growth</span><span>${metrics.growthScore}/20</span></div>
          </div>
        </div>

        <div class="consistency-panel">
          <div class="consistency-stats">
            <span class="tree-chip">Attempts: ${totalAttempts}</span>
            <span class="tree-chip">Accuracy: ${metrics.accuracy}%</span>
            <span class="tree-chip">Streak: ${metrics.streak}d</span>
            <span class="tree-chip">Active Days: ${metrics.activeDays}</span>
            <span class="tree-chip">Exams Tried: ${metrics.exploredCount}</span>
          </div>
          <div class="day-blocks">${blocks.join("")}</div>
          <div class="upgrade-strip">${upgradePills}</div>
        </div>
      </div>
    </div>
  `;

  for (const id of containers) {
    const host = document.getElementById(id);
    if (host) host.innerHTML = html;
  }
}
