import fs from "node:fs/promises";
import path from "node:path";

const MAX_DAYS = 15;

const FEEDS = [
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
    limit: 10,
    priority: 100
  },
  {
    url: "https://www.sebi.gov.in/sebirss.xml",
    fallbackUrls: [
      "https://www.sebi.gov.in/sebirssfeed.xml",
      "https://news.google.com/rss/search?q=site:sebi.gov.in+when:3d&hl=en-IN&gl=IN&ceid=IN:en"
    ],
    source: "SEBI",
    sector: "BANKING",
    defaultCategory: "BANKING",
    limit: 8,
    priority: 96
  },
  {
    url: "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3",
    fallbackUrls: [
      "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3",
      "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1",
      "https://news.google.com/rss/search?q=site:pib.gov.in+when:2d&hl=en-IN&gl=IN&ceid=IN:en"
    ],
    source: "PIB",
    sector: "UPSC",
    defaultCategory: "SCHEMES",
    limit: 10,
    requireEnglish: true,
    priority: 95
  },
  {
    url: "https://www.thehindu.com/business/feeder/default.rss",
    source: "TH-Business",
    sector: "BANKING",
    defaultCategory: "ECONOMY",
    limit: 8,
    priority: 82
  },
  {
    url: "https://indianexpress.com/section/explained/feed/",
    fallbackUrls: ["https://indianexpress.com/section/business/feed/"],
    source: "IE-Explained",
    sector: "UPSC",
    defaultCategory: "ECONOMY",
    limit: 6,
    priority: 78
  },
  {
    url: "https://www.thehindu.com/news/national/feeder/default.rss",
    source: "TH-National",
    sector: "UPSC",
    defaultCategory: "SCHEMES",
    limit: 8,
    priority: 74
  },
  {
    url: "https://www.thehindu.com/sci-tech/feeder/default.rss",
    source: "TH-SciTech",
    sector: "UPSC",
    defaultCategory: "SCIENCE_TECH",
    limit: 5,
    priority: 70
  },
  {
    url: "https://www.thehindu.com/news/international/feeder/default.rss",
    source: "TH-Intl",
    sector: "UPSC",
    defaultCategory: "INTERNATIONAL",
    limit: 5,
    priority: 68
  },
  {
    url: "https://www.thehindu.com/sport/feeder/default.rss",
    source: "TH-Sport",
    sector: "SSC",
    defaultCategory: "SPORTS",
    limit: 5,
    priority: 66
  }
];

const STRUCTURAL_NOISE_RE = /\b(appeal\s+no\.?|final\s+order|settlement\s+order|adjudication\s+order|recovery\s+certificate|order\s+for\s+compliance|show\s+cause|debarment|sat\s+order|court\s+order|in\s+the\s+matter\s+of|party|faction|rall(y|ies)|protest|bandh|mlas?|mp\b|election|poll|manifesto|seat.?sharing|calendar\s+row|sangh\s+parivar|leanings|conviction|prosecution|press\s+note\s+details|movie\s+review|box\s+office|horoscope|wedding|obituary\s+of|road\s+accident|plane\s+slides|dog\s+bite|rabies|missile\s+fire|bombed|weighs\s+new\s+attacks|live\s+updates|scandal|fine\s+against|stock\s+markets?\s+end|rupee\s+ends|q[1-4]\s+(results|profit)|golf\s+course)\b/i;

