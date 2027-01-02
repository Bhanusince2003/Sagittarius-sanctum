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
    limit: 8,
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
    limit: 8
  },
  {
    url: "https://www.thehindu.com/business/feeder/default.rss",
    source: "TH-Business",
    sector: "BANKING",
    defaultCategory: "ECONOMY",
    limit: 6
  },
  {
    url: "https://www.thehindu.com/news/national/feeder/default.rss",
    source: "TH-National",
    sector: "UPSC",
    defaultCategory: "SCHEMES",
    limit: 6
  },
  {
    url: "https://indianexpress.com/section/explained/feed/",
    fallbackUrls: ["https://indianexpress.com/section/business/feed/"],
    source: "IE-Explained",
    sector: "UPSC",
    defaultCategory: "ECONOMY",
    limit: 4
  },
  {
    url: "https://www.thehindu.com/sci-tech/feeder/default.rss",
    source: "TH-SciTech",
    sector: "UPSC",
    defaultCategory: "SCIENCE_TECH",
    limit: 4
  },
  {
    url: "https://www.thehindu.com/news/international/feeder/default.rss",
    source: "TH-Intl",
    sector: "UPSC",
    defaultCategory: "INTERNATIONAL",
    limit: 4
  },
  {
    url: "https://www.thehindu.com/sport/feeder/default.rss",
    source: "TH-Sport",
    sector: "SSC",
    defaultCategory: "SPORTS",
    limit: 4
  }
];

const NOISE_RE = /\b(movie review|box office|k-?dramas?|c-?dramas?|anime|best .* films|top \d+ .* films|films of 202\d|cinema in 202\d|horror-thriller|welcomes 202\d|fireworks|interview|biopic|first look|swiggy|zomato|new year'?s? eve|celebrations live|bankruptcy|chapter 11|horoscope|wedding|pickle|spreadsheets|burger|cake|jumanji|apology for controversial|december quarter business|q[1-4]\s*(results|profit|business)|advances rise|hints at .* retirement|earthquake strikes|on brink of .* milestones|runs away from|reaches agreement with|academy's player|drama remain|stocks to watch|market holiday today|are bse and nse closed|unfortunate end to|flash floods|kill \d+|prison riots|avalanche live|first trading session|rupee closes|rupee ends|stock markets end|track:.*shines|track:.*shine|road accidents?|engineering students die|protest at .* maidan|assaulted|sexual assault|human rights commission|arrest(ed)?|quench .* thirst|customer experience|discontent brews|candidate list|farewell|delay farewell|test positive for|wildfires scorch|congress on|bjp on|opposition leaders flay|backs .* bid|says country can produce|bites cop|breach .* security|plane slides off|landing gear failure|dog bite|rabies|live updates|strikes on iran|fresh strikes|paternity leave)\b/i;

