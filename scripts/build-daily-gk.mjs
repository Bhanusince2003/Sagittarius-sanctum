import fs from "node:fs/promises";
import path from "node:path";

const FEEDS = [
  { url: "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3", sector: "UPSC" },
  { url: "https://rbi.org.in/pressreleases_rss.xml", sector: "BANKING" }
];

const STATIC_HINTS = {
  BANKING: "RBI Act 1934, MPC 6 members, LAF corridor & priority sector norms.",
  SSC: "Constitutional articles, committees, budget procedures & core polity.",
  UPSC: "Institutional framework, federalism, ecology & economic trade-offs."
};

function decodeXmlEntities(xml = "") {
  return xml
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&#8377;/gi, "₹")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickStaticFact(sector, text) {
  const t = text.toLowerCase();
  if (t.includes("sovereign gold bond") || t.includes("sgb")) {
    return "SGB tenure is 8 years with exit option from 5th year; issued by RBI on behalf of GoI.";
  }
  if (t.includes("ways and means") || t.includes("wma") || t.includes("sdf")) {
    return "WMA & SDF are temporary liquidity facilities under Section 17(5) of the RBI Act, 1934.";
  }
  if (t.includes("international investment position") || t.includes("invisibles") || t.includes("bpm6")) {
    return "BoP & IIP follow IMF BPM6 standards; invisibles cover services, income & transfers.";
  }
  if (t.includes("monetary penalty") || t.includes("co-operative bank")) {
    return "RBI enforces prudential/KYC norms via Banking Regulation Act, 1949 provisions.";
  }
  if (t.includes("uidai") || t.includes("mobile app") || t.includes("digital identity")) {
    return "Statutory digital identity authority framework under the Aadhaar Act, 2016 (policy & governance focus).";
  }
  if (t.includes("trai") || t.includes("telecom") || t.includes("network")) {
    return "TRAI was established under the TRAI Act, 1997 to regulate telecom services & tariffs.";
  }
  return STATIC_HINTS[sector] || STATIC_HINTS.UPSC;
}

function parseItems(xml, sector) {
  const matches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 6);
  return matches.map((m, idx) => {
    const block = m[1];
    const rawTitle = decodeXmlEntities(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "");
    const rawDesc = decodeXmlEntities(block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "");
    const headline = rawTitle || rawDesc.slice(0, 110) || `${sector} Update ${idx + 1}`;
    const link = decodeXmlEntities(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "");
    const pubDate = decodeXmlEntities(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || new Date().toISOString());
    const staticFact = pickStaticFact(sector, `${headline} ${rawDesc}`);

    return {
      id: `gk-${sector.toLowerCase()}-${idx + 1}`,
      date: new Date().toISOString().slice(0, 10),
      pubDate,
      sector,
      exams: sector === "BANKING" ? ["RBI", "NABARD", "SIDBI", "EXIM", "IBPS_PO", "SBI_PO"] : ["UPSC_PRELIMS", "SSC_CGL"],
      headline,
      summary: rawDesc ? rawDesc.slice(0, 220) : `${sector} brief synced from live feed.`,
      static_fact: staticFact,
      source_url: link
    };
  });
}

async function run() {
  const today = new Date().toISOString().slice(0, 10);
  const all = [];

  for (const feed of FEEDS) {
    try {
      const res = await fetch(feed.url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const xml = await res.text();
      all.push(...parseItems(xml, feed.sector));
    } catch {}
  }

  const distractors = [
    "SEBI Act 1992 governs only commodity futures clearing",
    "Finance Commission is a statutory body under Article 356",
    "Repo rate is fixed solely by commercial bank boards"
  ];

  const quiz = all.slice(0, 8).map((item, i) => {
    const options = [...distractors];
    const answer = i % 4;
    options.splice(answer, 0, item.static_fact);

    return {
      id: `gk-q-${today}-${i + 1}`,
      pack_id: `gk_${today}`,
      section: "general_awareness",
      topic: `${item.sector} Current + Static`,
      question: `Based on today's ${item.sector} brief ("${item.headline.slice(0, 85)}"), which static anchor applies?`,
      options,
      answer,
      explanation: item.static_fact,
      target_sec: 45
    };
  });

  const outDir = path.resolve("data/gk");
  await fs.mkdir(outDir, { recursive: true });
  const payload = { date: today, items: all, quiz };

  await fs.writeFile(path.join(outDir, `${today}.json`), JSON.stringify(payload, null, 2));
  await fs.writeFile(path.join(outDir, "latest.json"), JSON.stringify(payload, null, 2));

  const manifestPath = path.resolve("manifest.json");
  let manifest = { question_packs: [], gk_batches: [] };
  try {
    manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  } catch {}

  manifest.gk_batches = Array.isArray(manifest.gk_batches) ? manifest.gk_batches : [];
  const entry = { id: `gk-${today}`, date: today, path: `data/gk/${today}.json` };
  if (!manifest.gk_batches.some((b) => b.date === today)) {
    manifest.gk_batches.unshift(entry);
  }
  manifest.gk_latest = "data/gk/latest.json";
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
}

run();
