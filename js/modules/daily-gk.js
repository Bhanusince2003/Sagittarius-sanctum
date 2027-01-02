const MAX_DAYS = 15;
const TODAY_STR = new Date().toISOString().slice(0, 10);
const BOOKMARK_KEY = "gk_bookmarks_v2";

const EXAM_PROFILES = {
  ALL: { label: "ALL", categories: null },
  BANKING: {
    label: "BANK EXAM",
    categories: ["BANKING", "ECONOMY", "INVESTMENTS", "APPOINTMENTS", "INTERNATIONAL", "REPORTS_INDICES"]
  },
  SSC: {
    label: "SSC",
    categories: ["APPOINTMENTS", "AWARDS", "SPORTS", "BOOKS_DAYS", "CULTURE_FILM", "SCHEMES"]
  },
  UPSC: {
    label: "UPSC / PCS",
    categories: ["SCHEMES", "INTERNATIONAL", "ENVIRONMENT", "SCIENCE_TECH", "DEFENCE", "REPORTS_INDICES", "APPOINTMENTS"]
  }
};

const CATEGORIES = [
  "ALL",
  "BANKING",
  "ECONOMY",
  "APPOINTMENTS",
  "SCHEMES",
  "INTERNATIONAL",
  "INVESTMENTS",
  "DEFENCE",
  "SCIENCE_TECH",
  "ENVIRONMENT",
  "REPORTS_INDICES",
  "BOOKS_DAYS",
  "AWARDS",
  "SPORTS",
  "CULTURE_FILM"
];