const EXAM_SIGNAL_RE = /\b(rbi|reserve\s+bank|sebi|irdai|npci|nabard|sidbi|exim|cbdt|cbic|upi|repo|mpc|forex|fcnr|ecb|ofcb|ways\s+and\s+means|market\s+borrowings|international\s+investment\s+position|fdi|citizen'?s?\s+charter|digital\s+initiatives|financial\s+stability\s+report|responsible\s+business\s+conduct|banknote|currency|kcc|general\s+insurer|adb|world\s+bank|imf|gst|gdp|cpi|wpi|fiscal|budget|delimitation|commission|scheme|yojana|pli\b|sajag|consumer\s+helpline|greenhouse\s+gas|emission\s+intensity|cabinet|parliament|bill|act,\s*202\d|geographical\s+indication|gi\s+amendment|anti-doping|mou\b|treaty|summit|united\s+nations|secretary-general|appointed|executive\s+director|chairman|chief\s+justice|rozgar\s+mela|uidai|telecom|isro|xposat|gaganyaan|drdo|ramsar|wetland|national\s+park|niti\s+aayog|wto|fide|chess|olympic|nsb|knight|national\s+security\s+advisor|pariksha\s+pe\s+charcha)\b/i;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const TOPIC_STATIC_KB = [
  {
    id: "rbi_ed_appt",
    re: /\b(executive\s+director|deputy\s+governor|governor)\b.*\b(rbi|reserve\s+bank)\b|\b(rbi|reserve\s+bank)\b.*\b(appoints?|executive\s+director)\b/i,
    static_fact: "RBI Central Board (Sec 8, RBI Act 1934): 1 Governor + up to 4 Deputy Governors + Executive Directors; appointed by Central Govt."
  },
  {
    id: "rbi_market_borrowings",
    re: /\b(market\s+borrowings|state\s+governments|union\s+territories|sdl|state\s+development\s+loans)\b/i,
    static_fact: "State Market Borrowings (SDLs): coordinated by RBI with States/UTs under FRBM Act limits; auctioned via RBI E-Kuber."
  },
  {
    id: "rbi_wma",
    re: /\b(ways\s+and\s+means|wma)\b/i,
    static_fact: "WMA (Sec 17(5), RBI Act 1934): temporary liquidity facility for Centre & States to bridge receipts-payments mismatch."
  },
  {
    id: "rbi_fsr",
    re: /\b(financial\s+stability\s+report|fsr)\b/i,
    static_fact: "Financial Stability Report (FSR): bi-annual flagship publication of RBI reflecting FSDC sub-committee assessment of systemic risks."
  },
  {
    id: "rbi_rbc_ombudsman",
    re: /\b(responsible\s+business\s+conduct|customer\s+liability|new\s+rbi\s+rules|bank\s+customers\s+and\s+borrowers|structured\s+customer\s+service)\b/i,
    static_fact: "RBI Consumer Protection: Integrated Ombudsman Scheme (RB-IOS, 2021) & Fair Practices Code govern customer liability and grievance redressal."
  },
  {
    id: "rbi_iip",
    re: /\b(international\s+investment\s+position|iip)\b/i,
    static_fact: "IIP (IMF BPM6): stock balance sheet of an economy's external financial assets vs liabilities (linked to BoP flows)."
  },
  {
    id: "rbi_forex_flows",
    re: /\b(fcnr|ecb|ofcb|swap\s+facility|forex\s+inflows|forex\s+kitty|foreign\s+exchange\s+reserves)\b/i,
    static_fact: "Forex Reserves & External Flows (FEMA 1999): comprises FCA, Gold, SDRs & Reserve Tranche Position (IMF); managed by RBI."
  },
  {
    id: "rbi_fdi",
    re: /\b(foreign\s+direct\s+investment|fdi)\b/i,
    static_fact: "FDI (FEMA 1999 & Consolidated FDI Policy): DPIIT sets sectoral caps/routes; RBI administers reporting & pricing norms."
  },
  {
    id: "rbi_digital_init",
    re: /\b(digital\s+initiatives|upi|npci|payment\s+system)\b/i,
    static_fact: "Digital Rails: Payment & Settlement Systems Act, 2007; NPCI (2008, HQ Mumbai) operates retail rails like UPI."
  },
  {
    id: "rbi_citizen_charter",
    re: /\b(citizen'?s?\s+charter)\b/i,
    static_fact: "Citizen's Charter (DARPG / Sevottam): commits service timelines, transparency & grievance redressal benchmarks."
  },
  {
    id: "banknotes",
    re: /\b(banknote|denomination\s+notes|currency\s+notes|₹10|₹20|₹100)\b/i,
    static_fact: "Currency Issue (Sec 22, RBI Act 1934): RBI sole issuer; printing presses at Nashik, Dewas, Mysuru & Salboni."
  },
  {
    id: "sebi_reg",
    re: /\b(sebi|fpi|securities\s+market|disclosure\s+framework|securities\s+contracts|depositories\s+and\s+participants|alternative\s+investment\s+funds)\b/i,
    static_fact: "SEBI (SEBI Act, 1992, HQ Mumbai): regulates securities markets, intermediaries, FPIs & investor protection."
  },
  {
    id: "irdai_reg",
    re: /\b(irdai|insurer|insurance|grievance\s+redressal)\b/i,
    static_fact: "IRDAI (IRDAI Act, 1999, HQ Hyderabad): licenses insurers, sets solvency/product norms & policyholder grievance rules."
  },
  {
    id: "sajag_consumer",
    re: /\b(sajag|national\s+consumer\s+helpline|consumer\s+grievances)\b/i,
    static_fact: "Consumer Protection Act, 2019 (Dept. of Consumer Affairs): established CCPA & National Consumer Helpline (1915) for pre-litigation redressal."
  },
  {
    id: "ghg_carbon_market",
    re: /\b(greenhouse\s+gas|emission\s+intensity|net-zero|carbon\s+credit|ccts)\b/i,
    static_fact: "Carbon Credit Trading Scheme (CCTS): framed under Energy Conservation Act, 2001 (amended 2022) & monitored by BEE."
  },
  {
    id: "gi_act",
    re: /\b(gi\s+amendment|geographical\s+indication|gi\s+tag)\b/i,
    static_fact: "GI Registry: Geographical Indications of Goods (Registration and Protection) Act, 1999 under DPIIT; HQ Chennai; valid 10 years."
  },
  {
    id: "wetlands_ramsar",
    re: /\b(wetland|ramsar|national\s+park|nameri|biodiversity|tiger\s+reserve)\b/i,
    static_fact: "Conservation Framework: Wildlife (Protection) Act, 1972 & Ramsar Convention (1971) on Wetlands of International Importance."
  },
  {
    id: "olympic_sports_gov",
    re: /\b(la\s+olympics|olympic\s+programme|olympic\s+bid|nsb\s+chairman|national\s+sports\s+board)\b/i,
    static_fact: "Sports Governance: Indian Olympic Association (IOA, 1927) & IOC Charter; T20 cricket returns to Olympics at LA 2028."
  },
  {
    id: "cbdt_tax",
    re: /\b(cbdt|central\s+board\s+of\s+direct\s+taxes|income\s+tax)\b/i,
    static_fact: "CBDT (Central Boards of Revenue Act, 1963): statutory authority under Dept of Revenue, MoF for direct taxes."
  },
  {
    id: "nsa_security",
    re: /\b(national\s+security\s+advisor|cabinet\s+committee\s+on\s+security|west\s+asia\s+attacks)\b/i,
    static_fact: "National Security Architecture: NSA heads the National Security Council Secretariat (NSCS) & advises CCS (chaired by PM)."
  },
  {
    id: "pariksha_pe_charcha",
    re: /\b(pariksha\s+pe\s+charcha)\b/i,
    static_fact: "Pariksha Pe Charcha (Dept. of School Education & Literacy, MoE): annual interactive exam-stress outreach programme."
  },
  {
    id: "school_edu_scheme",
    re: /\b(government-run\s+schools|enrolment\s+in\s+state\s+government\s+schools|samagra\s+shiksha)\b/i,
    static_fact: "School Education (Samagra Shiksha / UDISE+): centrally sponsored framework covering pre-school to Class XII; Art. 21A (RTE)."
  },
  {
    id: "media_edu_iimc",
    re: /\b(iimc|indian\s+institute\s+of\s+mass\s+communication)\b/i,
    static_fact: "IIMC (est. 1965, New Delhi): autonomous premier journalism/mass-communication institution under Ministry of I&B."
  },
  {
    id: "public_health_policy",
    re: /\b(health\s+for\s+all|national\s+health\s+policy|ayushman\s+bharat)\b/i,
    static_fact: "Public Health Framework: National Health Policy, 2017 & Ayushman Bharat (HWCs/Ayushman Arogya Mandir + PM-JAY)."
  },
  {
    id: "gst_council",
    re: /\b(gst|goods\s+and\s+services\s+tax)\b/i,
    static_fact: "GST Council (Art. 279A, 101st Amendment): chaired by Union Finance Minister with State Finance Ministers."
  },
  {
    id: "rozgar_mela_emp",
    re: /\b(rozgar\s+mela|viksit\s+bharat\s+rozgar|pm-vbry|employment\s+incentives)\b/i,
    static_fact: "Employment & Skill Missions: NCS portal (MoLE) & DBT-linked hiring incentives track formal payroll additions."
  },
  {
    id: "gdp_macro",
    re: /\b(gdp\s+back\s+series|economic\s+calendar|budget,\s*china\s+to\s+rbi)\b/i,
    static_fact: "National Accounts (MoSPI): base-year & back-series revisions align GDP/GVA estimates with SNA accounting standards."
  },
  {
    id: "parliament_bills",
    re: /\b(sine\s+die|private\s+members|winter\s+session|motor\s+vehicles\s+bill)\b/i,
    static_fact: "Parliamentary Procedure (Art. 85 & 118): sine die adjourns a session without a fixed reconvening date; Bills lapse on Lok Sabha dissolution (except Rajya Sabha pending)."
  },
  {
    id: "trade_bilateral",
    re: /\b(trade\s+deal|bilateral\s+trade|mou\s+not\s+a\s+'dead'|islamabad\s+mou|ustr)\b/i,
    static_fact: "Trade & Diplomacy (MEA / Dept. of Commerce): FTAs, CECAs & MoUs govern tariff schedules, rules of origin, and bilateral engagements."
  },
  {
    id: "rural_emp",
    re: /\b(rural\s+employment|drought|gram\s+panchayat)\b/i,
    static_fact: "Rural Wage Guarantee (Art. 41 DPSP): demand-driven rural works provide income support during drought/lean seasons."
  },
  {
    id: "coal_aviation_psu",
    re: /\b(coal\s+india|pawan\s+hans|maharatna|navratna)\b/i,
    static_fact: "CPSE Governance (DPE, MoF): Maharatna/Navratna status grants financial & operational autonomy to public sector enterprises."
  },
  {
    id: "delimitation",
    re: /\b(delimitation)\b/i,
    static_fact: "Delimitation (Art. 82 Lok Sabha, Art. 170 Assemblies): Commission orders have force of law & cannot be questioned in court."
  },
  {
    id: "ndrf",
    re: /\b(ndrf|drought\s+relief|disaster\s+response)\b/i,
    static_fact: "NDRF (Sec 46, Disaster Management Act, 2005): financed via cess/budgetary support; accounts audited by CAG."
  },
  {
    id: "anti_doping",
    re: /\b(anti-doping|nada|wada)\b/i,
    static_fact: "National Anti-Doping Act, 2022: statutory backing for NADA India; aligned with WADA anti-doping code."
  },
  {
    id: "judiciary_appt",
    re: /\b(chief\s+justice|high\s+court|supreme\s+court)\b/i,
    static_fact: "Higher Judiciary (Art. 124 SC, Art. 217 HC): President appoints judges in consultation with Collegium."
  },
  {
    id: "isro_space",
    re: /\b(isro|xposat|gaganyaan|orbital\s+module|satellite)\b/i,
    static_fact: "ISRO (est. 1969, HQ Bengaluru, Dept of Space): XPoSat studies X-ray polarimetry; Gaganyaan is India's human spaceflight."
  },
  {
    id: "uidai_aadhaar",
    re: /\b(uidai|aadhaar)\b/i,
    static_fact: "UIDAI (Aadhaar Act, 2016, HQ New Delhi): statutory authority under MeitY for 12-digit biometric/demographic ID."
  },
  {
    id: "telecom_rules",
    re: /\b(telecommunications\s+rules|telecom|trai)\b/i,
    static_fact: "Telecommunications Act, 2023 (replaced Telegraph Act, 1885): spectrum governance, licensing & service rules."
  },
  {
    id: "un_body",
    re: /\b(united\s+nations|secretary-general|un\s+budget)\b/i,
    static_fact: "UN (Charter 1945, HQ New York): Secretariat led by Secretary-General (5-yr term, appointed by GA on SC recommendation)."
  },
  {
    id: "fide_chess",
    re: /\b(fide|world\s+blitz|chess)\b/i,
    static_fact: "FIDE (est. 1924, HQ Lausanne): international chess governing body; Olympiad & World Championship norms."
  },
  {
    id: "pmmvy",
    re: /\b(pradhan\s+mantri\s+matru\s+vandana|pmmvy)\b/i,
    static_fact: "PMMVY (MoWCD): centrally sponsored maternity benefit scheme (DBT cash incentive) launched in 2017."
  },
  {
    id: "pli_scheme",
    re: /\b(pli\s+scheme|production\s+linked\s+incentive)\b/i,
    static_fact: "PLI Scheme: launched in 2020 across 14 key sectors to boost domestic manufacturing & exports via incremental sales incentives."
  },
  {
    id: "railways_act",
    re: /\b(railways\s+\(amendment\)|railway\s+laws)\b/i,
    static_fact: "Railways Act, 1989: primary statute governing Indian Railways; Railway Board is the apex executive body under MoR."
  }
];

function decodeXml(str = "") {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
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
    .replace(/<[^>]*>/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanHeadline(raw = "") {
  return decodeXml(raw)
    .replace(/\s*\|\s*Explained\s*$/i, "")
    .replace(/\s*[-–|]\s*(?:www\.)?(?:pib\.gov\.in|rbi\.org\.in|sebi\.gov\.in|thehindu\.com|indianexpress\.com|press\s+information\s+bureau)\s*$/i, "")
    .trim();
}

function topicFallbackSummary(headline = "", source = "", category = "") {
  const h = headline.trim();
  if (source === "RBI") {
    if (/appoints?|executive director|deputy governor/i.test(h)) {
      return `RBI leadership update: ${h} — note appointing authority, tenure & board mandate.`;
    }
    if (/calendar|market borrowings|ways and means/i.test(h)) {
      return `RBI debt & liquidity operation: ${h} — track FRBM limits, auction window & E-Kuber mechanics.`;
    }
    if (/forex|fcnr|ecb|ofcb|iip|fdi/i.test(h)) {
      return `External sector release: ${h} — verify BoP impact, FEMA norms & reporting scope.`;
    }
    if (/financial stability report/i.test(h)) {
      return `RBI systemic risk assessment: ${h} — focus on banking buffers, NPA trends & FSDC takeaways.`;
    }
    return `RBI regulatory/operational release: ${h} — check regulated entities, compliance dates & key circulars.`;
  }

  if (source === "SEBI") {
    if (/regulations|amendment/i.test(h)) {
      return `SEBI capital-market amendment: ${h} — note market intermediaries affected, threshold changes & effective date.`;
    }
    return `SEBI market-oversight release: ${h} — check investor-protection scope & disclosure obligations.`;
  }

  if (source === "PIB") {
    if (/rozgar mela|takes charge|chairman|appointed/i.test(h)) {
      return `PIB governance/appointment brief: ${h} — note ministry, statutory body & tenure/scale.`;
    }
    if (/rules|act,\s*202\d|bill/i.test(h)) {
      return `PIB statutory/policy update: ${h} — review parent Act, nodal ministry & implementation rules.`;
    }
    return `PIB programme brief: ${h} — note implementing department, targets & eligibility/scope.`;
  }

  return `${h} (${category || "Current Affairs"}) — review core policy change, stakeholders & exam linkage.`;
}

function cleanSummary(raw = "", headline = "", source = "", category = "") {
  const cleaned = decodeXml(raw)
    .replace(/\s*[-–|]\s*(?:www\.)?(?:pib\.gov\.in|rbi\.org\.in|sebi\.gov\.in|press\s+information\s+bureau)\s*$/i, "")
    .trim();
  const hNorm = headline.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const cNorm = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!cleaned || cleaned.length < 25 || cNorm === hNorm || cNorm.startsWith(hNorm.slice(0, 45))) {
    return topicFallbackSummary(headline, source, category).slice(0, 240);
  }
  return cleaned.slice(0, 240);
}

function classifyTopic(text, fallback) {
  if (/\b(rbi|reserve\s+bank|sebi|irdai|npci|upi|repo|mpc|forex|fcnr|ecb|ofcb|wma|iip|fdi|banknote|financial\s+stability|responsible\s+business\s+conduct|monetary)\b/i.test(text)) return "BANKING";
  if (/\b(gdp|gst|cpi|wpi|fiscal|budget|adb|world\s+bank|imf|loan|coal\s+india|pawan\s+hans|nmdc|tariff|trade|tax|itr|gi\s+amendment|geographical\s+indication)\b/i.test(text)) return "ECONOMY";
  if (/\b(appointed|takes\s+charge|assumed\s+charge|executive\s+director|chairman|governor|chief\s+justice|secretary-general|rozgar\s+mela|national\s+security\s+advisor)\b/i.test(text)) return "APPOINTMENTS";
  if (/\b(united\s+nations|unsc|mou\b|treaty|bilateral|summit|wto|g20|brics|asean|islamabad|west\s+asia\s+attacks)\b/i.test(text)) return "INTERNATIONAL";
  if (/\b(scheme|yojana|pli\b|sajag|consumer\s+helpline|mission|bill|act,\s*202\d|parliament|delimitation|ndrf|cabinet|uidai|citizen'?s?\s+charter|pariksha\s+pe\s+charcha)\b/i.test(text)) return "SCHEMES";
  if (/\b(isro|gaganyaan|xposat|satellite|quantum|semiconductor|telecom|ai\b|cyber)\b/i.test(text)) return "SCIENCE_TECH";
  if (/\b(drdo|missile|submarine|defence|defense|navy|army|air\s+force|exercise)\b/i.test(text)) return "DEFENCE";
  if (/\b(ramsar|wetland|biodiversity|tiger\s+reserve|national\s+park|climate|green\s+hydrogen|greenhouse\s+gas|emission\s+intensity)\b/i.test(text)) return "ENVIRONMENT";
  if (/\b(olympic|cricket|chess|fide|anti-doping|world\s+cup|medal|championship|nsb\s+chairman)\b/i.test(text)) return "SPORTS";
  if (/\b(nobel|bharat\s+ratna|padma|knight|award|honour|laureate)\b/i.test(text)) return "AWARDS";
  if (/\b(foundation\s+day|world\s+.*\s+day|national\s+.*\s+day|memoir)\b/i.test(text)) return "BOOKS_DAYS";
  return fallback || "SCHEMES";
}

function sectorFor(cat, fallback) {
  if (["BANKING", "ECONOMY", "INVESTMENTS"].includes(cat)) return "BANKING";
  if (["SPORTS", "AWARDS", "BOOKS_DAYS", "CULTURE_FILM"].includes(cat)) return "SSC";
  return fallback || "UPSC";
}

function resolveTopicStatic(headline, summary, category, source) {
  const combined = `${headline} ${summary}`;
  for (const entry of TOPIC_STATIC_KB) {
    if (entry.re.test(headline)) {
      return { topic_id: entry.id, static_fact: entry.static_fact, matched: true };
    }
  }
  for (const entry of TOPIC_STATIC_KB) {
    if (entry.re.test(combined)) {
      return { topic_id: entry.id, static_fact: entry.static_fact, matched: true };
    }
  }
  const actMatch = combined.match(/\b(?:Article\s+\d+[A-Z]?|Section\s+\d+(?:\(\d+\))?|[A-Z][A-Za-z\s]+(?:Act|Rules|Bill),\s*\d{4})\b/i);
  if (actMatch) {
    return {
      topic_id: "statute_ref",
      static_fact: `Statute reference: ${actMatch[0].trim()} — verify scope, regulator & effective date.`,
      matched: true
    };
  }
  return {
    topic_id: `unmapped_${category.toLowerCase()}`,
    static_fact: `Topic brief (${source} • ${category}): note the exact body, date/tenure, and policy objective from the source release.`,
    matched: false
  };
}

function extractFigures(text = "") {
  const m = text.match(/(?:₹\s?[\d,.]+\s?(?:lakh\s?crore|crore|lakh|million|billion)?|\$\s?[\d,.]+\s?(?:million|billion|trillion)?|\b\d+(?:\.\d+)?%|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b)/gi);
  return m ? [...new Set(m.map((x) => x.trim()))].slice(0, 4) : [];
}

function tokens(s = "") {
  return new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 3));
}

function isDup(a, b) {
  const ta = tokens(a), tb = tokens(b);
  if (!ta.size || !tb.size) return false;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter += 1;
  return inter / (ta.size + tb.size - inter) >= 0.55;
}

async function fetchText(url, retries = 1) {
  for (let i = 0; i <= retries; i += 1) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
          "Accept": "application/rss+xml, application/xml, text/xml, text/html, */*;q=0.9"
        }
      });
      if (res.ok) {
        const txt = await res.text();
        if (txt && txt.trim().length > 40) return txt;
      }
    } catch {}
  }
  return "";
}

