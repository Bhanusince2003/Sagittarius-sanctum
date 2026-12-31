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

export async function renderDailyGk({ manifest, containerId = "route-gk" } = {}) {
  const host = document.getElementById(containerId);
  if (!host) return;

  let items = [...FALLBACK_GK];
  const batches = Array.isArray(manifest?.gk_batches) ? manifest.gk_batches : [];
  if (batches.length) {
    try {
      const loaded = [];
      for (const b of batches.slice(0, 3)) {
        if (!b?.path) continue;
        const res = await fetch(b.path);
        if (!res.ok) continue;
        const json = await res.json();
        const rows = Array.isArray(json) ? json : json.items || [];
        loaded.push(...rows);
      }
      if (loaded.length) items = loaded;
    } catch {}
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
          </div>
        </div>
        <div class="gk-grid">
          ${filtered
            .map(
              (row) => `
                <article class="gk-item">
                  <span class="m8-chip">${row.sector || "GENERAL"} • ${row.date || "Today"}</span>
                  <h3>${row.headline || "Current Affairs Note"}</h3>
                  <p>${row.summary || ""}</p>
                  <div class="gk-static-box"><strong>Static Link:</strong> ${row.static_fact || "Revise core syllabus notes."}</div>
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
  }

  draw();
}
