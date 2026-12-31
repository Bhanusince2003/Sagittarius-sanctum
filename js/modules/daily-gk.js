const FALLBACK_GK = [
  {
    id: "gk-1",
    date: "2026-12-30",
    sector: "BANKING",
    exams: ["RBI", "NABARD", "IBPS_PO", "SBI_PO"],
    headline: "RBI Liquidity & Repo Framework Review",
    summary: "Standing Deposit Facility and LAF corridor adjustments keep overnight rates anchored.",
    static_fact: "RBI Act, 1934 governs monetary policy operations; MPC has 6 members."
  },
  {
    id: "gk-2",
    date: "2026-12-30",
    sector: "SSC",
    exams: ["SSC_CGL", "SSC_CHSL", "SSC_CPO"],
    headline: "Parliamentary Committees & Budget Scrutiny",
    summary: "Department-related standing committees review demand for grants before session votes.",
    static_fact: "Estimates Committee has 30 members, all from Lok Sabha; no MLC/RS members."
  },
  {
    id: "gk-3",
    date: "2026-12-30",
    sector: "UPSC",
    exams: ["UPSC_PRELIMS", "NABARD"],
    headline: "Wetland Conservation & Ramsar Buffer Zones",
    summary: "Eco-sensitive catchment rules aim to curb siltation and preserve migratory habitats.",
    static_fact: "Ramsar Convention was adopted in 1971; Montreux Record tracks ecological change."
  }
];

function decodeEntities(text = "") {
  return String(text)
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&#8377;/gi, "₹")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(text = "") {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildFallbackQuiz(items, batchDate) {
  const distractors = [
    "SEBI Act 1992 governs only commodity futures clearing",
    "Finance Commission is a statutory body under Article 356",
    "Repo rate is fixed solely by commercial bank boards"
  ];

  return items.slice(0, 6).map((item, i) => {
    const correct = item.static_fact || "Revise core constitutional & banking statutes.";
    const options = [...distractors];
    const answer = i % 4;
    options.splice(answer, 0, correct);

    return {
      id: `gk-local-q-${batchDate}-${i + 1}`,
      pack_id: `gk_${batchDate}`,
      section: "general_awareness",
      topic: `${item.sector || "GK"} Current + Static`,
      question: `Based on "${decodeEntities(item.headline || "Current Affairs").slice(0, 85)}", which static reference links best?`,
      options,
      answer,
      explanation: correct,
      target_sec: 45
    };
  });
}

export async function renderDailyGk({ manifest, containerId = "route-gk", onStartQuiz } = {}) {
  const host = document.getElementById(containerId);
  if (!host) return;

  let items = [...FALLBACK_GK];
  let quiz = [];
  let batchDate = new Date().toISOString().slice(0, 10);

  const batches = Array.isArray(manifest?.gk_batches) ? manifest.gk_batches : [];
  const candidatePaths = [
    manifest?.gk_latest,
    ...batches.slice(0, 3).map((b) => b?.path)
  ].filter(Boolean);

  if (candidatePaths.length) {
    try {
      const loaded = [];
      const seenPaths = new Set();
      for (const p of candidatePaths) {
        if (seenPaths.has(p)) continue;
        seenPaths.add(p);
        const res = await fetch(p);
        if (!res.ok) continue;
        const json = await res.json();
        if (Array.isArray(json)) {
          loaded.push(...json);
        } else {
          if (json.date && !quiz.length) batchDate = json.date;
          if (Array.isArray(json.items)) loaded.push(...json.items);
          if (!quiz.length && Array.isArray(json.quiz) && json.quiz.length) {
            quiz = json.quiz;
          }
        }
      }

      const seenKeys = new Set();
      const deduped = [];
      for (const row of loaded) {
        const headline = decodeEntities(row.headline || "");
        const summary = decodeEntities(row.summary || "");
        const key = row.source_url || row.id || `${row.sector || ""}:${headline}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        deduped.push({
          ...row,
          headline,
          summary,
          static_fact: decodeEntities(row.static_fact || "")
        });
      }
      if (deduped.length) items = deduped;
    } catch {}
  }

  if (!quiz.length) {
    quiz = buildFallbackQuiz(items, batchDate);
  }

  let activeSector = "ALL";

  function draw() {
    const sectors = ["ALL", "BANKING", "SSC", "UPSC"];
    const filtered = activeSector === "ALL"
      ? items
      : items.filter((x) => String(x.sector || "").toUpperCase() === activeSector);

    host.innerHTML = `
      <div class="m8-card">
        <div class="m8-head">
          <h2>Daily GK &amp; Linked Static</h2>
          <div class="m8-filters">
            ${sectors
              .map((s) => `<button type="button" class="m8-chip ${activeSector === s ? "is-active" : ""}" data-sector="${s}">${s}</button>`)
              .join("")}
            <button type="button" class="btn btn-primary" id="gk-quiz-btn">Take Today's GK Quiz (${quiz.length})</button>
          </div>
        </div>
        <div class="gk-grid">
          ${filtered
            .map(
              (row) => `
                <article class="gk-item">
                  <span class="m8-chip">${escapeHtml(row.sector || "GENERAL")} • ${escapeHtml(row.date || batchDate)}</span>
                  <h3>${escapeHtml(row.headline || "Current Affairs Note")}</h3>
                  <p>${escapeHtml(row.summary || "")}</p>
                  <div class="gk-static-box"><strong>Static Link:</strong> ${escapeHtml(row.static_fact || "Revise core syllabus notes.")}</div>
                </article>
              `
            )
            .join("")}
        </div>
      </div>
    `;

    host.querySelectorAll("[data-sector]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeSector = btn.dataset.sector;
        draw();
      });
    });

    host.querySelector("#gk-quiz-btn")?.addEventListener("click", () => {
      onStartQuiz?.(quiz, batchDate);
    });
  }

  draw();
}
