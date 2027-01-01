const MAX_DAYS = 15;
const TODAY_STR = new Date().toISOString().slice(0, 10);

const FALLBACK_GK = [
  {
    id: "gk-1",
    date: TODAY_STR,
    source: "RBI",
    sector: "BANKING",
    category: "BANKING",
    exams: ["RBI", "NABARD", "IBPS_PO", "SBI_PO"],
    headline: "RBI Liquidity & Repo Framework Review",
    summary: "Standing Deposit Facility and LAF corridor adjustments keep overnight rates anchored.",
    static_fact: "RBI Act 1934 Sec 17(5) — liquidity, WMA/SDF & monetary framework"
  },
  {
    id: "gk-2",
    date: TODAY_STR,
    source: "PIB",
    sector: "UPSC",
    category: "SCHEMES",
    exams: ["UPSC_PRELIMS", "SSC_CGL", "NABARD"],
    headline: "Parliamentary Committees & Budget Scrutiny",
    summary: "Department-related standing committees review demand for grants before session votes.",
    static_fact: "Estimates Committee (30 Lok Sabha members) • Nodal ministry, launch year & funding pattern"
  },
  {
    id: "gk-3",
    date: TODAY_STR,
    source: "PIB",
    sector: "UPSC",
    category: "ENVIRONMENT",
    exams: ["UPSC_PRELIMS", "NABARD"],
    headline: "Wetland Conservation & Ramsar Buffer Zones",
    summary: "Eco-sensitive catchment rules aim to curb siltation and preserve migratory habitats.",
    static_fact: "Ramsar Convention (1971) & Montreux Record • Wetland ecology & conservation rules"
  }
];

const NOISE_RE = /\b(movie review|box office|k-?dramas?|c-?dramas?|anime|best .* films|top \d+ .* films|films of 202\d|cinema in 202\d|horror-thriller|welcomes 202\d|fireworks|interview|biopic|first look|swiggy|zomato|new year'?s? eve|celebrations live|bankruptcy|chapter 11|horoscope|wedding|pickle|spreadsheets|burger|cake|jumanji|apology for controversial|december quarter business|q[1-4]\s*(results|profit|business)|advances rise|hints at .* retirement|earthquake strikes|on brink of .* milestones|runs away from|reaches agreement with|academy's player|drama remain|stocks to watch|market holiday today|are bse and nse closed|unfortunate end to|flash floods|kill \d+|prison riots|avalanche live|first trading session|rupee closes|stock markets end|track:.*shines|track:.*shine|road accidents|engineering students die|protest at .* maidan|assaulted|sexual assault|human rights commission|arrest|quench .* thirst|customer experience|discontent brews|candidate list|farewell|delay farewell)\b/i;

const CATEGORIES = [
  "ALL",
  "BANKING",
  "ECONOMY",
  "SCHEMES",
  "INTERNATIONAL",
  "INVESTMENTS",
  "APPOINTMENTS",
  "DEFENCE",
  "SCIENCE_TECH",
  "ENVIRONMENT",
  "REPORTS_INDICES",
  "BOOKS_DAYS",
  "AWARDS",
  "SPORTS",
  "CULTURE_FILM",
  "STATES"
];

const CATEGORY_LABELS = {
  ALL: "All Categories",
  BANKING: "Banking",
  ECONOMY: "Economy & Budget",
  SCHEMES: "Ministries & Schemes",
  INTERNATIONAL: "International Affairs",
  INVESTMENTS: "Investments & M&A",
  APPOINTMENTS: "Appointments & Charge",
  DEFENCE: "Defence & Exercises",
  SCIENCE_TECH: "Science, Space & Tech",
  ENVIRONMENT: "Environment & Climate",
  REPORTS_INDICES: "Reports & Indices",
  BOOKS_DAYS: "Books & Important Days",
  AWARDS: "Awards & Honours",
  SPORTS: "Sports",
  CULTURE_FILM: "Culture & Film",
  STATES: "State News"
};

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

