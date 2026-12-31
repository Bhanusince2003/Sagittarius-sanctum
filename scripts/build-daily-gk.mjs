import fs from "node:fs/promises";
import path from "node:path";

const FEEDS = [
  {
    url: "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3",
    fallbackUrls: [
      "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1",
      "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1"
    ],
    source: "PIB",
    sector: "UPSC",
    defaultCategory: "SCHEMES",
    limit: 5,
    requireEnglish: true
  },
  { url: "https://rbi.org.in/pressreleases_rss.xml", source: "RBI", sector: "BANKING", defaultCategory: "BANKING", limit: 4 },
  { url: "https://feeds.feedburner.com/ndtvprofit-latest", source: "NDTV Profit", sector: "BANKING", defaultCategory: "INVESTMENTS", limit: 2 },
  { url: "https://www.thehindu.com/news/international/feeder/default.rss", source: "TH-Intl", sector: "UPSC", defaultCategory: "INTERNATIONAL", limit: 2 },
  { url: "https://www.thehindu.com/sport/feeder/default.rss", source: "TH-Sport", sector: "SSC", defaultCategory: "SPORTS", limit: 2 }
];

const NOISE_RE = /\b(movie review|box office|k-?dramas?|c-?dramas?|anime|best .* films|top \d+ .* films|films of 202\d|cinema in 202\d|horror-thriller|welcomes 202\d|fireworks|interview|biopic|first look|swiggy|zomato|new year'?s? eve|celebrations live|bankruptcy|chapter 11|horoscope|wedding|pickle|spreadsheets|burger|cake|jumanji|apology for controversial)\b/i;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const CATEGORY_STATIC = {
  BANKING: "RBI Act 1934 & Banking Regulation Act 1949 govern monetary policy, licensing & prudential norms.",
  ECONOMY: "Fiscal policy (Budget, GST, taxes) is managed by GoI; monetary policy is managed by RBI MPC.",
  SCHEMES: "Check nodal ministry, Central Sector vs Centrally Sponsored funding ratio & launch year.",
  INTERNATIONAL: "Track organization HQ, founding year, member count & India's bilateral/multilateral role.",
  INVESTMENTS: "FDI flows via automatic or government route under FEMA 1999 & DPIIT sector caps.",
  APPOINTMENTS: "Note appointing authority, statutory/constitutional tenure & organization headquarters.",
  DEFENCE: "Note partner nation, service branch (Army/Navy/AF/Tri-service) & indigenous platform.",
  SCIENCE_TECH: "Track nodal agency (ISRO/DRDO/MeitY), mission objective & launch vehicle/orbit.",
  ENVIRONMENT: "Link to Ramsar Convention (1971), UNFCCC/COP targets or Wildlife Protection Act, 1972.",
  REPORTS_INDICES: "Note releasing institution, India's rank & key methodology parameters.",
  BOOKS_DAYS: "Link official theme, host agency & observance date.",
  AWARDS: "Note instituting body, category/field & recent Indian recipients.",
  SPORTS: "Track host venue, governing federation, trophy format & major records.",
  CULTURE_FILM: "Focus on National Film Awards, IFFI, UNESCO heritage tags & GI tags."
};