const EXAM_SIGNAL_RE = /\b(rbi|reserve bank|sebi|irdai|npci|nabard|sidbi|exim|cbdt|cbic|upi|repo rate|mpc|forex|fcnr|ecb|banknote|currency|kcc|kisan credit|general insurer|adb|asian development bank|world bank|imf|ndrf|gdp|cpi|wpi|gst|fiscal deficit|union budget|monetary penalty|delimitation|commission|scheme|yojana|cabinet|parliament|bill|act,\s*202\d|anti-doping|mou\b|treaty|united nations|unsc|secretary-general|appointed|takes charge|chief justice|chairman|governor|isro|gaganyaan|satellite|drdo|missile|niti aayog|wto|fide|chess|world cup|olympic|knight(ed|hood)|padma|nobel|bharat ratna|award|honour|foundation day|ramsar|wetland|hydrogen|green energy|bess|coal india|nmdc|data centre)\b/i;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const WEIGHTED_CATEGORIES = [
  {
    category: "BANKING",
    patterns: [
      { re: /\b(rbi|reserve bank|npci|upi|irdai|sebi|nabard|sidbi|exim|repo rate|mpc|monetary penalty|co-operative bank|npa|liquidity|laf|wma|sdf|fcnr|ecb|forex|denomination notes|banknotes?|kcc|kisan credit|digital fraud|recovery agents?|sms alerts?|general insurer)\b/gi, weight: 4 },
      { re: /\b(payments?|fintech|banking|authorised persons|mis-selling)\b/gi, weight: 2 }
    ]
  },
  {
    category: "APPOINTMENTS",
    patterns: [
      { re: /\b(appointed as|takes charge|assumed charge|caretaker secretary-general|secretary-general|cbdt chairman|chairman of|md & ceo|ceo of|governor of|chief justice|director general|executive director|headed by)\b/gi, weight: 4 },
      { re: /\b(appoints?|appointment letters|rozgar mela|succeeding)\b/gi, weight: 2 }
    ]
  },
  {
    category: "SPORTS",
    patterns: [
      { re: /\b(anti-doping|fide|world blitz|chess|cricket|football|tennis|badminton|olympic|asian games|world cup|grand prix|icc|bcci|ipl|pwl|wrestling|boxing federation|sports ministry|ioa|championship|title)\b/gi, weight: 4 }
    ]
  },
  {
    category: "DEFENCE",
    patterns: [
      { re: /\b(military exercise|joint exercise|naval exercise|drdo|missile|submarine|fighter jet|defence ministry|defense ministry|indian navy|indian army|air force|coast guard|defence minister)\b/gi, weight: 4 }
    ]
  },
  {
    category: "SCIENCE_TECH",
    patterns: [
      { re: /\b(isro|gaganyaan|space mission|orbital module|satellite|quantum|biotech|semiconductor|artificial intelligence|cyber security|bess|battery energy storage|telecommunications)\b/gi, weight: 4 }
    ]
  },
  {
    category: "INTERNATIONAL",
    patterns: [
      { re: /\b(united nations|un budget|unsc|summit|bilateral|mou\b|treaty|embassy|g20|brics|asean|quad|foreign ministry|wto|un charter|international law)\b/gi, weight: 4 }
    ]
  },
  {
    category: "ECONOMY",
    patterns: [
      { re: /\b(economic calendar|gdp|inflation|cpi|wpi|fiscal deficit|gst|union budget|trade deficit|exports|imports|tariff|customs duty|adb|asian development bank|world bank|imf|loan agreement|itr|income tax|coal india|nmdc|atf|iron ore)\b/gi, weight: 4 }
    ]
  },
  {
    category: "ENVIRONMENT",
    patterns: [
      { re: /\b(ramsar|wetland|climate change|cop\d+|biodiversity|renewable energy|green hydrogen|tiger reserve|emission|national park|forest|wildlife|greenhouse gas)\b/gi, weight: 4 }
    ]
  },
  {
    category: "AWARDS",
    patterns: [
      { re: /\b(award|prize|nobel|bharat ratna|padma shri|padma bhushan|padma vibhushan|gallantry|honour|laureate|knighted|knighthood|new year honours)\b/gi, weight: 4 }
    ]
  },
  {
    category: "BOOKS_DAYS",
    patterns: [
      { re: /\b(foundation day|world .* day|national .* day|authored|memoir|obituary|passed away)\b/gi, weight: 4 }
    ]
  },
  {
    category: "INVESTMENTS",
    patterns: [
      { re: /\b(fdi|sovereign gold bond|sgb|ipo|bond yield|acquisition|merger|capex|stake sale|funding round|pe-vc)\b/gi, weight: 4 }
    ]
  },
  {
    category: "CULTURE_FILM",
    patterns: [
      { re: /\b(sun temple|temple|national film|iffi|unesco|world heritage|gi tag|classical dance|cultural festival|monument|heritage)\b/gi, weight: 4 }
    ]
  },
  {
    category: "REPORTS_INDICES",
    patterns: [
      { re: /\b(index|ranking|survey|economic outlook|ease of doing business|global report)\b/gi, weight: 3 }
    ]
  },
  {
    category: "SCHEMES",
    patterns: [
      { re: /\b(scheme|yojana|sahas|ndrf|drought relief|delimitation commission|parliamentary committee|winter session|bill passed|act,\s*202\d|cabinet|subsidy|grant|welfare|portal|citizen'?s?\s+charter)\b/gi, weight: 3 }
    ]
  }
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

function scoreCategory(text, fallbackCategory) {
  let bestCat = fallbackCategory || "SCHEMES";
  let bestScore = 0;

  for (const group of WEIGHTED_CATEGORIES) {
    let score = 0;
    for (const p of group.patterns) {
      const matches = text.match(p.re);
      if (matches) score += matches.length * p.weight;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCat = group.category;
    }
  }
  return bestCat;
}

function normalizeSector(category, defaultSector) {
  if (["BANKING", "ECONOMY", "INVESTMENTS"].includes(category)) return "BANKING";
  if (["CULTURE_FILM", "SPORTS", "AWARDS", "BOOKS_DAYS"].includes(category)) return "SSC";
  if (["SCHEMES", "INTERNATIONAL", "DEFENCE", "ENVIRONMENT", "SCIENCE_TECH", "REPORTS_INDICES", "APPOINTMENTS"].includes(category)) return "UPSC";
  return defaultSector || "UPSC";
}

function extractKeyFigures(text = "") {
  const matches = text.match(/(?:₹\s?[\d,.]+\s?(?:lakh\s?crore|crore|lakh|million|billion)?|\$\s?[\d,.]+\s?(?:million|billion|trillion)?|\b\d+(?:\.\d+)?%|\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+202\d\b)/gi);
  if (!matches) return [];
  return [...new Set(matches.map((m) => m.trim()))].slice(0, 4);
}

function buildStaticForItem(category, headline, summary) {
  const combined = `${headline} ${summary}`;
  const lower = combined.toLowerCase();

  const lawMatch = combined.match(/\b(?:Article\s+\d+[A-Z]?|Section\s+\d+(?:\(\d+\))?|[A-Z][A-Za-z\s]+(?:Act|Rules|Bill),\s*\d{4})\b/i);
  const parts = [];
  if (lawMatch) parts.push(`Statute: ${lawMatch[0].trim()}`);

  if (/\b(upi|npci|payment|digital fraud|sms alert)\b/i.test(lower)) {
    parts.push("NPCI (est. 2008, HQ Mumbai) • Payment & Settlement Systems Act, 2007 • RBI Digital Payments Framework");
  } else if (/\b(banknote|denomination notes|currency|₹10|₹20|₹100)\b/i.test(lower)) {
    parts.push("RBI Act, 1934 Sec 22 (sole right to issue notes) • Presses: Nashik, Dewas, Mysuru, Salboni");
  } else if (/\b(irdai|general insurer|insurance)\b/i.test(lower)) {
    parts.push("IRDAI Act, 1999 • HQ: Hyderabad • Regulated insurance entity licensing");
  } else if (/\b(adb|asian development bank)\b/i.test(lower)) {
    parts.push("ADB (est. 1966, HQ Manila, Philippines) • 69 members • India is a founding member");
  } else if (/\b(cbdt|income tax|itr)\b/i.test(lower)) {
    parts.push("CBDT: statutory body under Central Boards of Revenue Act, 1963 • Dept of Revenue, MoF");
  } else if (/\b(delimitation)\b/i.test(lower)) {
    parts.push("Article 82 (Lok Sabha) & Article 170 (Assemblies) • Delimitation Commission orders are final");
  } else if (/\b(ndrf|drought relief)\b/i.test(lower)) {
    parts.push("Disaster Management Act, 2005 Sec 46 • NDRF audited by CAG");
  } else if (/\b(sahas|green hydrogen)\b/i.test(lower)) {
    parts.push("National Green Hydrogen Mission (MNRE) • Target: 5 MMT/year production capacity by 2030");
  } else if (/\b(anti-doping)\b/i.test(lower)) {
    parts.push("National Anti-Doping Act, 2022 • NADA India • WADA compliance framework");
  } else if (/\b(united nations|secretary-general|un budget)\b/i.test(lower)) {
    parts.push("UN Charter (1945, HQ New York) • 193 member states • 6 principal organs");
  } else if (/\b(isro|gaganyaan|orbital module)\b/i.test(lower)) {
    parts.push("ISRO (est. 1969, HQ Bengaluru) • Dept of Space • Human spaceflight programme");
  } else if (/\b(drdo)\b/i.test(lower)) {
    parts.push("DRDO (est. 1958, HQ New Delhi) • Ministry of Defence • Foundation Day: 1 January");
  } else if (/\b(niti aayog)\b/i.test(lower)) {
    parts.push("NITI Aayog (est. 1 Jan 2015) • Replaced Planning Commission • Chair: PM of India");
  } else if (/\b(wto)\b/i.test(lower)) {
    parts.push("WTO (est. 1 Jan 1995, Marrakesh Agreement) • HQ: Geneva • Replaced GATT");
  } else if (/\b(rbi|forex|fcnr|ecb|wma|sdf|kcc|recovery agent)\b/i.test(lower)) {
    parts.push("RBI Act, 1934 & Banking Regulation Act, 1949 • FEMA 1999 for forex disclosures");
  } else if (/\b(chief justice|supreme court|high court)\b/i.test(lower)) {
    parts.push("Article 217 (HC Judges) & Article 124 (SC Judges) • Collegium appointment process");
  } else if (/\b(gst|goods and services tax)\b/i.test(lower)) {
    parts.push("101st Amendment Act • Article 279A GST Council • Chaired by Union Finance Minister");
  } else if (/\b(fide|chess)\b/i.test(lower)) {
    parts.push("FIDE (est. 1924, HQ Lausanne, Switzerland) • Governing body of international chess");
  } else if (category === "APPOINTMENTS") {
    parts.push("Check appointing authority, tenure, predecessor & HQ of the statutory/global body");
  } else if (category === "SCHEMES") {
    parts.push("Track nodal ministry, outlay/incentive figure, target group & launch/effective date");
  } else {
    parts.push(`${category} key tie-in — verify nodal regulator/ministry, statutory act & exact figures`);
  }

  return parts.join(" • ");
}

function examsFor(sector, category) {
  if (sector === "BANKING" || ["BANKING", "INVESTMENTS", "ECONOMY"].includes(category)) {
    return ["RBI", "SBI_PO", "IBPS_PO", "RRB_PO", "NABARD"];
  }
  if (sector === "UPSC" || ["SCHEMES", "INTERNATIONAL", "DEFENCE", "ENVIRONMENT", "REPORTS_INDICES", "APPOINTMENTS"].includes(category)) {
    return ["UPSC_PRELIMS", "IBPS_PO", "SSC_CGL", "NABARD"];
  }
  return ["SSC_CGL", "RRB_PO", "IBPS_CLERK"];
}

function hashCode(str = "") {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return h;
}

function tokenizeTitle(str = "") {
  return new Set(
    str
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3 && !["with", "from", "that", "this", "over", "into", "after", "says", "india", "year", "will"].includes(w))
  );
}

function isDuplicateHeadline(a, b) {
  const tokA = tokenizeTitle(a);
  const tokB = tokenizeTitle(b);
  if (!tokA.size || !tokB.size) return false;
  let overlap = 0;
  for (const t of tokA) if (tokB.has(t)) overlap += 1;
  const jaccard = overlap / (tokA.size + tokB.size - overlap);
  return jaccard >= 0.55;
}

function scoreExamRelevance(item) {
  let score = 0;
  const text = `${item.headline} ${item.summary}`;
  if (item.curated) score += 100;
  if (item.source === "RBI" || item.source === "PIB") score += 20;
  if (EXAM_SIGNAL_RE.test(text)) score += 15;
  if (item.key_figures?.length) score += 10;
  if (["BANKING", "ECONOMY", "APPOINTMENTS", "SCHEMES", "INTERNATIONAL"].includes(item.category)) score += 8;
  return score;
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
      }
    } catch (err) {
      lastReason = err?.name === "TimeoutError" ? "timeout" : (err?.cause?.code || err?.message || "fetch failed");
    }
  }
  return { text: "", reason: lastReason };
}