const CATEGORY_LABELS = {
  ALL: "All Categories",
  BANKING: "Banking & RBI",
  ECONOMY: "Economy & Budget",
  APPOINTMENTS: "Appointments",
  SCHEMES: "Schemes & Polity",
  INTERNATIONAL: "International",
  INVESTMENTS: "Investments",
  DEFENCE: "Defence",
  SCIENCE_TECH: "Space & Tech",
  ENVIRONMENT: "Environment",
  REPORTS_INDICES: "Reports & Indices",
  BOOKS_DAYS: "Important Days",
  AWARDS: "Awards & Honours",
  SPORTS: "Sports",
  CULTURE_FILM: "Culture & Heritage"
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

function getBookmarks() {
  try {
    return new Set(JSON.parse(localStorage.getItem(BOOKMARK_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function saveBookmarks(set) {
  try {
    localStorage.setItem(BOOKMARK_KEY, JSON.stringify([...set]));
  } catch {}
}

function extractFigures(text = "") {
  const matches = text.match(/(?:₹\s?[\d,.]+\s?(?:lakh\s?crore|crore|lakh|million|billion)?|\$\s?[\d,.]+\s?(?:million|billion|trillion)?|\b\d+(?:\.\d+)?%)/gi);
  return matches ? [...new Set(matches.map((m) => m.trim()))].slice(0, 4) : [];
}

export async function renderDailyGk({ manifest, containerId = "route-gk", onStartQuiz } = {}) {
  const host = document.getElementById(containerId);
  if (!host) return;

  let items = [];
  let quiz = [];
  let batchDate = TODAY_STR;
  let sourceStatus = {};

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
        const itemDate = json.date || batchDate;
        if (!Object.keys(sourceStatus).length && json.source_status) sourceStatus = json.source_status;
        if (!quiz.length && json.date) batchDate = json.date;
        if (Array.isArray(json.items)) {
          loaded.push(...json.items.map((it) => ({ ...it, date: it.date || itemDate })));
        }
        if (!quiz.length && Array.isArray(json.quiz) && json.quiz.length) {
          quiz = json.quiz;
        }
      }
      loaded.sort((a, b) => (b.relevance_score || 0) - (a.relevance_score || 0) || String(b.date || "").localeCompare(String(a.date || "")));
      items = loaded.map((row) => ({
        ...row,
        headline: decodeEntities(row.headline || ""),
        summary: decodeEntities(row.summary || ""),
        static_fact: decodeEntities(row.static_fact || ""),
        key_figures: Array.isArray(row.key_figures) && row.key_figures.length
          ? row.key_figures
          : extractFigures(`${row.headline || ""} ${row.summary || ""}`)
      }));
    } catch {}
  }

  let activeSector = "BANKING";
  let activeCategory = "ALL";
  let activeDate = "ALL";
  let searchQuery = "";
  let onlyBookmarked = false;
  const bookmarks = getBookmarks();

  const availableDates = [...new Set(items.map((x) => x.date).filter(Boolean))].slice(0, MAX_DAYS);

  function draw() {
    const sectors = ["ALL", "BANKING", "UPSC", "SSC"];
    const profile = EXAM_PROFILES[activeSector] || EXAM_PROFILES.ALL;
    const q = searchQuery.trim().toLowerCase();

    const filtered = items.filter((x) => {
      if (onlyBookmarked && !bookmarks.has(x.id)) return false;
      if (activeDate !== "ALL" && x.date !== activeDate) return false;
      const cat = String(x.category || "").toUpperCase();
      const sec = String(x.sector || "").toUpperCase();
      if (activeSector !== "ALL") {
        const inProfile = Array.isArray(profile.categories) && profile.categories.includes(cat);
        if (sec !== activeSector && !inProfile) return false;
      }
      if (activeCategory !== "ALL" && cat !== activeCategory) return false;
      if (q && !`${x.headline} ${x.summary} ${x.static_fact} ${x.source}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const pibMode = sourceStatus.PIB ? `PIB: ${sourceStatus.PIB}` : "";

    host.innerHTML = `
      <div class="m8-card">
        <div class="m8-head" style="gap:12px;flex-wrap:wrap;">
          <div>
            <h2>Daily GK &amp; Exam Focus</h2>
            ${pibMode ? `<small style="opacity:0.75;">${escapeHtml(pibMode)}</small>` : ""}
          </div>
          <div class="m8-filters" style="flex-wrap:wrap;gap:8px;align-items:center;">
            <input type="search" id="gk-search" class="m8-chip" placeholder="Search RBI, UPI, Act..." value="${escapeHtml(searchQuery)}" style="min-width:170px;padding:6px 10px;" />
            <select id="gk-date-select" class="m8-chip" style="padding:6px 10px;cursor:pointer;">
              <option value="ALL" ${activeDate === "ALL" ? "selected" : ""}>Last ${MAX_DAYS} Days (${availableDates.length}d)</option>
              ${availableDates.map((d) => `<option value="${d}" ${activeDate === d ? "selected" : ""}>${d}</option>`).join("")}
            </select>
            ${sectors.map((s) => `<button type="button" class="m8-chip ${activeSector === s ? "is-active" : ""}" data-sector="${s}">${EXAM_PROFILES[s]?.label || s}</button>`).join("")}
            <select id="gk-category-select" class="m8-chip" style="padding:6px 10px;cursor:pointer;">
              ${CATEGORIES.map((c) => `<option value="${c}" ${activeCategory === c ? "selected" : ""}>${CATEGORY_LABELS[c] || c}</option>`).join("")}
            </select>
            <button type="button" class="m8-chip ${onlyBookmarked ? "is-active" : ""}" id="gk-bm-toggle">Saved (${bookmarks.size})</button>
            <button type="button" class="btn btn-primary" id="gk-quiz-btn">Take GK Quiz (${quiz.length})</button>
          </div>
        </div>
        <div class="gk-grid">
          ${
            filtered.length
              ? filtered.map((row) => {
                  const isSaved = bookmarks.has(row.id);
                  const figHtml = (row.key_figures || []).length
                    ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;">${row.key_figures.map((f) => `<span class="m8-chip" style="font-weight:600;">${escapeHtml(f)}</span>`).join("")}</div>`
                    : "";
                  const sourceLink = row.source_url
                    ? `<a href="${escapeHtml(row.source_url)}" target="_blank" rel="noopener noreferrer" class="m8-chip" style="text-decoration:none;">Source ↗</a>`
                    : "";
                  return `
                    <article class="gk-item">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span class="m8-chip">${row.curated ? "★ CURATED • " : ""}${escapeHtml(CATEGORY_LABELS[row.category] || row.category)} • ${escapeHtml(row.source || "")} • ${escapeHtml(row.date || batchDate)}</span>
                        <div style="display:flex;gap:6px;align-items:center;">
                          ${sourceLink}
                          <button type="button" class="m8-chip" data-bm="${escapeHtml(row.id)}" title="Bookmark">${isSaved ? "★ Saved" : "☆ Save"}</button>
                        </div>
                      </div>
                      <h3>${escapeHtml(row.headline)}</h3>
                      ${figHtml}
                      <p>${escapeHtml(row.summary)}</p>
                      <div class="gk-static-box"><strong>Static Link:</strong> ${escapeHtml(row.static_fact)}</div>
                    </article>
                  `;
                }).join("")
              : `<div class="gk-static-box">Ee filter ki items levu — "ALL" sector leda search clear cheyyi.</div>`
          }
        </div>
      </div>
    `;

    host.querySelector("#gk-search")?.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      draw();
    });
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
    host.querySelector("#gk-bm-toggle")?.addEventListener("click", () => {
      onlyBookmarked = !onlyBookmarked;
      draw();
    });
    host.querySelectorAll("[data-bm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.bm;
        if (bookmarks.has(id)) bookmarks.delete(id);
        else bookmarks.add(id);
        saveBookmarks(bookmarks);
        draw();
      });
    });
    host.querySelector("#gk-quiz-btn")?.addEventListener("click", () => {
      onStartQuiz?.(quiz, batchDate);
    });
  }

  draw();
}