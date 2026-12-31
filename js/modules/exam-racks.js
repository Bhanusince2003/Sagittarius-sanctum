import { dbStore } from "../core/storage.js";

const EXAM_CATALOG = {
  RRB_PO: { label: "RRB PO", group: "Banking", defaultMinutes: 45, defaultCount: 40 },
  RRB_CLERK: { label: "RRB Clerk", group: "Banking", defaultMinutes: 45, defaultCount: 40 },
  IBPS_PO: { label: "IBPS PO", group: "Banking", defaultMinutes: 60, defaultCount: 40 },
  SBI_PO: { label: "SBI PO", group: "Banking", defaultMinutes: 60, defaultCount: 40 },
  RBI: { label: "RBI Grade B", group: "Regulatory", defaultMinutes: 45, defaultCount: 35 },
  NABARD: { label: "NABARD", group: "Regulatory", defaultMinutes: 45, defaultCount: 35 },
  SEBI: { label: "SEBI", group: "Regulatory", defaultMinutes: 40, defaultCount: 35 },
  SIDBI: { label: "SIDBI", group: "Regulatory", defaultMinutes: 40, defaultCount: 30 },
  EXIM: { label: "EXIM Bank", group: "Regulatory", defaultMinutes: 40, defaultCount: 30 },
  IRDAI: { label: "IRDAI", group: "Insurance", defaultMinutes: 40, defaultCount: 30 },
  LIC_AAO: { label: "LIC AAO", group: "Insurance", defaultMinutes: 45, defaultCount: 35 },
  SSC_CGL: { label: "SSC CGL", group: "SSC", defaultMinutes: 60, defaultCount: 50 },
  SSC_CHSL: { label: "SSC CHSL", group: "SSC", defaultMinutes: 60, defaultCount: 50 },
  SSC_CPO: { label: "SSC CPO", group: "SSC", defaultMinutes: 60, defaultCount: 50 },
  SSC_AAO: { label: "SSC AAO", group: "SSC", defaultMinutes: 60, defaultCount: 50 },
  UPSC_PRELIMS: { label: "UPSC Prelims", group: "UPSC", defaultMinutes: 60, defaultCount: 40 }
};

const PALETTE = [
  ["#2f3e6e", "#1e2849"],
  ["#b85c38", "#7f3b21"],
  ["#3d725b", "#264b3b"],
  ["#6c3450", "#461f33"],
  ["#2a6e78", "#1a484f"],
  ["#5c3d2e", "#382319"],
  ["#425a73", "#293949"]
];

function makeShelf(items) {
  return items.map(([section, label], i) => {
    const [top, bot] = PALETTE[i % PALETTE.length];
    const h = 164 + ((i * 9) % 28);
    return { section, label, top, bot, h };
  });
}

const EXAM_SHELVES = {
  RRB_PO: makeShelf([
    ["reasoning", "Reasoning"],
    ["quant", "Quant"],
    ["english", "English"],
    ["general_awareness", "GA & Banking"],
    ["computer", "Computer"]
  ]),
  RRB_CLERK: makeShelf([
    ["reasoning", "Reasoning"],
    ["quant", "Quant"],
    ["english", "English"],
    ["general_awareness", "GA & Banking"],
    ["computer", "Computer"]
  ]),
  IBPS_PO: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA & Banking"],
    ["english", "Descriptive"]
  ]),
  SBI_PO: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA & Banking"],
    ["english", "Descriptive"]
  ]),
  RBI: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA"],
    ["general_awareness", "P2 ESI"],
    ["general_awareness", "P2 Fin & Mgmt"],
    ["english", "Descriptive"]
  ]),
  NABARD: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["computer", "Computer"],
    ["general_awareness", "GA"],
    ["general_awareness", "ARD & ESI"],
    ["english", "Descriptive"]
  ]),
  SEBI: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA"],
    ["general_awareness", "Com/Fin/Law/Eco"],
    ["english", "P2 Descriptive"]
  ]),
  SIDBI: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["computer", "Computer"],
    ["general_awareness", "GA"],
    ["general_awareness", "MSME & Fin"],
    ["english", "Descriptive"]
  ]),
  EXIM: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA"],
    ["general_awareness", "Trade & Forex"],
    ["english", "Descriptive"]
  ]),
  IRDAI: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA"],
    ["general_awareness", "Insurance & Eco"],
    ["english", "Descriptive"]
  ]),
  LIC_AAO: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA & CA"],
    ["general_awareness", "Ins & Fin Mkt"],
    ["english", "Descriptive"]
  ]),
  SSC_CGL: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA"],
    ["computer", "Computer & DEST"]
  ]),
  SSC_CHSL: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA"],
    ["computer", "Computer & Skill"]
  ]),
  SSC_CPO: makeShelf([
    ["reasoning", "Reasoning"],
    ["general_awareness", "GK & GA"],
    ["quant", "Quant"],
    ["english", "P1 English"],
    ["comprehension", "P2 Comp"],
    ["general_awareness", "PET / PST"]
  ]),
  SSC_AAO: makeShelf([
    ["quant", "Quant"],
    ["reasoning", "Reasoning"],
    ["english", "English"],
    ["general_awareness", "GA"],
    ["computer", "Computer"],
    ["quant", "P2 Fin & Accts"]
  ]),
  UPSC_PRELIMS: makeShelf([
    ["general_awareness", "History"],
    ["general_awareness", "Polity"],
    ["general_awareness", "Economy"],
    ["general_awareness", "Geography"],
    ["general_awareness", "Env & Sci-Tech"],
    ["general_awareness", "Current Affairs"],
    ["comprehension", "CSAT Comp"],
    ["quant", "CSAT Quant"],
    ["reasoning", "CSAT Logic"]
  ])
};

