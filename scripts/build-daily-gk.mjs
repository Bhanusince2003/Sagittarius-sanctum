import fs from "node:fs/promises";
import path from "node:path";

const MAX_DAYS = 15;

const FEEDS = [
  {
    url: "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3",
    fallbackUrls: [
      "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1",
      "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1",
      "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=2",
      "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=4",
      "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=5"
    ],
    source: "PIB",
    sector: "UPSC",
    defaultCategory: "SCHEMES",
    limit: 6,
    requireEnglish: true
  },
  {
    url: "https://rbi.org.in/pressreleases_rss.xml",
    fallbackUrls: [
      "https://www.rbi.org.in/pressreleases_rss.xml",
      "https://m.rbi.org.in/pressreleases_rss.xml"
    ],
    source: "RBI",
    sector: "BANKING",
    defaultCategory: "BANKING",
    limit: 5
  },
  {
    url: "https://www.thehindu.com/news/national/feeder/default.rss",
    source: "TH-National",
    sector: "UPSC",
    defaultCategory: "SCHEMES",
    limit: 4
  },
  {
    url: "https://www.thehindu.com/business/feeder/default.rss",
    source: "TH-Business",
    sector: "BANKING",
    defaultCategory: "ECONOMY",
    limit: 3
  },
  {
    url: "https://feeds.feedburner.com/ndtvprofit-latest",
    source: "NDTV Profit",
    sector: "BANKING",
    defaultCategory: "ECONOMY",
    limit: 2
  },
  {
    url: "https://www.thehindu.com/news/international/feeder/default.rss",
    source: "TH-Intl",
    sector: "UPSC",
    defaultCategory: "INTERNATIONAL",
    limit: 2
  },
  {
    url: "https://www.thehindu.com/sport/feeder/default.rss",
    source: "TH-Sport",
    sector: "SSC",
    defaultCategory: "SPORTS",
    limit: 2
  }
];

const NOISE_RE = /\b(movie review|box office|k-?dramas?|c-?dramas?|anime|best .* films|top \d+ .* films|films of 202\d|cinema in 202\d|horror-thriller|welcomes 202\d|fireworks|interview|biopic|first look|swiggy|zomato|new year'?s? eve|celebrations live|bankruptcy|chapter 11|horoscope|wedding|pickle|spreadsheets|burger|cake|jumanji|apology for controversial|december quarter business|q[1-4]\s*(results|profit|business)|advances rise|hints at .* retirement|earthquake strikes|on brink of .* milestones|runs away from|reaches agreement with|academy's player|drama remain|stocks to watch|market holiday today|are bse and nse closed|unfortunate end to)\b/i;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const CATEGORY_STATIC = {
  BANKING: "RBI was established on April 1, 1935 under the RBI Act, 1934 (HQ: Mumbai); Banking Regulation Act is from 1949.",
  ECONOMY: "Fiscal policy (Budget, GST, taxes) rests with the Government of India; monetary policy is guided by RBI.",
  SCHEMES: "Key exam checks for government schemes/ministries: nodal ministry, launch year, eligibility & funding pattern.",
  INTERNATIONAL: "Track UN organs, multilateral groupings (G20, BRICS, QUAD, ASEAN), headquarters & India's membership status.",
  INVESTMENTS: "Cross-border capital flows & FEMA 1999 govern foreign exchange, FPI/FDI routes & external borrowings.",
  APPOINTMENTS: "Key exam checks: appointee name, post/body, statutory/constitutional authority & headquarters.",
  DEFENCE: "Track service wing (Army, Navy, Air Force, Coast Guard), indigenous platforms & bilateral/multilateral exercises.",
  SCIENCE_TECH: "Track nodal bodies (ISRO, DRDO, MeitY, DST), core technology domain & national missions.",
  ENVIRONMENT: "Key frameworks: Ramsar Convention (1971), Wildlife (Protection) Act, 1972, Project Tiger (1973) & UNFCCC.",
  REPORTS_INDICES: "Check issuing agency/institution, coverage period, methodology & India's position/key takeaway.",
  BOOKS_DAYS: "Note exact observance date, theme & host/UN/national body.",
  AWARDS: "Note award name, conferring body/country, field & winner.",
  SPORTS: "Track governing federation (ICC, FIDE, IOA, BWF, FIFA), host venue, format & major records.",
  CULTURE_FILM: "Focus on dynasty/patronage, architecture/art form, state/location, GI tags & UNESCO heritage status."
};