const CATEGORY_RULES = [
  { category: "BANKING", re: /\b(rbi|reserve bank|repo rate|mpc|monetary penalty|co-operative bank|npa|sebi|nabard|irdai|liquidity|laf|wma|sdf)\b/i },
  { category: "ECONOMY", re: /\b(gdp|inflation|cpi|wpi|fiscal deficit|gst|union budget|trade deficit|exports|imports|tariff|nse|bse|stock market holiday|stocks to watch)\b/i },
  { category: "DEFENCE", re: /\b(military exercise|joint exercise|naval exercise|drdo|missile|submarine|fighter jet|defence ministry|defense ministry|indian navy|indian army|air force|security operations|terrorists)\b/i },
  { category: "SCIENCE_TECH", re: /\b(isro|space mission|satellite|quantum|biotech|semiconductor|artificial intelligence|cyber security)\b/i },
  { category: "ENVIRONMENT", re: /\b(ramsar|wetland|climate change|cop\d+|biodiversity|renewable energy|tiger reserve|emission)\b/i },
  { category: "REPORTS_INDICES", re: /\b(index|ranking|survey|economic outlook|ease of doing business|global report)\b/i },
  { category: "BOOKS_DAYS", re: /\b(authored|memoir|world .* day|national .* day|theme of the day)\b/i },
  { category: "APPOINTMENTS", re: /\b(appointed as|takes charge|assumed charge|secretary-general|ceo of|md & ceo|chairman of|governor of|director general|chief justice)\b/i },
  { category: "AWARDS", re: /\b(award|prize|nobel|bharat ratna|padma|gallantry|honour|laureate)\b/i },
  { category: "SPORTS", re: /\b(cricket|football|tennis|badminton|chess|olympic|asian games|world cup|medal|grand prix|fide|icc|bcci|ipl)\b/i },
  { category: "CULTURE_FILM", re: /\b(national film|iffi|unesco|world heritage|gi tag|classical dance|cultural festival)\b/i },
  { category: "INVESTMENTS", re: /\b(fdi|sovereign gold bond|sgb|ipo|bond yield|acquisition|merger|capex|stake sale|funding round)\b/i },
  { category: "INTERNATIONAL", re: /\b(united nations|unsc|summit|bilateral|mou\b|treaty|embassy|g20|brics|asean|quad|foreign ministry|maldives|china|taiwan|iran)\b/i },
  { category: "SCHEMES", re: /\b(scheme|yojana|mission|ministry|cabinet|portal|subsidy|grant|welfare)\b/i }
];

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

function classifyCategory(text, fallbackCategory) {
  for (const rule of CATEGORY_RULES) {
    if (rule.re.test(text)) return rule.category;
  }
  return fallbackCategory || "SCHEMES";
}

function normalizeSector(category, defaultSector) {
  if (["BANKING", "INVESTMENTS", "ECONOMY"].includes(category)) return "BANKING";
  if (["SCHEMES", "INTERNATIONAL", "DEFENCE", "ENVIRONMENT", "SCIENCE_TECH"].includes(category)) return "UPSC";
  if (["SPORTS", "AWARDS", "BOOKS_DAYS", "CULTURE_FILM", "APPOINTMENTS"].includes(category)) return "SSC";
  return defaultSector || "UPSC";
}

function pickStaticFact(category, text) {
  const t = text.toLowerCase();
  if (t.includes("sovereign gold bond") || t.includes("sgb")) {
    return "SGB tenure is 8 years with early exit option from the 5th year; issued by RBI on behalf of GoI.";
  }
  if (t.includes("ways and means") || t.includes("wma") || t.includes("sdf")) {
    return "WMA & SDF are temporary liquidity facilities for States under Section 17(5) of the RBI Act, 1934.";
  }
  if (t.includes("international investment position") || t.includes("invisibles") || t.includes("bpm6")) {
    return "BoP & IIP follow IMF BPM6 standards; invisibles cover services, primary income & transfers.";
  }
  if (t.includes("monetary penalty") || t.includes("co-operative bank")) {
    return "RBI imposes penalties for regulatory non-compliance under Banking Regulation Act, 1949 provisions.";
  }
  if (t.includes("secretary-general") || t.includes("antónio guterres") || t.includes("unsc")) {
    return "UN Secretary-General is appointed by UNGA on UNSC recommendation for a 5-year renewable term; HQ: New York.";
  }
  if (t.includes("trai") || t.includes("telecom")) {
    return "TRAI was established under the TRAI Act, 1997 to regulate telecom services and tariffs in India.";
  }
  if (t.includes("lending and deposit rates") || t.includes("scheduled commercial banks")) {
    return "SCBs are listed under the Second Schedule of the RBI Act, 1934 and follow MCLR/EBLR transmission norms.";
  }
  return CATEGORY_STATIC[category] || CATEGORY_STATIC.SCHEMES;
}

function examsFor(sector, category) {
  if (sector === "BANKING" || ["BANKING", "INVESTMENTS", "ECONOMY"].includes(category)) {
    return ["RBI", "NABARD", "SIDBI", "EXIM", "IBPS_PO", "SBI_PO"];
  }
  if (sector === "UPSC" || ["SCHEMES", "INTERNATIONAL", "DEFENCE", "ENVIRONMENT"].includes(category)) {
    return ["UPSC_PRELIMS", "SSC_CGL", "NABARD"];
  }
  return ["SSC_CGL", "SSC_CHSL", "RRB_PO"];
}