function parseFeed(xml, feed, today) {
  const blocks = [...xml.matchAll(/<(?:item|entry)>([\s\S]*?)<\/(?:item|entry)>/gi)];
  const out = [];
  for (const m of blocks) {
    const b = m[1];
    const headline = cleanHeadline(b.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "");
    const rawDesc = b.match(/<(?:description|summary)[^>]*>([\s\S]*?)<\/(?:description|summary)>/i)?.[1] || "";
    const link = decodeXml(
      b.match(/<link[^>]*href=["']([^"']+)["']/i)?.[1] ||
      b.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || ""
    );
    if (!headline || headline.length < 22) continue;

    const category = classifyTopic(`${headline} ${decodeXml(rawDesc)}`, feed.defaultCategory);
    const summary = cleanSummary(rawDesc, headline, feed.source, category);
    const combined = `${headline} ${summary}`;

    if (STRUCTURAL_NOISE_RE.test(combined)) continue;
    if (feed.requireEnglish && DEVANAGARI_RE.test(headline)) continue;
    if (!["RBI", "PIB"].includes(feed.source) && !EXAM_SIGNAL_RE.test(combined)) continue;

    const sector = sectorFor(category, feed.sector);
    const figs = extractFigures(combined);
    const staticInfo = resolveTopicStatic(headline, summary, category, feed.source);
    const hash = Math.abs([...(link || headline)].reduce((h, c) => ((h * 31 + c.charCodeAt(0)) | 0), 0)).toString(36);

    out.push({
      id: `gk-${feed.source.toLowerCase()}-${hash}`,
      date: today,
      source: feed.source,
      sector,
      category,
      headline,
      summary,
      key_figures: figs,
      topic_id: staticInfo.topic_id,
      static_matched: staticInfo.matched,
      static_fact: staticInfo.static_fact,
      source_url: link,
      relevance_score: (feed.priority || 50) + (staticInfo.matched ? 20 : 0) + figs.length * 8
    });
    if (out.length >= (feed.limit || 6)) break;
  }
  return out;
}