const CATEGORY_RULES = [
  { category: "BANKING", re: /\b(rbi|reserve bank|repo rate|mpc|monetary penalty|co-operative bank|npa|sebi|nabard|irdai|liquidity|laf|wma|sdf|fcnr|ecb|ofcb)\b/i },
  { category: "APPOINTMENTS", re: /\b(appoints?|appointed as|takes charge|assumed charge|secretary-general|ceo of|md & ceo|chairman of|governor of|director general|chief justice|executive director)\b/i },
  { category: "CULTURE_FILM", re: /\b(sun temple|temple|national film|iffi|unesco|world heritage|gi tag|classical dance|cultural festival|vedic|surya namaskar|monument)\b/i },
  { category: "SPORTS", re: /\b(cricket|football|tennis|badminton|chess|olympic|asian games|world cup|medal|grand prix|fide|icc|bcci|ipl|boxing federation|golf union|sports ministry|ioa)\b/i },
  { category: "DEFENCE", re: /\b(military exercise|joint exercise|naval exercise|drdo|missile|submarine|fighter jet|defence ministry|defense ministry|indian navy|indian army|air force|coast guard|security operations)\b/i },
  { category: "SCIENCE_TECH", re: /\b(isro|space mission|satellite|quantum|biotech|semiconductor|artificial intelligence|cyber security)\b/i },
  { category: "ENVIRONMENT", re: /\b(ramsar|wetland|climate change|cop\d+|biodiversity|renewable energy|tiger reserve|emission|national park)\b/i },
  { category: "ECONOMY", re: /\b(gdp|inflation|cpi|wpi|fiscal deficit|gst|union budget|trade deficit|exports|imports|tariff|nse|bse|international investment position|iip)\b/i },
  { category: "REPORTS_INDICES", re: /\b(index|ranking|survey|economic outlook|ease of doing business|global report)\b/i },
  { category: "BOOKS_DAYS", re: /\b(authored|memoir|world .* day|national .* day|theme of the day)\b/i },
  { category: "AWARDS", re: /\b(award|prize|nobel|bharat ratna|padma|gallantry|honour|laureate|knight)\b/i },
  { category: "INVESTMENTS", re: /\b(fdi|sovereign gold bond|sgb|ipo|bond yield|acquisition|merger|capex|stake sale|funding round)\b/i },
  { category: "INTERNATIONAL", re: /\b(united nations|unsc|summit|bilateral|mou\b|treaty|embassy|g20|brics|asean|quad|foreign ministry|ceasefire|truce)\b/i },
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
  if (["BANKING", "ECONOMY", "INVESTMENTS"].includes(category)) return "BANKING";
  if (["CULTURE_FILM", "SPORTS", "AWARDS", "BOOKS_DAYS"].includes(category)) return "SSC";
  if (["SCHEMES", "INTERNATIONAL", "DEFENCE", "ENVIRONMENT", "SCIENCE_TECH", "REPORTS_INDICES", "APPOINTMENTS"].includes(category)) return "UPSC";
  return defaultSector || "UPSC";
}

function pickStaticFact(category, text) {
  const t = text.toLowerCase();
  if (t.includes("modhera") || t.includes("sun temple")) {
    return "Modhera Sun Temple (Gujarat) was built during the Solanki dynasty (associated with King Bhima I) along the Pushpavati river.";
  }
  if (t.includes("fcnr") || t.includes("ecb") || t.includes("ofcb") || t.includes("forex")) {
    return "FCNR(B) are foreign-currency non-resident deposits; ECBs are non-resident borrowings regulated under FEMA, 1999.";
  }
  if (t.includes("ways and means") || t.includes("wma") || t.includes("sdf")) {
    return "WMA & SDF are short-term liquidity facilities for States/UTs under Section 17(5) of the RBI Act, 1934.";
  }
  if (t.includes("international investment position") || t.includes("iip")) {
    return "IIP tracks an economy's stock of external financial assets and liabilities; IMF BPM6 governs BoP/IIP standards.";
  }
  if (t.includes("executive director") || t.includes("rbi appoints")) {
    return "RBI is governed by its Central Board of Directors under the RBI Act, 1934 with headquarters in Mumbai.";
  }
  if (t.includes("boxing federation") || t.includes("golf union") || t.includes("ioa")) {
    return "Indian Olympic Association (IOA) coordinates national sports federations alongside the Ministry of Youth Affairs & Sports.";
  }
  return CATEGORY_STATIC[category] || CATEGORY_STATIC.SCHEMES;
}