function inferCategory(row) {
  const text = `${row.headline || ""} ${row.summary || ""}`.toLowerCase();
  if (/\b(appoints?|appointed as|takes charge|assumed charge|secretary-general|ceo of|md & ceo|chairman of|governor of|director general|chief justice|executive director|rozgar mela|appointment letters)\b/.test(text)) return "APPOINTMENTS";
  if (/\b(rbi|reserve bank|repo rate|mpc|monetary penalty|co-operative bank|npa|sebi|nabard|irdai|liquidity|laf|wma|sdf|fcnr|ecb|ofcb|forex|iip|denomination notes)\b/.test(text)) return "BANKING";
  if (/\b(sun temple|temple|national film|iffi|unesco|world heritage|gi tag|classical dance|cultural festival|vedic|surya namaskar|monument|heritage|suryotsav)\b/.test(text)) return "CULTURE_FILM";
  if (/\b(cricket|football|tennis|badminton|chess|olympic|asian games|world cup|medal|grand prix|fide|icc|bcci|ipl|boxing federation|golf union|sports ministry|ioa|championship|title|pwl|wrestling)\b/.test(text)) return "SPORTS";
  if (/\b(military exercise|joint exercise|naval exercise|drdo|missile|submarine|fighter jet|defence ministry|defense ministry|indian navy|indian army|air force|coast guard|security operations)\b/.test(text)) return "DEFENCE";
  if (/\b(isro|space mission|satellite|quantum|biotech|semiconductor|artificial intelligence|cyber security|mission|research|bess|battery energy storage)\b/.test(text)) return "SCIENCE_TECH";
  if (/\b(ramsar|wetland|climate change|cop\d+|biodiversity|renewable energy|tiger reserve|emission|national park|forest|wildlife|greenhouse gas)\b/.test(text)) return "ENVIRONMENT";
  if (/\b(gdp|inflation|cpi|wpi|fiscal deficit|gst|union budget|trade deficit|exports|imports|tariff|customs duty|nse|bse|railway|act,\s*202\d|adb|world bank|loan|coal india|atf)\b/.test(text)) return "ECONOMY";
  if (/\b(index|ranking|survey|economic outlook|ease of doing business|global report)\b/.test(text)) return "REPORTS_INDICES";
  if (/\b(authored|memoir|world .* day|national .* day|theme of the day)\b/.test(text)) return "BOOKS_DAYS";
  if (/\b(award|prize|nobel|bharat ratna|padma|gallantry|honour|laureate|knight|nominations)\b/.test(text)) return "AWARDS";
  if (/\b(fdi|sovereign gold bond|sgb|ipo|bond yield|acquisition|merger|capex|stake sale|funding round)\b/.test(text)) return "INVESTMENTS";
  if (/\b(united nations|unsc|summit|bilateral|mou\b|treaty|embassy|g20|brics|asean|quad|foreign ministry|ceasefire|truce|un charter|international law)\b/.test(text)) return "INTERNATIONAL";
  if (/\b(scheme|yojana|mission|ministry|cabinet|portal|subsidy|grant|welfare|bill|act|pariksha pe charcha|pattadar|tribunal|citizen'?s?\s+charter)\b/.test(text)) return "SCHEMES";
  if (row.category && CATEGORIES.includes(String(row.category).toUpperCase())) {
    return String(row.category).toUpperCase();
  }
  return String(row.sector || "SCHEMES").toUpperCase();
}

function buildFallbackQuiz(items, batchDate) {
  const facts = items.map((x) => x.static_fact).filter(Boolean);
  const baseDistractors = [
    "Verify statutory act/article, nodal ministry & headquarters for this topic.",
    "Check institutional mandate, governing rules & India-specific context.",
    "Cross-check official notification/release for scope, dates & definitions."
  ];

  return items.slice(0, Math.min(10, items.length)).map((item, i) => {
    const correct = item.static_fact || "Verify institutional authority, policy/legal basis & India exam relevance";
    const pool = [...facts.filter((f) => f !== correct), ...baseDistractors];
    const distractors = [...new Set(pool)].slice(0, 3);
    const options = [...distractors];
    const answer = i % 4;
    options.splice(answer, 0, correct);

    return {
      id: `gk-local-q-${batchDate}-${i + 1}`,
      pack_id: `gk_${batchDate}`,
      section: "general_awareness",
      topic: `${item.category || item.sector || "GK"} Current + Static`,
      question: `Based on "${decodeEntities(item.headline || "Current Affairs").slice(0, 85)}", which static focus applies best?`,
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

  let items = FALLBACK_GK.map((row) => ({ ...row, category: inferCategory(row) }));
  let quiz = [];
  let batchDate = TODAY_STR;

  const rawBatches = Array.isArray(manifest?.gk_batches) ? manifest.gk_batches : [];
  const rollingBatches = [...rawBatches]
    .filter((b) => b?.path && b?.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, MAX_DAYS);

  const candidatePaths = rollingBatches.length
    ? rollingBatches.map((b) => b.path)
    : [manifest?.gk_latest].filter(Boolean);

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
          const itemDate = json.date || batchDate;
          if (!quiz.length && json.date) batchDate = json.date;
          if (Array.isArray(json.items)) {
            loaded.push(...json.items.map((it) => ({ ...it, date: it.date || itemDate })));
          }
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
        if (NOISE_RE.test(`${headline} ${summary}`)) continue;
        const key = `${(row.source_url || row.headline).toLowerCase().replace(/\W+/g, "").slice(0, 90)}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        const normalized = {
          ...row,
          date: row.date || batchDate,
          headline,
          summary,
          static_fact: decodeEntities(row.static_fact || "")
        };
        normalized.category = inferCategory(normalized);
        deduped.push(normalized);
      }

      deduped.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
      if (deduped.length) items = deduped;
    } catch {}
  }

  if (!quiz.length) {
    quiz = buildFallbackQuiz(items, batchDate);
  }

  let activeSector = "ALL";
  let activeCategory = "ALL";
  let activeDate = "ALL";

  const availableDates = [...new Set(items.map((x) => x.date).filter(Boolean))].slice(0, MAX_DAYS);

  function draw() {
    const sectors = ["ALL", "BANKING", "SSC", "UPSC"];
    const filtered = items.filter((x) => {
      const dateOk = activeDate === "ALL" || x.date === activeDate;
      const sectorOk = activeSector === "ALL" || String(x.sector || "").toUpperCase() === activeSector;
      const catOk = activeCategory === "ALL" || String(x.category || "").toUpperCase() === activeCategory;
      return dateOk && sectorOk && catOk;
    });

    const quizCount = quiz.length;

    host.innerHTML = `
      <div class="m8-card">
        <div class="m8-head">
          <h2>Daily GK &amp; Linked Static</h2>
          <div class="m8-filters" style="flex-wrap:wrap;gap:8px;align-items:center;">
            <select id="gk-date-select" class="m8-chip" style="padding:6px 10px;cursor:pointer;">
              <option value="ALL" ${activeDate === "ALL" ? "selected" : ""}>Last ${MAX_DAYS} Days (${availableDates.length}d)</option>
              ${availableDates.map(
                (d) => `<option value="${d}" ${activeDate === d ? "selected" : ""}>${d}</option>`
              ).join("")}
            </select>
            ${sectors
              .map((s) => `<button type="button" class="m8-chip ${activeSector === s ? "is-active" : ""}" data-sector="${s}">${s}</button>`)
              .join("")}
            <select id="gk-category-select" class="m8-chip" style="padding:6px 10px;cursor:pointer;">
              ${CATEGORIES.map(
                (c) => `<option value="${c}" ${activeCategory === c ? "selected" : ""}>${CATEGORY_LABELS[c] || c}</option>`
              ).join("")}
            </select>
            <button type="button" class="btn btn-primary" id="gk-quiz-btn">Take Today's GK Quiz (${quizCount})</button>
          </div>
        </div>
        <div class="gk-grid">
          ${
            filtered.length
              ? filtered
                  .map(
                    (row) => `
                      <article class="gk-item">
                        <span class="m8-chip">${escapeHtml(CATEGORY_LABELS[row.category] || row.category || "GENERAL")} • ${escapeHtml(row.source || row.sector || "GENERAL")} • ${escapeHtml(row.date || batchDate)}</span>
                        <h3>${escapeHtml(row.headline || "Current Affairs Note")}</h3>
                        <p>${escapeHtml(row.summary || "")}</p>
                        <div class="gk-static-box"><strong>Static Link:</strong> ${escapeHtml(row.static_fact || "Verify institutional authority, policy/legal basis & India exam relevance")}</div>
                      </article>
                    `
                  )
                  .join("")
              : `<div class="gk-static-box">Ee filter ki ippatiki items levu — "Last 15 Days", "ALL", leda "All Categories" select cheyyi.</div>`
          }
        </div>
      </div>
    `;

    host.querySelector("#gk-date-select")?.addEventListener("change", (e) => {
      activeDate = e.target.value;
      draw();
    });

    host.querySelectorAll("[data-sector]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeSector = btn.dataset.sector;
        draw();
      });
    });

    host.querySelector("#gk-category-select")?.addEventListener("change", (e) => {
      activeCategory = e.target.value;
      draw();
    });

    host.querySelector("#gk-quiz-btn")?.addEventListener("click", () => {
      onStartQuiz?.(quiz, batchDate);
    });
  }

  draw();
}