async function fetchRbiHtmlFallback(limit, today) {
  const urls = [
    "https://m.rbi.org.in/Scripts/BS_PressreleaseDisplay.aspx",
    "https://www.rbi.org.in/Scripts/BS_PressreleaseDisplay.aspx"
  ];
  for (const url of urls) {
    const html = await fetchText(url, 1);
    if (!html) continue;
    const matches = [...html.matchAll(/<a[^>]*href="([^"]*BS_PressReleaseDisplay\.aspx\?prid=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)];
    const out = [];
    const seen = new Set();
    for (const m of matches) {
      const headline = cleanHeadline(m[2]);
      if (!headline || headline.length < 22 || STRUCTURAL_NOISE_RE.test(headline) || DEVANAGARI_RE.test(headline)) continue;
      if (seen.has(headline.toLowerCase())) continue;
      seen.add(headline.toLowerCase());
      const prUrl = new URL(m[1].replace(/&amp;/g, "&"), url).toString();
      const category = classifyTopic(headline, "BANKING");
      const sector = sectorFor(category, "BANKING");
      const summary = cleanSummary("", headline, "RBI", category);
      const staticInfo = resolveTopicStatic(headline, summary, category, "RBI");
      out.push({
        id: `gk-rbi-${Math.abs([...prUrl].reduce((h, c) => ((h * 31 + c.charCodeAt(0)) | 0), 0)).toString(36)}`,
        date: today,
        source: "RBI",
        sector,
        category,
        headline,
        summary,
        key_figures: extractFigures(headline),
        topic_id: staticInfo.topic_id,
        static_matched: staticInfo.matched,
        static_fact: staticInfo.static_fact,
        source_url: prUrl,
        relevance_score: 100 + (staticInfo.matched ? 20 : 0)
      });
      if (out.length >= limit) break;
    }
    if (out.length) return out;
  }
  return [];
}

