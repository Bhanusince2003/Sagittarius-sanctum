import fs from "node:fs/promises";
import path from "node:path";

const MAX_DAYS = 15;

const FEEDS = [
  {
    url: "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3",
    fallbackUrls: [
      "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3",
      "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1"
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
      "https://m.rbi.org.in/Scripts/BS_PressreleaseDisplay.aspx",
      "https://www.rbi.org.in/Scripts/BS_PressreleaseDisplay.aspx"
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
    limit: 5
  },
  {
    url: "https://www.thehindu.com/business/feeder/default.rss",
    source: "TH-Business",
    sector: "BANKING",
    defaultCategory: "ECONOMY",
    limit: 4
  },
  {
    url: "https://indianexpress.com/section/explained/feed/",
    fallbackUrls: ["https://indianexpress.com/section/business/feed/"],
    source: "IE-Explained",
    sector: "UPSC",
    defaultCategory: "ECONOMY",
    limit: 3
  },
  {
    url: "https://www.thehindu.com/sci-tech/feeder/default.rss",
    source: "TH-SciTech",
    sector: "UPSC",
    defaultCategory: "SCIENCE_TECH",
    limit: 3
  },
  {
    url: "https://www.thehindu.com/news/international/feeder/default.rss",
    source: "TH-Intl",
    sector: "UPSC",
    defaultCategory: "INTERNATIONAL",
    limit: 3
  },
  {
    url: "https://www.thehindu.com/sport/feeder/default.rss",
    source: "TH-Sport",
    sector: "SSC",
    defaultCategory: "SPORTS",
    limit: 3
  }
];

const NOISE_RE = /\b(movie review|box office|k-?dramas?|c-?dramas?|anime|best .* films|top \d+ .* films|films of 202\d|cinema in 202\d|horror-thriller|welcomes 202\d|fireworks|interview|biopic|first look|swiggy|zomato|new year'?s? eve|celebrations live|bankruptcy|chapter 11|horoscope|wedding|pickle|spreadsheets|burger|cake|jumanji|apology for controversial|december quarter business|q[1-4]\s*(results|profit|business)|advances rise|hints at .* retirement|earthquake strikes|on brink of .* milestones|runs away from|reaches agreement with|academy's player|drama remain|stocks to watch|market holiday today|are bse and nse closed|unfortunate end to|flash floods|kill \d+|prison riots|avalanche live|first trading session|rupee closes|stock markets end|track:.*shines|track:.*shine|road accidents|engineering students die|protest at .* maidan|assaulted|sexual assault|human rights commission|arrest|quench .* thirst|customer experience|discontent brews|candidate list|farewell|delay farewell|test positive for|wildfires scorch|congress on|bjp on|opposition leaders flay|backs .* bid|says country can produce)\b/i;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const CATEGORY_RULES = [
  { category: "APPOINTMENTS", re: /\b(appoints?|appointed as|takes charge|assumed charge|secretary-general|ceo of|md & ceo|chairman of|governor of|director general|chief justice|executive director|rozgar mela|appointment letters)\b/i },
  { category: "BANKING", re: /\b(rbi|reserve bank|repo rate|mpc|monetary penalty|co-operative bank|npa|sebi|nabard|irdai|liquidity|laf|wma|sdf|fcnr|ecb|ofcb|forex|iip|denomination notes|digital initiatives|upi|npci)\b/i },
  { category: "CULTURE_FILM", re: /\b(sun temple|temple|national film|iffi|unesco|world heritage|gi tag|classical dance|cultural festival|vedic|surya namaskar|monument|heritage|suryotsav)\b/i },
  { category: "SPORTS", re: /\b(cricket|football|tennis|badminton|chess|olympic|asian games|world cup|medal|grand prix|fide|icc|bcci|ipl|boxing federation|golf union|sports ministry|ioa|championship|title|pwl|wrestling)\b/i },
  { category: "DEFENCE", re: /\b(military exercise|joint exercise|naval exercise|drdo|missile|submarine|fighter jet|defence ministry|defense ministry|indian navy|indian army|air force|coast guard|security operations)\b/i },
  { category: "SCIENCE_TECH", re: /\b(isro|space mission|satellite|quantum|biotech|semiconductor|artificial intelligence|cyber security|mission|research|bess|battery energy storage|telecommunications)\b/i },
  { category: "ENVIRONMENT", re: /\b(ramsar|wetland|climate change|cop\d+|biodiversity|renewable energy|tiger reserve|emission|national park|forest|wildlife|greenhouse gas)\b/i },
  { category: "ECONOMY", re: /\b(gdp|inflation|cpi|wpi|fiscal deficit|gst|union budget|trade deficit|exports|imports|tariff|customs duty|nse|bse|railway|act,\s*202\d|adb|world bank|loan|coal india|atf)\b/i },
  { category: "REPORTS_INDICES", re: /\b(index|ranking|survey|economic outlook|ease of doing business|global report)\b/i },
  { category: "BOOKS_DAYS", re: /\b(authored|memoir|world .* day|national .* day|theme of the day)\b/i },
  { category: "AWARDS", re: /\b(award|prize|nobel|bharat ratna|padma|gallantry|honour|laureate|knight|nominations)\b/i },
  { category: "INVESTMENTS", re: /\b(fdi|sovereign gold bond|sgb|ipo|bond yield|acquisition|merger|capex|stake sale|funding round)\b/i },
  { category: "INTERNATIONAL", re: /\b(united nations|unsc|summit|bilateral|mou\b|treaty|embassy|g20|brics|asean|quad|foreign ministry|ceasefire|truce|un charter|international law)\b/i },
  { category: "SCHEMES", re: /\b(scheme|yojana|mission|ministry|cabinet|portal|subsidy|grant|welfare|bill|act|pariksha pe charcha|pattadar|tribunal|citizen'?s?\s+charter)\b/i }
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

function buildStaticForItem(category, headline, summary) {
  const combined = `${headline} ${summary}`;
  const lower = combined.toLowerCase();

  const lawMatch = combined.match(/\b(?:Article\s+\d+[A-Z]?|Section\s+\d+(?:\(\d+\))?|[A-Z][A-Za-z\s]+(?:Act|Rules),\s*\d{4})\b/i);
  const parts = [];

  if (lawMatch) parts.push(`Statute/Ref: ${lawMatch[0].trim()}`);

  if (/\b(executive director|cbdt|chairman|governor|appointed|takes charge|rozgar mela)\b/i.test(lower)) {
    parts.push("Appointing body, tenure/retirement rules, statutory board & HQ");
  } else if (/\bcitizen'?s?\s+charter\b/i.test(lower)) {
    parts.push("DARPG Citizen's Charter & Sevottam framework — service timelines & grievance redressal");
  } else if (/\b(digital initiatives|payment|fintech|upi|npci)\b/i.test(lower)) {
    parts.push("Payment & Settlement Systems Act, 2007 • NPCI/RBI FinTech & digital rail norms");
  } else if (/\b(ways and means|wma|sdf)\b/i.test(lower)) {
    parts.push("RBI Act 1934 Sec 17(5) — State temporary liquidity, WMA & SDF mechanics");
  } else if (/\b(fcnr|ecb|ofcb|forex|swap)\b/i.test(lower)) {
    parts.push("FEMA 1999 & external debt components: FCNR(B) deposits, ECBs & forex reserves");
  } else if (/\b(international investment position|iip)\b/i.test(lower)) {
    parts.push("IMF BPM6 framework — external financial assets vs liabilities & BoP link");
  } else if (/\b(denomination notes|banknotes|currency)\b/i.test(lower)) {
    parts.push("RBI Act Sec 22 & Currency/Bank Note printing presses & security norms");
  } else if (/\b(gst|goods and services tax)\b/i.test(lower)) {
    parts.push("101st Constitutional Amendment, Article 279A GST Council & revenue split");
  } else if (/\b(telecommunications|telecom|trai)\b/i.test(lower)) {
    parts.push("Telecommunications Act, 2023 (replacing Indian Telegraph Act, 1885) & TRAI/DoT rules");
  } else if (/\b(bess|battery energy storage|electricity)\b/i.test(lower)) {
    parts.push("Grid-scale BESS, peak load balancing & State electricity/clean energy targets");
  } else if (/\b(coal india|coal|atf|customs duty|tariff)\b/i.test(lower)) {
    parts.push("Ministry of Coal / CBIC • Maharatna PSUs, production targets & duty/tax framework");
  } else if (/\b(tribunal|water disputes|mahanadi|inter-state)\b/i.test(lower)) {
    parts.push("Article 262 & Inter-State River Water Disputes Act, 1956 — riparian states & basin");
  } else if (/\b(pattadar|land|bhu-dhar)\b/i.test(lower)) {
    parts.push("Land records modernization, digital survey/unique IDs & state revenue rules");
  } else if (/\b(pwl|wrestling|federation|boxing|golf|olympic|championship|cup)\b/i.test(lower)) {
    parts.push("Governing federation, IOA/Ministry oversight, venue/dates & tournament facts");
  } else if (/\b(un charter|international law|summit|bilateral|treaty|ties)\b/i.test(lower)) {
    parts.push("UN Charter / international law principles, diplomatic forum & India's stance");
  } else if (/\b(scheme|yojana|mission|ministry)\b/i.test(lower)) {
    parts.push("Nodal ministry, launch year, target group, funding pattern & key features");
  } else {
    parts.push(`${category} syllabus link — identify nodal ministry/regulator, governing act & core concept`);
  }

  return parts.join(" • ");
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
  let lastReason = "no response";
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept": "application/rss+xml, application/xml, text/xml, text/html, application/xhtml+xml, */*;q=0.9",
          "Accept-Language": "en-US,en;q=0.9",
          "Cache-Control": "no-cache"
        }
      });
      if (res.ok) {
        const text = await res.text();
        if (text && text.trim().length > 0) return { text, reason: "ok" };
        lastReason = "empty body";
      } else {
        lastReason = `HTTP ${res.status}`;
        console.warn(`[warn] ${source} ${lastReason} (attempt ${attempt + 1})`);
      }
    } catch (err) {
      lastReason = err?.name === "TimeoutError" || /abort/i.test(err?.message || "")
        ? "timeout"
        : (err?.cause?.code || err?.message || "fetch failed");
      console.warn(`[warn] ${source} ${lastReason} (attempt ${attempt + 1})`);
    }
  }
  return { text: "", reason: lastReason };
}

async function fetchPibDirectFallback(limit = 5, today = new Date().toISOString().slice(0, 10)) {
  const indexUrls = [
    "https://www.pib.gov.in/index.aspx",
    "https://pib.gov.in/index.aspx"
  ];

  const candidateLinks = [];
  const seenUrls = new Set();
  let lastReason = "no links found";

  for (const idxUrl of indexUrls) {
    const res = await fetchWithRetry(idxUrl, "PIB-Index", 1);
    if (!res.text) {
      lastReason = res.reason;
      continue;
    }

    const hrefMatches = [...res.text.matchAll(/href=["']([^"']*PressReleas[^"']*PRID=\d+[^"']*)["']/gi)];
    for (const m of hrefMatches) {
      const fullUrl = new URL(m[1].replace(/&amp;/g, "&"), idxUrl).toString();
      if (!seenUrls.has(fullUrl)) {
        seenUrls.add(fullUrl);
        candidateLinks.push(fullUrl);
      }
      if (candidateLinks.length >= limit * 3) break;
    }
    if (candidateLinks.length) break;
  }

  const items = [];
  for (const prUrl of candidateLinks) {
    const pageRes = await fetchWithRetry(prUrl, "PIB-Detail", 0);
    if (!pageRes.text) continue;

    const titleMatch =
      pageRes.text.match(/<span[^>]*id=["'][^"']*lblTitle[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] ||
      pageRes.text.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ||
      pageRes.text.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ||
      "";

    const bodyMatch =
      pageRes.text.match(/<div[^>]*class=["'][^"']*innertxt[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ||
      "";

    const headline = decodeXmlEntities(titleMatch).replace(/\s*:\s*Press Information Bureau$/i, "").trim();
    const bodyText = decodeXmlEntities(bodyMatch);
    if (!headline || headline.length < 15 || /^press release$/i.test(headline)) continue;
    if (NOISE_RE.test(`${headline} ${bodyText.slice(0, 200)}`) || DEVANAGARI_RE.test(headline)) continue;

    const category = classifyCategory(`${headline} ${bodyText.slice(0, 200)}`, "SCHEMES");
    const sector = normalizeSector(category, "UPSC");
    const summary = bodyText
      ? bodyText.slice(0, 220)
      : "PIB official press release — open source link for full ministry details.";

    items.push({
      id: `gk-pib-${items.length + 1}-${Math.abs(hashCode(prUrl)).toString(36)}`,
      date: today,
      pubDate: new Date().toISOString(),
      source: "PIB",
      sector,
      category,
      exams: examsFor(sector, category),
      headline,
      summary,
      static_fact: buildStaticForItem(category, headline, summary),
      source_url: prUrl
    });

    if (items.length >= limit) break;
  }

  return { items, reason: items.length ? "ok" : lastReason };
}

async function fetchRbiHtmlFallback(limit = 5, today = new Date().toISOString().slice(0, 10)) {
  const urls = [
    "https://m.rbi.org.in/Scripts/BS_PressreleaseDisplay.aspx",
    "https://www.rbi.org.in/Scripts/BS_PressreleaseDisplay.aspx"
  ];
  for (const url of urls) {
    const res = await fetchWithRetry(url, "RBI-HTML", 1);
    if (!res.text) continue;

    const matches = [...res.text.matchAll(/<a[^>]*href="([^"]*BS_PressReleaseDisplay\.aspx\?prid=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)];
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
      const summary = "RBI official release — open source link for exact circular figures, rates & effective dates.";
      items.push({
        id: `gk-rbi-${items.length + 1}-${Math.abs(hashCode(prUrl)).toString(36)}`,
        date: today,
        pubDate: new Date().toISOString(),
        source: "RBI",
        sector,
        category,
        exams: examsFor(sector, category),
        headline,
        summary,
        static_fact: buildStaticForItem(category, headline, summary),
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
    const summary = rawDesc ? rawDesc.slice(0, 220) : `${category} update synced from ${feed.source}.`;

    parsed.push({
      id: `gk-${category.toLowerCase()}-${parsed.length + 1}-${Math.abs(hashCode(link || headline)).toString(36)}`,
      date: today,
      pubDate,
      source: feed.source || feed.sector,
      sector,
      category,
      exams: examsFor(sector, category),
      headline,
      summary,
      static_fact: buildStaticForItem(category, headline, summary),
      source_url: link
    });
  }

  return parsed;
}

function buildQuizDistractors(correctFact, allFacts = []) {
  const others = allFacts.filter((f) => f && f !== correctFact);
  const pool = [
    ...others,
    "Verify statutory act/article, nodal ministry & headquarters for this topic.",
    "Check institutional mandate, governing rules & India-specific context.",
    "Cross-check official notification/release for scope, dates & definitions."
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
    let lastReason = "no items";

    for (const candidateUrl of urls) {
      if (/BS_PressreleaseDisplay\.aspx/i.test(candidateUrl)) continue;
      const res = await fetchWithRetry(candidateUrl, feed.source, 1);
      lastReason = res.reason;
      if (!res.text) continue;
      items = parseItems(res.text, feed, today);
      if (items.length) break;
      lastReason = "0 matching items after filter";
    }

    if (!items.length && feed.source === "PIB") {
      const fb = await fetchPibDirectFallback(feed.limit || 5, today);
      items = fb.items;
      lastReason = fb.reason;
      if (items.length) {
        console.log(`[ok] PIB (detail fallback): ${items.length} items`);
        rawItems.push(...items);
        continue;
      }
    }

    if (!items.length && feed.source === "RBI") {
      items = await fetchRbiHtmlFallback(feed.limit || 5, today);
      if (items.length) {
        console.log(`[ok] RBI (HTML fallback): ${items.length} items`);
        rawItems.push(...items);
        continue;
      }
    }

    if (!items.length) {
      console.log(`[skip] ${feed.source} (${lastReason})`);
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
      question: `Based on today's ${item.category} brief ("${item.headline.slice(0, 85)}"), which static focus applies?`,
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