function hashCode(str = "") {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return h;
}

async function fetchWithRetry(url, source, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(15000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept": "application/rss+xml, application/xml, text/xml, */*"
        }
      });
      if (res.ok) return await res.text();
      console.warn(`[warn] ${source} HTTP ${res.status} (attempt ${attempt + 1})`);
    } catch (err) {
      console.warn(`[warn] ${source} ${err?.cause?.code || err?.message || "fetch failed"} (attempt ${attempt + 1})`);
    }
  }
  return "";
}

async function fetchRbiPressReleases(limit = 4, today = new Date().toISOString().slice(0, 10)) {
  const urls = [
    "https://m.rbi.org.in/Scripts/BS_PressreleaseDisplay.aspx",
    "https://www.rbi.org.in/Scripts/BS_PressreleaseDisplay.aspx"
  ];
  for (const url of urls) {
    const html = await fetchWithRetry(url, "RBI-HTML", 1);
    if (!html) continue;

    const matches = [...html.matchAll(/<a[^>]*href="([^"]*BS_PressReleaseDisplay\.aspx\?prid=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)];
    const items = [];
    const seen = new Set();

    for (const m of matches) {
      const headline = decodeXmlEntities(m[2]);
      if (!headline || headline.length < 15 || NOISE_RE.test(headline) || DEVANAGARI_RE.test(headline)) continue;
      const key = headline.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const prUrl = new URL(m[1].replace(/&amp;/g, "&"), url).toString();
      const category = classifyCategory(headline, "BANKING");
      const sector = normalizeSector(category, "BANKING");
      items.push({
        id: `gk-rbi-${items.length + 1}-${Math.abs(hashCode(prUrl)).toString(36)}`,
        date: today,
        pubDate: new Date().toISOString(),
        source: "RBI",
        sector,
        category,
        exams: examsFor(sector, category),
        headline,
        summary: "RBI press release synced from official bulletin.",
        static_fact: pickStaticFact(category, headline),
        source_url: prUrl
      });
      if (items.length >= limit) break;
    }

    if (items.length) return items;
  }
  return [];
}

async function fetchPibFallback(limit = 5, today = new Date().toISOString().slice(0, 10)) {
  const urls = [
    "https://www.pib.gov.in/allRel.aspx",
    "https://pib.gov.in/allRel.aspx"
  ];
  for (const url of urls) {
    const html = await fetchWithRetry(url, "PIB-HTML", 1);
    if (!html) continue;

    const matches = [...html.matchAll(/<a[^>]*href="([^"]*PressReleasePage\.aspx\?PRID=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)];
    const items = [];
    const seen = new Set();

    for (const m of matches) {
      const headline = decodeXmlEntities(m[2]);
      if (!headline || headline.length < 18 || NOISE_RE.test(headline) || DEVANAGARI_RE.test(headline)) continue;
      const key = headline.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const prUrl = new URL(m[1].replace(/&amp;/g, "&"), url).toString();
      const category = classifyCategory(headline, "SCHEMES");
      const sector = normalizeSector(category, "UPSC");
      items.push({
        id: `gk-pib-${items.length + 1}-${Math.abs(hashCode(prUrl)).toString(36)}`,
        date: today,
        pubDate: new Date().toISOString(),
        source: "PIB",
        sector,
        category,
        exams: examsFor(sector, category),
        headline,
        summary: "PIB press release synced from official bulletin.",
        static_fact: pickStaticFact(category, headline),
        source_url: prUrl
      });
      if (items.length >= limit) break;
    }

    if (items.length) return items;
  }
  return [];
}

function parseItems(xml, feed, today) {
  const matches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
  const parsed = [];

  for (let idx = 0; idx < matches.length && parsed.length < (feed.limit || 3); idx += 1) {
    const block = matches[idx][1];
    const rawTitle = decodeXmlEntities(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "");
    const rawDesc = decodeXmlEntities(block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "");
    const headline = rawTitle || rawDesc.slice(0, 110);
    if (!headline) continue;

    const combined = `${headline} ${rawDesc}`;
    if (NOISE_RE.test(combined)) continue;
    if (feed.requireEnglish && DEVANAGARI_RE.test(headline)) continue;

    const link = decodeXmlEntities(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "");
    const pubDate = decodeXmlEntities(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || new Date().toISOString());
    const category = classifyCategory(combined, feed.defaultCategory);
    const sector = normalizeSector(category, feed.sector);
    const staticFact = pickStaticFact(category, combined);

    parsed.push({
      id: `gk-${category.toLowerCase()}-${parsed.length + 1}-${Math.abs(hashCode(link || headline)).toString(36)}`,
      date: today,
      pubDate,
      source: feed.source || feed.sector,
      sector,
      category,
      exams: examsFor(sector, category),
      headline,
      summary: rawDesc ? rawDesc.slice(0, 220) : `${category} update synced from live feed.`,
      static_fact: staticFact,
      source_url: link
    });
  }

  return parsed;
}

function buildQuizDistractors(correctFact) {
  const pool = [
    "SEBI Act, 1992 governs monetary policy rate decisions and CRR limits.",
    "Finance Commission is a statutory body constituted under Article 356.",
    "Repo rate is fixed independently by commercial bank boards every quarter.",
    "WMA & SDF are equity-linked instruments issued by NABARD under Basel III.",
    "UN Secretary-General is elected directly by G20 Finance Ministers for 2 years."
  ].filter((d) => d !== correctFact);

  return pool.slice(0, 3);
}

async function loadPreviousItems(outDir) {
  try {
    const prev = JSON.parse(await fs.readFile(path.join(outDir, "latest.json"), "utf8"));
    return Array.isArray(prev?.items) ? prev.items : [];
  } catch {
    return [];
  }
}

async function run() {
  const today = new Date().toISOString().slice(0, 10);
  const outDir = path.resolve("data/gk");
  const prevItems = await loadPreviousItems(outDir);
  const rawItems = [];

  for (const feed of FEEDS) {
    const urls = [feed.url, ...(feed.fallbackUrls || [])];
    let items = [];

    for (const candidateUrl of urls) {
      const xml = await fetchWithRetry(candidateUrl, feed.source, 1);
      if (!xml) continue;
      items = parseItems(xml, feed, today);
      if (items.length) break;
    }

    if (!items.length && feed.source === "RBI") {
      items = await fetchRbiPressReleases(feed.limit || 4, today);
      if (items.length) {
        console.log(`[ok] RBI (HTML fallback): ${items.length} items`);
        rawItems.push(...items);
        continue;
      }
    }

    if (!items.length && feed.source === "PIB") {
      items = await fetchPibFallback(feed.limit || 5, today);
      if (items.length) {
        console.log(`[ok] PIB (HTML fallback): ${items.length} items`);
        rawItems.push(...items);
        continue;
      }
    }

    if (!items.length) {
      console.log(`[skip] ${feed.source}`);
      if (feed.source === "RBI" || feed.source === "PIB") {
        const cached = prevItems
          .filter((it) => it.source === feed.source && (!feed.requireEnglish || !DEVANAGARI_RE.test(it.headline || "")))
          .slice(0, feed.limit);
        if (cached.length) {
          console.log(`[cache] ${feed.source}: ${cached.length} English items retained`);
          rawItems.push(...cached);
        }
      }
      continue;
    }

    console.log(`[ok] ${feed.source}: ${items.length} items`);
    rawItems.push(...items);
  }

  const seen = new Set();
  const all = [];
  for (const item of rawItems) {
    const key = `${item.source || ""}::${(item.source_url || item.headline).toLowerCase().replace(/\W+/g, "").slice(0, 90)}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    all.push(item);
  }

  const quiz = all.slice(0, Math.min(10, all.length)).map((item, i) => {
    const options = buildQuizDistractors(item.static_fact);
    const answer = i % 4;
    options.splice(answer, 0, item.static_fact);
    return {
      id: `gk-q-${today}-${i + 1}`,
      pack_id: `gk_${today}`,
      section: "general_awareness",
      topic: `${item.category} • ${item.sector}`,
      question: `Based on today's ${item.category} brief ("${item.headline.slice(0, 85)}"), which static anchor applies?`,
      options,
      answer,
      explanation: item.static_fact,
      target_sec: 45
    };
  });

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