function buildQuiz(items, today) {
  const matched = items.filter((x) => x.static_matched);
  const poolSource = matched.length >= 4 ? matched : items;
  const allFacts = [...new Set(poolSource.map((x) => x.static_fact).filter(Boolean))];
  return poolSource.slice(0, Math.min(10, poolSource.length)).map((item, i) => {
    const correct = item.static_fact;
    const distractors = allFacts.filter((f) => f !== correct).slice(0, 3);
    while (distractors.length < 3) {
      distractors.push(`Verify statutory mandate for ${item.category} item.`);
    }
    const options = [correct, ...distractors];
    const shift = i % 4;
    const rotated = [...options.slice(shift), ...options.slice(0, shift)];
    return {
      id: `gk-q-${today}-${i + 1}`,
      pack_id: `gk_${today}`,
      section: "general_awareness",
      topic: `${item.category} • ${item.sector}`,
      question: `Which static concept matches "${item.headline.slice(0, 90)}"?`,
      options: rotated,
      answer: rotated.indexOf(correct),
      explanation: correct,
      source_url: item.source_url || "",
      target_sec: 40
    };
  });
}

async function run() {
  const today = new Date().toISOString().slice(0, 10);
  const outDir = path.resolve("data/gk");
  await fs.mkdir(outDir, { recursive: true });

  const raw = [];
  const status = {};

  for (const feed of FEEDS) {
    let items = [];
    let via = "none";
    for (const u of [feed.url, ...(feed.fallbackUrls || [])]) {
      if (/BS_PressreleaseDisplay\.aspx/i.test(u)) continue;
      const xml = await fetchText(u, 1);
      if (!xml) continue;
      items = parseFeed(xml, feed, today);
      if (items.length) {
        via = u.includes("news.google.com") ? "gnews" : "rss";
        break;
      }
    }
    if (!items.length && feed.source === "RBI") {
      items = await fetchRbiHtmlFallback(feed.limit, today);
      if (items.length) via = "html";
    }
    status[feed.source] = via;
    console.log(`[${items.length ? "ok" : "skip"}] ${feed.source} (${via}): ${items.length}`);
    raw.push(...items);
  }

  const deduped = [];
  const seenUrls = new Set();
  for (const it of raw) {
    const u = (it.source_url || "").toLowerCase().trim();
    if (u && seenUrls.has(u)) continue;
    if (deduped.some((d) => isDup(d.headline, it.headline))) continue;
    if (u) seenUrls.add(u);
    deduped.push(it);
  }

  deduped.sort((a, b) => (b.relevance_score || 0) - (a.relevance_score || 0));
  const quiz = buildQuiz(deduped, today);
  const payload = { date: today, source_status: status, total: deduped.length, items: deduped, quiz };

  await fs.writeFile(path.join(outDir, `${today}.json`), JSON.stringify(payload, null, 2));
  await fs.writeFile(path.join(outDir, "latest.json"), JSON.stringify(payload, null, 2));

  const manifestPath = path.resolve("manifest.json");
  let manifest = { question_packs: [], gk_batches: [] };
  try { manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")); } catch {}
  const batches = [{ id: `gk-${today}`, date: today, path: `data/gk/${today}.json` }, ...(manifest.gk_batches || []).filter((b) => b?.date !== today)]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, MAX_DAYS);
  manifest.gk_batches = batches;
  manifest.gk_latest = "data/gk/latest.json";
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
}

run();