async function fetchPibDirectFallback(limit = 6, today) {
  const indexUrls = ["https://www.pib.gov.in/index.aspx", "https://pib.gov.in/index.aspx"];
  const candidateLinks = [];
  const seenUrls = new Set();
  for (const idxUrl of indexUrls) {
    const res = await fetchWithRetry(idxUrl, "PIB-Index", 1);
    if (!res.text) continue;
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
      pageRes.text.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || "";
    const bodyMatch = pageRes.text.match(/<div[^>]*class=["'][^"']*innertxt[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] || "";
    const headline = decodeXmlEntities(titleMatch).replace(/\s*:\s*Press Information Bureau$/i, "").trim();
    const bodyText = decodeXmlEntities(bodyMatch);
    if (!headline || headline.length < 15 || NOISE_RE.test(`${headline} ${bodyText.slice(0, 200)}`) || DEVANAGARI_RE.test(headline)) continue;

    const category = scoreCategory(`${headline} ${bodyText.slice(0, 240)}`, "SCHEMES");
    const sector = normalizeSector(category, "UPSC");
    const summary = bodyText ? bodyText.slice(0, 240) : "PIB official press release.";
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
      key_figures: extractKeyFigures(`${headline} ${summary}`),
      static_fact: buildStaticForItem(category, headline, summary),
      source_url: prUrl
    });
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchRbiHtmlFallback(limit = 6, today) {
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
      if (seen.has(headline.toLowerCase())) continue;
      seen.add(headline.toLowerCase());
      const prUrl = new URL(m[1].replace(/&amp;/g, "&"), url).toString();
      const category = scoreCategory(headline, "BANKING");
      const sector = normalizeSector(category, "BANKING");
      const summary = "RBI official release — open source link for circular figures & effective dates.";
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
        key_figures: extractKeyFigures(headline),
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
  for (let idx = 0; idx < matches.length && parsed.length < (feed.limit || 4); idx += 1) {
    const block = matches[idx][1];
    const rawTitle = decodeXmlEntities(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "");
    const rawDesc = decodeXmlEntities(block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "");
    const headline = rawTitle || rawDesc.slice(0, 110);
    if (!headline) continue;
    const combined = `${headline} ${rawDesc}`;
    if (NOISE_RE.test(combined)) continue;
    if (feed.requireEnglish && DEVANAGARI_RE.test(headline)) continue;
    if (!["RBI", "PIB"].includes(feed.source) && !EXAM_SIGNAL_RE.test(combined)) continue;

    const link = decodeXmlEntities(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "");
    const pubDate = decodeXmlEntities(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || new Date().toISOString());
    const category = scoreCategory(combined, feed.defaultCategory);
    const sector = normalizeSector(category, feed.sector);
    const summary = rawDesc ? rawDesc.slice(0, 240) : `${category} update synced from ${feed.source}.`;

    parsed.push({
      id: `gk-${category.toLowerCase()}-${parsed.length + 1}-${Math.abs(hashCode(link || headline)).toString(36)}`,
      date: today,
      pubDate,
      source: feed.source,
      sector,
      category,
      exams: examsFor(sector, category),
      headline,
      summary,
      key_figures: extractKeyFigures(`${headline} ${summary}`),
      static_fact: buildStaticForItem(category, headline, summary),
      source_url: link
    });
  }
  return parsed;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuiz(all, today) {
  const allFacts = [...new Set(all.map((x) => x.static_fact).filter(Boolean))];
  const fallbackDistractors = [
    "RBI Act, 1934 Sec 22 — sole authority to issue currency notes in India",
    "101st Constitutional Amendment — Article 279A GST Council",
    "Disaster Management Act, 2005 — NDRF audit by CAG",
    "UN Charter (1945) — 193 member states & 6 principal organs"
  ];

  return all.slice(0, Math.min(12, all.length)).map((item, i) => {
    const correct = item.static_fact;
    const pool = shuffle([...new Set([...allFacts.filter((f) => f !== correct), ...fallbackDistractors])]).slice(0, 3);
    const options = shuffle([correct, ...pool]);
    const answer = options.indexOf(correct);
    return {
      id: `gk-q-${today}-${i + 1}`,
      pack_id: `gk_${today}`,
      section: "general_awareness",
      topic: `${item.category} • ${item.sector}`,
      question: `In reference to "${item.headline.slice(0, 95)}", which linked static fact/authority is most accurate?`,
      options,
      answer,
      explanation: `${correct}${item.key_figures?.length ? ` | Key figures: ${item.key_figures.join(", ")}` : ""}`,
      source_url: item.source_url || "",
      target_sec: 40
    };
  });
}

async function loadCuratedOverride(outDir, today) {
  try {
    const curatedPath = path.join(outDir, `curated-${today}.json`);
    const raw = await fs.readFile(curatedPath, "utf8");
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : parsed.items || [];
    return list.map((it, idx) => ({
      ...it,
      id: it.id || `gk-curated-${today}-${idx + 1}`,
      date: today,
      curated: true,
      category: it.category || scoreCategory(`${it.headline} ${it.summary}`, "BANKING"),
      sector: it.sector || normalizeSector(it.category || "BANKING", "BANKING"),
      exams: it.exams || examsFor(it.sector || "BANKING", it.category || "BANKING"),
      key_figures: it.key_figures || extractKeyFigures(`${it.headline} ${it.summary}`),
      static_fact: it.static_fact || buildStaticForItem(it.category || "BANKING", it.headline || "", it.summary || "")
    }));
  } catch {
    return [];
  }
}

async function pruneOldBatches(outDir, batches, keepDays = MAX_DAYS) {
  const sorted = [...batches].filter((b) => b?.date).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const deduped = [];
  const seen = new Set();
  for (const b of sorted) {
    if (seen.has(b.date)) continue;
    seen.add(b.date);
    deduped.push(b);
  }
  const kept = deduped.slice(0, keepDays);
  for (const oldBatch of deduped.slice(keepDays)) {
    const fileName = oldBatch.path ? path.basename(oldBatch.path) : `${oldBatch.date}.json`;
    try { await fs.unlink(path.join(outDir, fileName)); } catch {}
  }
  return kept;
}

async function run() {
  const today = new Date().toISOString().slice(0, 10);
  const outDir = path.resolve("data/gk");
  await fs.mkdir(outDir, { recursive: true });

  const curatedItems = await loadCuratedOverride(outDir, today);
  const rawItems = [...curatedItems];

  for (const feed of FEEDS) {
    const urls = [feed.url, ...(feed.fallbackUrls || [])];
    let items = [];
    for (const candidateUrl of urls) {
      if (/BS_PressreleaseDisplay\.aspx/i.test(candidateUrl)) continue;
      const res = await fetchWithRetry(candidateUrl, feed.source, 1);
      if (!res.text) continue;
      items = parseItems(res.text, feed, today);
      if (items.length) break;
    }
    if (!items.length && feed.source === "PIB") items = await fetchPibDirectFallback(feed.limit || 6, today);
    if (!items.length && feed.source === "RBI") items = await fetchRbiHtmlFallback(feed.limit || 6, today);
    console.log(`[${items.length ? "ok" : "skip"}] ${feed.source}: ${items.length}`);
    rawItems.push(...items);
  }

  const deduped = [];
  const seenUrls = new Set();
  for (const item of rawItems) {
    const normUrl = (item.source_url || "").toLowerCase().trim();
    if (normUrl && seenUrls.has(normUrl)) continue;
    if (deduped.some((existing) => isDuplicateHeadline(existing.headline, item.headline))) continue;
    if (normUrl) seenUrls.add(normUrl);
    item.relevance_score = scoreExamRelevance(item);
    deduped.push(item);
  }

  deduped.sort((a, b) => (b.relevance_score || 0) - (a.relevance_score || 0));

  const quiz = buildQuiz(deduped, today);
  const payload = { date: today, curated_count: curatedItems.length, total: deduped.length, items: deduped, quiz };

  await fs.writeFile(path.join(outDir, `${today}.json`), JSON.stringify(payload, null, 2));
  await fs.writeFile(path.join(outDir, "latest.json"), JSON.stringify(payload, null, 2));

  const manifestPath = path.resolve("manifest.json");
  let manifest = { question_packs: [], gk_batches: [] };
  try { manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")); } catch {}
  let batches = Array.isArray(manifest.gk_batches) ? manifest.gk_batches : [];
  batches = [{ id: `gk-${today}`, date: today, path: `data/gk/${today}.json` }, ...batches.filter((b) => b?.date !== today)];
  manifest.gk_batches = await pruneOldBatches(outDir, batches, MAX_DAYS);
  manifest.gk_latest = "data/gk/latest.json";
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
}

run();