export function getExamMeta(examCode) {
  return EXAM_CATALOG[examCode] || EXAM_CATALOG.RRB_PO;
}

export async function renderExamBookshelf({
  examCode,
  manifest,
  onSelectBook,
  containers = ["slot-bookshelf-preview", "route-bookshelf"]
}) {
  const meta = getExamMeta(examCode);
  const packs = Array.isArray(manifest?.question_packs) ? manifest.question_packs : [];
  const countsBySection = await dbStore.getQuestionCountsBySection().catch(() => ({}));
  const shelfItems = EXAM_SHELVES[examCode] || EXAM_SHELVES.RRB_PO;

  const books = shelfItems.map((b, idx) => {
    const matchedPack =
      packs.find((p) => p.section === b.section && Array.isArray(p.exams) && p.exams.includes(examCode)) ||
      packs.find((p) => p.section === b.section) ||
      null;
    const dbCount = countsBySection[b.section] || 0;
    return {
      ...b,
      slotKey: `${examCode}-${b.section}-${idx}`,
      pack: matchedPack,
      count: dbCount,
      minutes: matchedPack?.default_minutes || meta.defaultMinutes,
      targetCount: matchedPack?.default_count || meta.defaultCount
    };
  });

  for (const containerId of containers) {
    const host = document.getElementById(containerId);
    if (!host) continue;

    const spinesHtml = books
      .map(
        (b, idx) => `
          <button
            type="button"
            class="book-spine"
            data-slot="${b.slotKey}"
            data-section="${b.section}"
            data-pack-id="${b.pack?.id || ""}"
            style="--spine-h:${b.h}px; --book-top:${b.top}; --book-bot:${b.bot}; animation-delay:${idx * 45}ms;"
            title="${b.label} (${b.count} stored • ${b.minutes}m)"
          >
            <span class="book-spine-band"></span>
            <span class="book-spine-title">${b.label}</span>
            <span class="book-spine-tag">${b.count}Q</span>
          </button>
        `
      )
      .join("");

    host.innerHTML = `
      <div class="shelf-card">
        <div class="shelf-head">
          <h2>${meta.label} Bookshelf</h2>
          <span class="shelf-meta">${meta.group} • ${books.length} Volumes • Default ${meta.defaultCount}Q / ${meta.defaultMinutes}m</span>
        </div>
        <div class="shelf-stage">
          <div class="shelf-spines">${spinesHtml}</div>
          <div class="wood-plank"></div>
        </div>
        <div class="shelf-pack-meta">
          <span class="shelf-chip">Click any spine to open 3D book (Module 6)</span>
          <span class="shelf-chip">Packs registered: ${packs.length}</span>
        </div>
      </div>
    `;

    host.querySelectorAll(".book-spine").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = books.find((x) => x.slotKey === btn.dataset.slot);
        if (typeof onSelectBook === "function") {
          onSelectBook({ examCode, section: chosen?.section, packId: chosen?.pack?.id || "", book: chosen });
        }
      });
    });
  }
}