function examsFor(sector, category) {
  if (sector === "BANKING" || ["BANKING", "INVESTMENTS", "ECONOMY"].includes(category)) {
    return ["RBI", "NABARD", "SIDBI", "EXIM", "IBPS_PO", "SBI_PO"];
  }
  if (sector === "UPSC" || ["SCHEMES", "INTERNATIONAL", "DEFENCE", "ENVIRONMENT", "REPORTS_INDICES"].includes(category)) {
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
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept": "application/rss+xml, application/xml, text/xml, text/html, */*"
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

async function fetchRbiPressReleases(limit = 5, today = new Date().toISOString().slice(0, 10)) {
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
        summary: "RBI official release — check circular/bulletin details for exact figures and effective dates.",
        static_fact: pickStaticFact(category, headline),
        source_url: prUrl
      });
      if (items.length >= limit) break;
    }

    if (items.length) return items;
  }
  return [];
}

async function fetchPibFallback(limit = 6, today = new Date().toISOString().slice(0, 10)) {
  const urls = [
    "https://www.pib.gov.in/allRel.aspx",
    "https://pib.gov.in/allRel.aspx",
    "https://www.pib.gov.in/PressReleasePage.aspx"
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
        summary: "PIB official release — verify nodal ministry, key provisions & scheme/policy scope.",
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

function buildQuizDistractors(correctFact, allFacts = []) {
  const pool = [
    ...allFacts.filter((f) => f && f !== correctFact),
    "SEBI Act, 1992 governs securities market regulation, not RBI monetary policy.",
    "Article 356 deals with President's Rule in a State, not the Finance Commission.",
    "Repo rate under LAF is decided by RBI's MPC, not commercial bank boards."
  ];
  return [...new Set(pool)].slice(0, 3);
}

async function pruneOldBatches(outDir, batches, keepDays = MAX_DAYS) {
  const sorted = [...batches]
    .filter((b) => b?.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const dedupedBatches = [];
  const seenDates = new Set();
  for (const b of sorted) {
    if (seenDates.has(b.date)) continue;
    seenDates.add(b.date);
    dedupedBatches.push(b);
  }

  const kept = dedupedBatches.slice(0, keepDays);
  const removed = dedupedBatches.slice(keepDays);

  for (const oldBatch of removed) {
    const fileName = oldBatch.path ? path.basename(oldBatch.path) : `${oldBatch.date}.json`;
    const targetPath = path.join(outDir, fileName);
    try {
      await fs.unlink(targetPath);
      console.log(`[pruned] deleted old batch ${fileName}`);
    } catch {}
  }

  return kept;
}

async function run() {
  const today = new Date().toISOString().slice(0, 10);
  const outDir = path.resolve("data/gk");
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
      items = await fetchRbiPressReleases(feed.limit || 5, today);
      if (items.length) {
        console.log(`[ok] RBI (HTML fallback): ${items.length} items`);
        rawItems.push(...items);
        continue;
      }
    }

    if (!items.length && feed.source === "PIB") {
      items = await fetchPibFallback(feed.limit || 6, today);
      if (items.length) {
        console.log(`[ok] PIB (HTML fallback): ${items.length} items`);
        rawItems.push(...items);
        continue;
      }
    }

    if (!items.length) {
      console.log(`[skip] ${feed.source}`);
      continue;
    }

    console.log(`[ok] ${feed.source}: ${items.length} items`);
    rawItems.push(...items);
  }

  const seen = new Set();
  const all = [];
  for (const item of rawItems) {
    const key = `${(item.source_url || item.headline).toLowerCase().replace(/\W+/g, "").slice(0, 90)}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    all.push(item);
  }

  const allFacts = all.map((x) => x.static_fact).filter(Boolean);

  const quiz = all.slice(0, Math.min(10, all.length)).map((item, i) => {
    const options = buildQuizDistractors(item.static_fact, allFacts);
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

  let batches = Array.isArray(manifest.gk_batches) ? manifest.gk_batches : [];
  const todayEntry = { id: `gk-${today}`, date: today, path: `data/gk/${today}.json` };
  batches = [todayEntry, ...batches.filter((b) => b?.date !== today)];
  manifest.gk_batches = await pruneOldBatches(outDir, batches, MAX_DAYS);
  manifest.gk_latest = "data/gk/latest.json";

  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
}

run();