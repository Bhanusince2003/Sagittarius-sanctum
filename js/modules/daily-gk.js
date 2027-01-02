const MAX_DAYS = 15;
const TODAY_STR = new Date().toISOString().slice(0, 10);
const BOOKMARK_KEY = "gk_bookmarks_v3";

const EXAM_PROFILES = {
  ALL: { label: "ALL", categories: null },
  BANKING: {
    label: "BANK EXAM",
    categories: ["BANKING", "ECONOMY", "INVESTMENTS", "APPOINTMENTS"]
  },
  SSC: {
    label: "SSC",
    categories: ["APPOINTMENTS", "AWARDS", "SPORTS", "BOOKS_DAYS", "CULTURE_FILM"]
  },
  UPSC: {
    label: "UPSC / PCS",
    categories: ["SCHEMES", "INTERNATIONAL", "ENVIRONMENT", "SCIENCE_TECH", "DEFENCE", "APPOINTMENTS"]
  }
};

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
  BOOKS_DAYS: "Important Days",
  AWARDS: "Awards & Honours",
  SPORTS: "Sports",
  CULTURE_FILM: "Culture & Heritage"
};

function decodeEntities(text = "") {
  return String(text)
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#8217;|&rsquo;|&#8216;|&lsquo;/gi, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#8211;|&ndash;/gi, "–")
    .replace(/&#8212;|&mdash;/gi, "—")
    .replace(/&#8377;/gi, "₹")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/<[^>]*>/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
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
  try { return new Set(JSON.parse(localStorage.getItem(BOOKMARK_KEY) || "[]")); }
  catch { return new Set(); }
}

function saveBookmarks(set) {
  try { localStorage.setItem(BOOKMARK_KEY, JSON.stringify([...set])); }
  catch {}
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

  const paths = rollingBatches.length ? rollingBatches.map((b) => b.path) : [manifest?.gk_latest].filter(Boolean);

  if (paths.length) {
    try {
      const loaded = [];
      const seen = new Set();
      for (const p of paths) {
        if (seen.has(p)) continue;
        seen.add(p);
        const res = await fetch(p);
        if (!res.ok) continue;
        const json = await res.json();
        if (!Object.keys(sourceStatus).length && json.source_status) sourceStatus = json.source_status;
        if (!quiz.length && json.date) batchDate = json.date;
        if (Array.isArray(json.items)) loaded.push(...json.items.map((it) => ({ ...it, date: it.date || json.date || batchDate })));
        if (!quiz.length && Array.isArray(json.quiz)) quiz = json.quiz;
      }
      loaded.sort((a, b) => (b.relevance_score || 0) - (a.relevance_score || 0));
      items = loaded;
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
    const profile = EXAM_PROFILES[activeSector] || EXAM_PROFILES.ALL;
    const q = searchQuery.trim().toLowerCase();

    const filtered = items.filter((x) => {
      if (onlyBookmarked && !bookmarks.has(x.id)) return false;
      if (activeDate !== "ALL" && x.date !== activeDate) return false;
      const cat = String(x.category || "").toUpperCase();
      const sec = String(x.sector || "").toUpperCase();
      if (activeSector !== "ALL") {
        const okCat = Array.isArray(profile.categories) && profile.categories.includes(cat);
        if (sec !== activeSector && !okCat) return false;
      }
      if (activeCategory !== "ALL" && cat !== activeCategory) return false;
      if (q && !`${x.headline} ${x.summary} ${x.static_fact} ${x.source}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const statusLine = Object.entries(sourceStatus).map(([k, v]) => `${k}:${v}`).join(" • ");

    host.innerHTML = `
      <div class="m8-card">
        <div class="m8-head" style="gap:12px;flex-wrap:wrap;">
          <div>
            <h2>Daily GK &amp; Topic-Linked Static</h2>
            ${statusLine ? `<small style="opacity:0.75;">${escapeHtml(statusLine)}</small>` : ""}
          </div>
          <div class="m8-filters" style="flex-wrap:wrap;gap:8px;align-items:center;">
            <input type="search" id="gk-search" class="m8-chip" placeholder="Search RBI, IIP, SEBI..." value="${escapeHtml(searchQuery)}" style="min-width:170px;padding:6px 10px;" />
            <select id="gk-date-select" class="m8-chip" style="padding:6px 10px;cursor:pointer;">
              <option value="ALL" ${activeDate === "ALL" ? "selected" : ""}>Last ${MAX_DAYS} Days (${availableDates.length}d)</option>
              ${availableDates.map((d) => `<option value="${d}" ${activeDate === d ? "selected" : ""}>${d}</option>`).join("")}
            </select>
            ${Object.keys(EXAM_PROFILES).map((s) => `<button type="button" class="m8-chip ${activeSector === s ? "is-active" : ""}" data-sector="${s}">${EXAM_PROFILES[s].label}</button>`).join("")}
            <select id="gk-category-select" class="m8-chip" style="padding:6px 10px;cursor:pointer;">
              ${Object.keys(CATEGORY_LABELS).map((c) => `<option value="${c}" ${activeCategory === c ? "selected" : ""}>${CATEGORY_LABELS[c]}</option>`).join("")}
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
                  const figs = Array.isArray(row.key_figures) ? row.key_figures : [];
                  return `
                    <article class="gk-item" style="overflow:hidden;word-break:break-word;">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:nowrap;">
                        <span class="m8-chip" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(CATEGORY_LABELS[row.category] || row.category)} • ${escapeHtml(row.source || "")}</span>
                        <div style="display:flex;gap:4px;flex-shrink:0;">
                          ${row.source_url ? `<a href="${escapeHtml(row.source_url)}" target="_blank" rel="noopener noreferrer" class="m8-chip" style="text-decoration:none;">Source ↗</a>` : ""}
                          <button type="button" class="m8-chip" data-bm="${escapeHtml(row.id)}">${isSaved ? "★" : "☆"}</button>
                        </div>
                      </div>
                      <h3>${escapeHtml(decodeEntities(row.headline || ""))}</h3>
                      ${figs.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;">${figs.map((f) => `<span class="m8-chip" style="font-weight:600;">${escapeHtml(f)}</span>`).join("")}</div>` : ""}
                      <p style="overflow-wrap:anywhere;">${escapeHtml(decodeEntities(row.summary || ""))}</p>
                      <div class="gk-static-box"><strong>Topic Static:</strong> ${escapeHtml(decodeEntities(row.static_fact || ""))}</div>
                    </article>
                  `;
                }).join("")
              : `<div class="gk-static-box">Ee filter ki items levu — "ALL" sector leda search clear cheyyi.</div>`
          }
        </div>
      </div>
    `;

    host.querySelector("#gk-search")?.addEventListener("input", (e) => { searchQuery = e.target.value; draw(); });
    host.querySelector("#gk-date-select")?.addEventListener("change", (e) => { activeDate = e.target.value; draw(); });
    host.querySelectorAll("[data-sector]").forEach((b) => b.addEventListener("click", () => { activeSector = b.dataset.sector; draw(); }));
    host.querySelector("#gk-category-select")?.addEventListener("change", (e) => { activeCategory = e.target.value; draw(); });
    host.querySelector("#gk-bm-toggle")?.addEventListener("click", () => { onlyBookmarked = !onlyBookmarked; draw(); });
    host.querySelectorAll("[data-bm]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.bm;
      bookmarks.has(id) ? bookmarks.delete(id) : bookmarks.add(id);
      saveBookmarks(bookmarks);
      draw();
    }));
    host.querySelector("#gk-quiz-btn")?.addEventListener("click", () => onStartQuiz?.(quiz, batchDate));
  }

  draw();
}